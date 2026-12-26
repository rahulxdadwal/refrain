// Runs in the page world to reach YouTube's desktop router and player.
// Acknowledge only when the router is ready. No extension APIs or storage here.
document.addEventListener("refrain:watch", (event) => {
  const id = event.detail;
  if (typeof id !== "string" || !/^[\w-]{11}$/.test(id)) return;
  const app = document.querySelector("ytd-app");
  if (typeof app?.handleNavigate !== "function") return;
  app.handleNavigate({
    command: {
      watchEndpoint: { videoId: id },
      commandMetadata: {
        webCommandMetadata: {
          url: "/watch?v=" + id,
          webPageType: "WEB_PAGE_TYPE_WATCH",
          rootVe: 3832,
        },
      },
    },
  });
  event.preventDefault();
});

// Read the ID and credits from one player snapshot during SPA transitions.
document.addEventListener("refrain:read-track", () => {
  const data = document.querySelector("#movie_player")?.getVideoData?.();
  if (!data) return;
  const { video_id, title, author } = data;
  document.dispatchEvent(
    new CustomEvent("refrain:track", {
      detail: JSON.stringify([video_id, title, author]),
    }),
  );
});

// Read description and caption metadata only when the lyrics lookup needs them.
document.addEventListener("refrain:read-lyrics", () => {
  const player = document.querySelector("#movie_player");
  const response = player?.getPlayerResponse?.() ?? window.ytInitialPlayerResponse;
  const details = response?.videoDetails;
  if (!details) return;
  const tracks = response.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  const track = tracks.find((t) => t.kind !== "asr") ?? tracks[0];
  document.dispatchEvent(
    new CustomEvent("refrain:lyrics", {
      detail: JSON.stringify({
        videoId: details.videoId,
        description: details.shortDescription,
        captionUrl: track?.baseUrl,
      }),
    }),
  );
});

// Expose YouTube's ad state so stale ad-showing classes can be distinguished from active ads.
document.addEventListener("refrain:read-ad", () => {
  const player = document.querySelector("#movie_player");
  const adState = player?.getAdState?.();
  if (typeof adState !== "number") return;
  document.dispatchEvent(
    new CustomEvent("refrain:ad", {
      detail: JSON.stringify({ adState, videoId: player?.getVideoData?.()?.video_id }),
    }),
  );
});
