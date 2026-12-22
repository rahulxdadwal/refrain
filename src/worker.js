// Share a small set of filters between active Music Mode tabs.
// Serialize updates so simultaneous tab changes cannot overwrite each other.
const filters = [
  { requestDomains: ["doubleclick.net", "googlesyndication.com", "googleadservices.com"] },
  ...["pagead/", "api/stats/ads^", "get_midroll_info^", "youtubei/v1/player/ad_break^"].map(
    (path) => ({
      urlFilter: "|https://www.youtube.com/" + path,
    }),
  ),
];
let pending = Promise.resolve();
function filterAds(tabId, enabled) {
  const update = pending.then(async () => {
    const dnr = chrome.declarativeNetRequest;
    const rules = await dnr.getSessionRules();
    const tabs = new Set(rules[0]?.condition.tabIds);
    if (tabs.has(tabId) === enabled) return;
    if (enabled) tabs.add(tabId);
    else tabs.delete(tabId);
    await dnr.updateSessionRules({
      removeRuleIds: rules.map((rule) => rule.id),
      addRules: tabs.size
        ? filters.map((filter, index) => ({
            id: index + 1,
            action: { type: "block" },
            condition: { tabIds: [...tabs], initiatorDomains: ["www.youtube.com"], ...filter },
          }))
        : [],
    });
  });
  pending = update.catch(console.error);
  return update;
}

// Per-tab session data stays outside the page and is discarded on browser exit.
const key = (id) => "player-" + id;
chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "toggle" });
  } catch {
    await chrome.tabs.create({ url: "https://www.youtube.com/#refrain" });
  }
});
chrome.tabs.onRemoved.addListener(async (id) => {
  filterAds(id, false);
  await chrome.storage.session.remove(key(id));
});
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!sender.tab) return;
  const id = key(sender.tab.id);
  if (message.type === "filterAds") {
    filterAds(sender.tab.id, message.enabled === true).then(
      () => reply({ ok: true }),
      () => reply({ ok: false }),
    );
    return true;
  }
  if (message.type === "save" && message.state?.active === false) {
    filterAds(sender.tab.id, false);
  }
  const request =
    message.type === "read"
      ? chrome.storage.session.get(id).then((result) => result[id])
      : chrome.storage.session.set({ [id]: message.state });
  request.then(
    (value) => reply({ value }),
    () => reply({ error: true }),
  );
  return true;
});
