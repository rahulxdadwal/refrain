// Request playback routing only while Refrain is open. Never restart audio
// on visibility changes: a pause may come from headphones or a phone call.
// Never clobber unknown site handlers with null on cleanup.
export function attachSession(nav, video, tell, options = {}) {
  const audio = nav?.audioSession;
  const media = nav?.mediaSession;
  const priorHandlers = options.priorHandlers || null;
  let active = true;
  let changed = false;
  let previousType = audio?.type;

  try {
    if (audio?.type === "auto") {
      audio.type = "playback";
      changed = true;
    }
  } catch {
    /* Some WebKit versions restrict audio session types. */
  }

  const owned = [];
  function register(action, fn) {
    if (!media?.setActionHandler) return;
    const wrapper = () => {
      if (!active) return;
      const v = video?.();
      if (v) fn(v);
    };
    try {
      media.setActionHandler(action, wrapper);
      owned.push(action);
    } catch {
      /* Unsupported actions vary by browser. */
    }
  }

  if (!options.viaBridge) {
    register("play", (v) => {
      if (v.paused) v.play().catch(() => tell?.("Open Safari and tap Play to resume."));
    });
    register("pause", (v) => v.pause());
  }

  return () => {
    if (!active) return;
    active = false;
    if (!options.viaBridge && priorHandlers && media?.setActionHandler) {
      for (const action of owned) {
        if (Object.hasOwn(priorHandlers, action)) {
          try {
            media.setActionHandler(action, priorHandlers[action] ?? null);
          } catch {
            /* Ignore restore failures. */
          }
        }
      }
    }
    try {
      if (changed && audio?.type === "playback") audio.type = previousType;
    } catch {
      /* Ignore audio session restore failures. */
    }
  };
}

export function bridgeSession(doc, tell) {
  function onState(event) {
    if (typeof event.detail !== "string") return;
    try {
      const state = JSON.parse(event.detail);
      if (state.playFailed) tell?.("Open Safari and tap Play to resume.");
    } catch {
      /* Ignore malformed state events. */
    }
  }
  doc.addEventListener("refrain:session-state", onState);
  doc.dispatchEvent(new CustomEvent("refrain:session", { detail: "on" }));
  return () => {
    doc.dispatchEvent(new CustomEvent("refrain:session", { detail: "off" }));
    doc.removeEventListener("refrain:session-state", onState);
  };
}

function classifyReason(kind, doc, audio, v) {
  if (kind === "error" || v?.error) return "decoder-error";
  if (kind === "ended" || v?.ended) return "ended";
  if (audio?.state === "interrupted") return "os-interruption";
  if (kind === "freeze" || kind === "pagehide") return "page-suspended";
  if (doc?.hidden || doc?.visibilityState === "hidden") return "page-hidden";
  if (kind === "pause") return "site-or-user-pause";
  return kind;
}

export function createSessionLogger(doc, win, nav, video, options = {}) {
  const enabled = Boolean(options.enabled);
  if (!enabled || !doc) return () => {};
  const audio = nav?.audioSession;
  const emit =
    options.onEvent ||
    ((entry) => {
      try {
        console.debug("[refrain:session]", entry);
      } catch {
        /* Ignore console errors. */
      }
    });
  const start = Date.now();
  const entries = [];
  function record(kind) {
    const v = video?.();
    const entry = {
      t: new Date().toISOString(),
      ms: Date.now() - start,
      kind,
      reason: classifyReason(kind, doc, audio, v),
      vis: doc.visibilityState ?? null,
      hidden: Boolean(doc.hidden),
      paused: v?.paused ?? null,
      ended: v?.ended ?? null,
      ct: typeof v?.currentTime === "number" ? Number(v.currentTime.toFixed(3)) : null,
      rs: v?.readyState ?? null,
      ns: v?.networkState ?? null,
      err: v?.error ? { code: v.error.code, message: v.error.message } : null,
      audioType: audio?.type ?? null,
      audioState: audio?.state ?? null,
    };
    entries.push(entry);
    if (entries.length > 200) entries.shift();
    emit(entry);
  }
  const mediaEvents = [
    "play",
    "playing",
    "pause",
    "waiting",
    "stalled",
    "suspend",
    "abort",
    "emptied",
    "ended",
    "error",
  ];
  const docEvents = ["visibilitychange", "pagehide", "pageshow", "freeze", "resume"];
  const onMedia = (e) => {
    if (e.target === video?.()) record(e.type);
  };
  const onDoc = (e) => record(e.type);
  const onAudio = () => record("audio-statechange");

  for (const name of mediaEvents) doc.addEventListener(name, onMedia, true);
  // Also listen on the current video element when doc is an EventTarget stub in tests.
  const initialVideo = video?.();
  if (initialVideo?.addEventListener) {
    for (const name of mediaEvents) initialVideo.addEventListener(name, onMedia);
  }
  for (const name of docEvents) doc.addEventListener(name, onDoc);
  win?.addEventListener?.("pagehide", onDoc);
  win?.addEventListener?.("pageshow", onDoc);
  audio?.addEventListener?.("statechange", onAudio);

  record("logger-start");
  return () => {
    for (const name of mediaEvents) doc.removeEventListener(name, onMedia, true);
    if (initialVideo?.removeEventListener) {
      for (const name of mediaEvents) initialVideo.removeEventListener(name, onMedia);
    }
    for (const name of docEvents) doc.removeEventListener(name, onDoc);
    win?.removeEventListener?.("pagehide", onDoc);
    win?.removeEventListener?.("pageshow", onDoc);
    audio?.removeEventListener?.("statechange", onAudio);
  };
}
