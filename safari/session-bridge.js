// Safari MAIN-world bridge for MediaSession & AudioSession.
// Remembers the site's latest play/pause handlers so closing Refrain restores
// them verbatim instead of clobbering them with null. Never fakes visibility,
// loops play(), adds silent audio, or forces resume after pause/interruption.
(() => {
  if (window.__refrainSessionBridge) return;
  window.__refrainSessionBridge = true;

  const prior = new Map();
  let active = false;
  let changedAudio = false;
  let priorAudioType = "auto";
  let refrainPlay = null;
  let refrainPause = null;
  let origSet = null;

  const media = navigator.mediaSession;
  const proto = window.MediaSession?.prototype;
  const rawSet =
    typeof proto?.setActionHandler === "function"
      ? proto.setActionHandler
      : typeof media?.setActionHandler === "function"
        ? media.setActionHandler
        : null;

  if (typeof proto?.setActionHandler === "function") {
    origSet = proto.setActionHandler;
    proto.setActionHandler = function (action, handler) {
      if ((action === "play" || action === "pause") && handler !== refrainPlay && handler !== refrainPause) {
        if (handler === null || typeof handler === "function") {
          prior.set(action, handler);
        }
        if (active && this === media) return;
      }
      return origSet.call(this, action, handler);
    };
  } else if (rawSet) {
    origSet = rawSet;
  }

  function applySet(action, handler) {
    if (!media || !origSet) return;
    try {
      origSet.call(media, action, handler);
    } catch {
      /* Unsupported actions vary by WebKit version. */
    }
  }

  function activeVideo() {
    return (
      document.querySelector("#movie_player video.html5-main-video") ??
      document.querySelector("ytm-watch #player video, #player-container-id video, #movie_player video")
    );
  }

  function emitState(extra = {}) {
    try {
      document.dispatchEvent(
        new CustomEvent("refrain:session-state", {
          detail: JSON.stringify({
            active,
            audioType: navigator.audioSession?.type ?? null,
            audioState: navigator.audioSession?.state ?? null,
            hasPriorPlay: prior.has("play"),
            hasPriorPause: prior.has("pause"),
            ...extra,
          }),
        }),
      );
    } catch {
      /* Ignore event dispatch failures. */
    }
  }

  function enable() {
    if (active) return emitState();
    active = true;
    const audio = navigator.audioSession;
    try {
      if (audio?.type === "auto") {
        priorAudioType = audio.type;
        audio.type = "playback";
        changedAudio = true;
      }
    } catch {
      /* Some WebKit versions restrict audio session types. */
    }
    refrainPlay = () => {
      const sitePlay = prior.get("play");
      if (typeof sitePlay === "function") {
        try {
          sitePlay();
          return;
        } catch {
          /* Fall through to direct video play only on site handler error. */
        }
      }
      const v = activeVideo();
      if (v?.paused) {
        v.play().catch(() => emitState({ playFailed: true }));
      }
    };
    refrainPause = () => {
      const sitePause = prior.get("pause");
      if (typeof sitePause === "function") {
        try {
          sitePause();
          return;
        } catch {
          /* Fall through to direct video pause. */
        }
      }
      activeVideo()?.pause();
    };
    applySet("play", refrainPlay);
    applySet("pause", refrainPause);
    emitState();
  }

  function disable() {
    if (!active) return emitState();
    active = false;
    if (prior.has("play")) applySet("play", prior.get("play"));
    else applySet("play", null);
    if (prior.has("pause")) applySet("pause", prior.get("pause"));
    else applySet("pause", null);
    const audio = navigator.audioSession;
    try {
      if (changedAudio && audio?.type === "playback") {
        audio.type = priorAudioType;
      }
    } catch {
      /* Ignore audio session restore failures. */
    }
    changedAudio = false;
    emitState();
  }

  document.addEventListener("refrain:session", (event) => {
    if (event.detail === "on") enable();
    else if (event.detail === "off") disable();
    else if (event.detail === "status") emitState();
  });
})();
