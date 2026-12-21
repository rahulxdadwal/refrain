import { render } from "preact";
import { App } from "./App.jsx";
import css from "./music.css";
import tokens from "./tokens.css";
import { session, pageStyles } from "./player.js";

const host = document.createElement("div");
host.id = "refrain";
const root = host.attachShadow({ mode: "open" });
const page = document.createElement("style");
page.textContent = pageStyles;
const style = document.createElement("style");
style.textContent = tokens + css;
const mount = document.createElement("div");
root.append(style, mount);
host.lang = "en";
host.dir = "ltr";
document.documentElement.append(host, page);
const launch = document.createElement("button");
launch.type = "button";
launch.textContent = "♫  Music mode";
launch.style.cssText =
  "border:0;cursor:pointer;border-radius:18px;padding:9px 14px;background:var(--yt-spec-badge-chip-background);color:var(--yt-spec-text-primary);font:500 14px system-ui;white-space:nowrap;margin-right:10px";
function addButton() {
  const end = document.querySelector("ytd-masthead #end");
  if (end && !launch.isConnected) end.prepend(launch);
}
let active = false;
let last;
async function toggle() {
  if (active) {
    active = false;
    if (document.fullscreenElement === document.documentElement)
      document.exitFullscreen().catch(() => {});
    document.documentElement.removeAttribute("data-refrain");
    render(null, mount);
    await session({ active: false });
    last?.focus();
  } else {
    last = document.activeElement;
    await open({ active: true });
  }
  window.dispatchEvent(new Event("resize"));
}
async function open(saved) {
  active = true;
  document.documentElement.dataset.refrain = "";
  render(<App initial={saved} exit={toggle} />, mount);
}
launch.onclick = toggle;
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.type === "toggle") {
    reply(true);
    toggle();
  }
});
addButton();
document.addEventListener("yt-navigate-finish", addButton);
window.addEventListener("pageshow", async (event) => {
  if (event.persisted && active) {
    const saved = await session();
    render(null, mount);
    if (saved?.active) open(saved);
    else {
      active = false;
      document.documentElement.removeAttribute("data-refrain");
    }
  }
});
session().then((saved) => {
  if (location.hash === "#refrain") {
    history.replaceState(history.state, "", location.pathname + location.search);
    open({ active: true });
  } else if (saved?.active && !active) open(saved);
});
