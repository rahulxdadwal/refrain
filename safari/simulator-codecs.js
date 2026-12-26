// Only included in simulator builds. WebKit can advertise AV1 even when
// VideoToolbox cannot create a decoder. Let YouTube choose another stream.
(() => {
  const av1 = (type) => typeof type === "string" && /\bav01\b/i.test(type);
  function filter(target, key, unsupported) {
    const original = target?.[key];
    if (typeof original !== "function") return;
    target[key] = function (type, ...args) {
      if (av1(type)) return unsupported;
      return original.call(this, type, ...args);
    };
  }
  filter(HTMLMediaElement.prototype, "canPlayType", "");
  for (const source of new Set([window.MediaSource, window.ManagedMediaSource])) {
    filter(source, "isTypeSupported", false);
  }
  const caps = navigator.mediaCapabilities;
  const decode = caps?.decodingInfo;
  if (decode) {
    caps.decodingInfo = function (config) {
      if (av1(config?.video?.contentType)) {
        return Promise.resolve({
          supported: false, smooth: false, powerEfficient: false, keySystemAccess: null,
        });
      }
      return decode.call(this, config);
    };
  }
})();
