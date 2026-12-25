const rules = browser.declarativeNetRequest;
browser.runtime.onMessage.addListener(async ({ type, enabled }) => {
  if (type !== "adFilter") return;
  if (typeof enabled === "boolean") {
    await rules.updateEnabledRulesets(
      enabled ? { enableRulesetIds: ["youtube_ads"] } : { disableRulesetIds: ["youtube_ads"] },
    );
  }
  return (await rules.getEnabledRulesets()).includes("youtube_ads");
});
