const rules = browser.declarativeNetRequest;
browser.runtime.onMessage.addListener((message) => {
  if (!message || message.type !== "adFilter") return;
  return (async () => {
    if (typeof message.enabled === "boolean") {
      await rules.updateEnabledRulesets(
        message.enabled
          ? { enableRulesetIds: ["youtube_ads"] }
          : { disableRulesetIds: ["youtube_ads"] },
      );
    }
    return (await rules.getEnabledRulesets()).includes("youtube_ads");
  })();
});
