import { fromLink, track } from "./catalog.js";

export const session = async (state) => {
  const reply = await chrome.runtime.sendMessage(
    state ? { type: "save", state } : { type: "read" },
  );
  if (reply?.error) throw Error("Session unavailable");
  return reply?.value;
};

export const video = () =>
  document.querySelector("#movie_player video.html5-main-video") ??
  document.querySelector(
    "ytm-watch #player video, #player-container-id video, #movie_player video",
  );
export function inAd() {
  const player = document.querySelector("#movie_player");
  if (!player?.classList.contains("ad-showing")) return false;
  const state = playerSnapshot("ad");
  if (state && typeof state.adState === "number" && state.adState !== 1) {
    const skipBtn = player.querySelector?.(
      ".ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button-slot button, .ytp-ad-skip-button-container button",
    );
    const hasVisibleSkip = Boolean(skipBtn && skipBtn.offsetWidth > 0 && !skipBtn.hidden);
    if (!player.classList.contains("ad-interrupting") && !hasVisibleSkip) return false;
  }
  return true;
}
export const currentId = () => fromLink(location.href);
function playerSnapshot(type) {
  let snapshot;
  function receive(event) {
    if (typeof event.detail !== "string") return;
    try {
      snapshot = JSON.parse(event.detail);
    } catch {
      // Ignore malformed page events.
    }
  }
  document.addEventListener("refrain:" + type, receive);
  document.dispatchEvent(new Event("refrain:read-" + type));
  document.removeEventListener("refrain:" + type, receive);
  return snapshot;
}

export function lyricSources(id) {
  if (!id || id !== currentId()) return null;
  const snapshot = playerSnapshot("lyrics");
  return snapshot?.videoId === id ? snapshot : null;
}

export function currentTrack(selection) {
  const id = currentId();
  if (!id) return null;
  const snapshot = playerSnapshot("track");
  if (Array.isArray(snapshot)) {
    const [videoId, name, author] = snapshot;
    if (
      videoId === id &&
      typeof name === "string" &&
      name.trim() &&
      typeof author === "string" &&
      author.trim() &&
      !inAd()
    )
      return track(id, name, author);
  }
  if (!snapshot && selection?.id === id && selection.artist !== "YouTube") return selection;
  // The DOM title and the URL can belong to different videos.
  return track(id, "YouTube video");
}

export function clock(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const n = Math.floor(seconds);
  return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
}

export function nextState(state, song, queue) {
  const past =
    state.song && state.song.id !== song.id ? [...state.past, state.song].slice(-50) : state.past;
  return { ...state, past, song, queue: queue.filter((t) => t.id !== song.id) };
}

// Keep YouTube's own player in its original DOM. Restore normal layout on exit.
export const pageStyles = `
html[data-refrain] {overflow:clip!important;--refrain-video:clamp(300px,26vw,450px)}
html[data-refrain] ytd-app {visibility:hidden!important}
html[data-refrain] #masthead-container,html[data-refrain] #guide {display:none!important}
html[data-refrain] ytd-watch-flexy:not([hidden]) #player-container:has(#movie_player) {
 visibility:visible!important; position:fixed!important; z-index:2100000001!important;
 left:auto!important; right:calc(24px - (var(--refrain-video) + 48px) * var(--refrain-slide,0))!important; top:84px!important;
 width:var(--refrain-video)!important; height:calc(var(--refrain-video) * 9 / 16)!important;
 border-radius:12px!important; overflow:clip!important;
}
html[data-refrain] #movie_player {visibility:visible!important}
/* YouTube may retain a narrow inline width after a hidden track change.
   Anchor both ends of the controls to the visible video instead. */
html[data-refrain] ytd-watch-flexy #player-container #movie_player:not(.ytp-fullscreen) .ytp-chrome-bottom {
 left:12px!important; right:12px!important; width:auto!important;
}
html[data-refrain] ytd-watch-flexy #player-container #movie_player:not(.ytp-fullscreen) .ytp-chrome-bottom .ytp-progress-bar-container {
 width:100%!important;
}
/* Preserve the player's measurements while lyrics or artwork cover it.
   YouTube sizes its seek bar and control groups during track changes. */
html[data-refrain][data-refrain-folded] ytd-watch-flexy #player-container:has(#movie_player),
html[data-refrain][data-refrain-folded] #player-container #movie_player,
html[data-refrain][data-refrain-folded] #player-container #movie_player * {
 visibility:hidden!important; pointer-events:none!important;
}
html[data-refrain] ytd-popup-container,html[data-refrain] tp-yt-paper-dialog {visibility:visible!important;z-index:2100000002!important}
@media(max-width:900px) {
 html[data-refrain]{--refrain-video:min(90vw,34vh,398px)}
 html[data-refrain] ytd-watch-flexy:not([hidden]) #player-container:has(#movie_player) {
  top:66px!important; right:calc(50% - var(--refrain-video) / 2)!important;
 }
}
`;
