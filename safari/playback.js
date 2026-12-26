function isButtonVisible(button) {
  if (!button || button.hidden) return false;
  if (!button.offsetWidth) return false;
  if (typeof button.offsetHeight === "number" && button.offsetHeight <= 0) return false;
  if (button.matches?.(":disabled,[aria-disabled=true]")) return false;
  if (button.closest?.("[hidden],[aria-hidden=true]")) return false;
  const view = button.ownerDocument?.defaultView;
  if (view?.getComputedStyle) {
    const style = view.getComputedStyle(button);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.pointerEvents === "none" ||
      style.opacity === "0"
    ) {
      return false;
    }
  }
  return true;
}

export function skipAd(doc, previous) {
  const buttons = doc.querySelectorAll(
    ".ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button-slot button, .ytp-ad-skip-button-container button",
  );
  for (const button of buttons) {
    if (!isButtonVisible(button)) continue;
    if (button !== previous) button.click();
    return button;
  }
}

// Give YouTube first chance to advance its own playlist.
export function onTrackEnd({ doc, id, currentId, video, inAd, repeat, advance, tell }) {
  let timer;
  function cancel() {
    clearTimeout(timer);
    timer = undefined;
  }
  function ended({ target }) {
    if (!id || currentId() !== id || target !== video() || inAd()) return;
    cancel();
    if (repeat) {
      target.currentTime = 0;
      target.play().catch(() => tell("Tap Play to repeat."));
      return;
    }
    const source = target.currentSrc;
    const stillEnded = () =>
      currentId() === id &&
      target === video() &&
      target.currentSrc === source &&
      target.ended &&
      !inAd();
    timer = setTimeout(() => {
      if (!stillEnded()) return;
      const next = doc.querySelector(
        ".ytp-next-button:not(:disabled):not([aria-disabled=true]), button.ytm-next-button:not(:disabled)",
      );
      if (!next) return advance();
      next.click();
      timer = setTimeout(() => {
        if (stillEnded()) advance();
      }, 2500);
    }, 1500);
  }
  function onCancelEvent({ target }) {
    if (target === video()) cancel();
  }
  doc.addEventListener("ended", ended, true);
  for (const name of ["play", "playing", "seeking", "emptied"]) {
    doc.addEventListener(name, onCancelEvent, true);
  }
  const stop = () => {
    cancel();
    doc.removeEventListener("ended", ended, true);
    for (const name of ["play", "playing", "seeking", "emptied"]) {
      doc.removeEventListener(name, onCancelEvent, true);
    }
  };
  stop.cancel = cancel;
  return stop;
}

// YouTube can reuse the song's video element. Wait for a stable, advancing
// short ad before seeking, and restore any temporary mute on a source change,
// track switch, close, toggle off, or exception.
export function adHandler(doc, video, inAd, getTrackId) {
  let previous, sample, identity, mutedByUs, priorMuted;
  function reset() {
    const target = mutedByUs;
    const restoreTo = priorMuted;
    mutedByUs = priorMuted = previous = sample = identity = undefined;
    if (target) {
      try {
        target.muted = Boolean(restoreTo);
      } catch {
        /* Video element may already be detached. */
      }
    }
  }
  function update() {
    const v = video();
    if (!v || !inAd()) return reset();
    const trackId = getTrackId?.() ?? null;
    if (
      identity &&
      (identity.v !== v ||
        identity.src !== v.currentSrc ||
        identity.duration !== v.duration ||
        identity.trackId !== trackId ||
        v.currentTime < identity.time)
    ) {
      reset();
    }
    identity = { v, src: v.currentSrc, duration: v.duration, time: v.currentTime, trackId };
    const button = skipAd(doc, previous);
    const clicked = button && button !== previous;
    previous = button;
    if (
      clicked ||
      !inAd() ||
      v.paused ||
      v.ended ||
      v.seeking ||
      !v.currentSrc ||
      !(Number.isFinite(v.duration) && v.duration > 0 && v.duration <= 60)
    )
      return;
    if (!sample) {
      sample = { v, src: v.currentSrc, duration: v.duration, time: v.currentTime };
      return;
    }
    if (sample.attempted || v.currentTime <= sample.time) return;
    sample.attempted = true;
    if (!v.muted) {
      try {
        priorMuted = v.muted;
        v.muted = true;
        mutedByUs = v;
      } catch {
        /* Ignore mute failures. */
      }
    }
    const end = v.duration - 0.1;
    if (v.currentTime >= end) return;
    const ranges = v.seekable;
    const count = ranges?.length || 0;
    for (let i = 0; i < count; i++) {
      try {
        if (ranges.start(i) <= end && ranges.end(i) >= end) {
          v.currentTime = end;
          break;
        }
      } catch {
        /* Keep the ad temporarily muted if seeking fails. */
      }
    }
  }
  return { update, reset };
}
