// Runs in the page world solely to reach YouTube's own desktop router.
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
