// Only request access to www.youtube.com through the declared content script.
// Per-tab session data stays outside the page and is discarded on browser exit.
const key = (id) => "player-" + id;
chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "toggle" });
  } catch {
    await chrome.tabs.create({ url: "https://www.youtube.com/#refrain" });
  }
});
chrome.tabs.onRemoved.addListener((id) => chrome.storage.session.remove(key(id)));
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!sender.tab) return;
  const id = key(sender.tab.id);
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
