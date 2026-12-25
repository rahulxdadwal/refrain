import { render } from "preact";
import { useState, useEffect, useRef } from "preact/hooks";
import { Button, Cover, Label, art, Icon } from "../src/ui.jsx";
import { Lyrics } from "../src/Lyrics.jsx";
import { clock, currentTrack, currentId, video, inAd } from "../src/player.js";
import { track, fromLink, mergeTracks } from "../src/catalog.js";
import css from "./mobile.css";

const storage = browser.storage.local;
const host = document.createElement("div");
host.id = "refrain";
const root = host.attachShadow({ mode: "open" });
const style = document.createElement("style");
style.textContent = css;
const mount = document.createElement("div");
root.append(style, mount);
document.documentElement.append(host);

function readSong() {
  const item = currentTrack();
  if (!item || item.title !== "YouTube video") return item;
  const title =
    document.querySelector("ytm-slim-video-metadata-section-renderer h1, ytd-watch-metadata h1")
      ?.textContent || document.title.replace(/ - YouTube$/, "");
  const author = document.querySelector(
    "ytm-slim-owner-renderer a, ytd-watch-metadata #channel-name a",
  )?.textContent;
  return track(item.id, title, author);
}

function suggestions() {
  return mergeTracks(
    Array.from(document.querySelectorAll('a[href*="/watch?"]'), (a) => {
      const id = fromLink(a.href);
      const title = a.querySelector("h3")?.textContent || a.title || a.textContent.trim();
      if (id && id !== currentId() && title) return track(id, title);
    }),
  ).slice(0, 20);
}

function Player() {
  const [song, setSong] = useState(readSong);
  const [mode, show] = useState(location.hash === "#refrain" ? "art" : "closed");
  const [list, setList] = useState([]);
  const [favorites, save] = useState([]);
  const [status, set] = useState({});
  const [message, tell] = useState("");
  const [filter, setFilter] = useState(null);
  async function filterAds(enabled) {
    try {
      const active = await browser.runtime.sendMessage({ type: "adFilter", enabled });
      if (typeof active !== "boolean") throw Error();
      setFilter(active);
    } catch {
      setFilter(null);
      tell("Ad filtering unavailable in this browser.");
    }
  }
  useEffect(() => {
    filterAds();
    const refresh = () => {
      if (!document.hidden) filterAds();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);
  const [repeat, loop] = useState(false);
  const start = useRef();
  const expanded = mode !== "closed" && mode !== "mini" && !!song;
  useEffect(() => {
    storage.get("favorites").then((data) => save(data.favorites || []));
  }, []);
  useEffect(() => {
    let ticks = 0,
      lastSkip;
    function update() {
      if (mode === "closed" && currentId() === (song?.id ?? null)) return;
      if (ticks++ % 4 === 0 || currentId() !== song?.id) setSong(readSong());
      const v = video();
      if (filter && inAd() && mode !== "closed") {
        const skip = document.querySelector(
          ".ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern",
        );
        if (
          skip?.offsetWidth &&
          !skip.matches(":disabled,[aria-disabled=true]") &&
          skip !== lastSkip
        ) {
          lastSkip = skip;
          skip.click();
        }
      } else lastSkip = undefined;
      set({
        playing: v && !v.paused,
        ready: !!v,
        time: v?.currentTime || 0,
        length: Number.isFinite(v?.duration) ? v.duration : 0,
        muted: v?.muted,
        ad: inAd(),
        air: !!v?.webkitShowPlaybackTargetPicker,
      });
    }
    update();
    const timer = setInterval(update, mode === "closed" ? 900 : 350);
    return () => clearInterval(timer);
  }, [song?.id, filter, mode]);
  useEffect(() => {
    if (!expanded) return;
    const html = document.documentElement,
      old = html.style.overflow;
    html.style.overflow = "hidden";
    const key = (e) => {
      if (e.key === "Escape") show("mini");
    };
    document.addEventListener("keydown", key);
    return () => {
      html.style.overflow = old;
      document.removeEventListener("keydown", key);
    };
  }, [expanded]);
  useEffect(() => {
    const ended = (e) => {
      if (repeat && e.target === video() && !inAd()) {
        e.target.currentTime = 0;
        e.target.play().catch(() => tell("Tap Play to repeat."));
      }
    };
    document.addEventListener("ended", ended, true);
    return () => document.removeEventListener("ended", ended, true);
  }, [repeat]);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => tell(""), 3000);
      return () => clearTimeout(t);
    }
  }, [message]);
  if (!song) return null;
  if (mode === "closed")
    return (
      <button class="launch" onClick={() => show("art")}>
        <Icon name="AudioLines" />
        Refrain
      </button>
    );
  const mini = mode === "mini",
    fav = favorites.some((t) => t.id === song.id);
  const { playing, ready, time = 0, length = 0, ad, muted, air } = status;
  function select(t) {
    location.assign("/watch?v=" + t.id + "#refrain");
  }
  function skip(dir) {
    const native = document.querySelector(dir > 0 ? ".ytp-next-button" : ".ytp-prev-button");
    if (native && !native.disabled && native.getAttribute("aria-disabled") !== "true")
      native.click();
    else if (dir < 0) video().currentTime = 0;
    else {
      const [next] = suggestions();
      if (next) select(next);
      else tell("No next video available.");
    }
  }
  function openList() {
    setList(suggestions());
    show("queue");
  }
  function toggleFav() {
    const next = fav ? favorites.filter((t) => t.id !== song.id) : [song, ...favorites];
    storage
      .set({ favorites: next })
      .then(() => save(next))
      .catch(() => tell("Couldn’t save favourites."));
  }
  const metadata = (
    <>
      <Cover song={song} />
      <Label song={song} />
    </>
  );
  const progress = (
    <div class="timeline">
      <input
        aria-label="Seek"
        type="range"
        min="0"
        max={length || 1}
        step=".1"
        value={time}
        disabled={!length || ad}
        style={{ "--played": Math.min(100, (100 * time) / (length || 1)) + "%" }}
        onInput={(e) => {
          if (video() && !inAd()) video().currentTime = Number(e.currentTarget.value);
        }}
      />
      <div>
        <span>{clock(time)}</span>
        <span>{ad ? "Ad" : length ? "−" + clock(Math.max(0, length - time)) : "–:––"}</span>
      </div>
    </div>
  );
  const controls = (
    <div class="buttons">
      <Button
        icon="SkipBack"
        filled
        size={30}
        label="Previous or restart"
        disabled={!ready || ad}
        onClick={() => skip(-1)}
      />
      <Button
        icon={playing ? "Pause" : "Play"}
        filled
        size={42}
        label={playing ? "Pause" : "Play"}
        disabled={!ready}
        onClick={() => {
          const v = video();
          if (v?.paused) v.play().catch(() => tell("Start playback in YouTube first."));
          else v?.pause();
        }}
      />
      <Button
        icon="SkipForward"
        filled
        size={30}
        label="Next"
        disabled={!ready || ad}
        onClick={() => skip(1)}
      />
    </div>
  );
  const mute = (
    <Button
      label={muted ? "Unmute" : "Mute"}
      icon={muted ? "VolumeX" : "Volume2"}
      disabled={!ready}
      onClick={() => {
        const v = video();
        if (v) v.muted = !v.muted;
      }}
    />
  );
  if (mini)
    return (
      <section class="mini" aria-label="Mini player">
        <div class="row">
          <button class="track" onClick={() => show("art")}>
            {metadata}
          </button>
          <Button icon="X" label="Dismiss" onClick={() => show("closed")} />
        </div>
        {progress}
        {controls}
        {mute}
        {message && <output>{message}</output>}
      </section>
    );
  return (
    <section class={"sheet " + mode} aria-label="Refrain player">
      <img class="blur" alt="" src={art(song)} />
      <button
        class="handle"
        aria-label="Minimize player"
        onClick={() => show("mini")}
        onTouchStart={(e) => (start.current = e.touches[0].clientY)}
        onTouchEnd={(e) => {
          if (e.changedTouches[0].clientY - start.current > 36) show("mini");
        }}
      />
      <div class="artwork">
        <Cover key={song.id} song={song} large album />
      </div>
      <div class="row">
        <button class="track" onClick={() => show(mode === "art" ? "words" : "art")}>
          {metadata}
        </button>
        <Button
          icon="Heart"
          size={23}
          label={fav ? "Remove favourite" : "Add favourite"}
          filled={fav}
          aria-pressed={fav}
          onClick={toggleFav}
        />
        <Button
          icon="Ellipsis"
          label="More options"
          onClick={() => show(mode === "options" ? "art" : "options")}
        />
      </div>
      {mode === "words" && <Lyrics key={song.id} song={song} close={() => show("art")} />}
      {mode === "options" && (
        <div class="panel">
          <Button
            icon="Shield"
            role="switch"
            aria-checked={!!filter}
            onClick={() => filterAds(!filter)}
          >
            Ad blocker <small>{filter === null ? "Unavailable" : filter ? "On" : "Off"}</small>
          </Button>
          <Button icon="Repeat1" aria-pressed={repeat} onClick={() => loop(!repeat)}>
            Repeat track
          </Button>
          <Button icon="Heart" onClick={() => show("saved")}>
            Favourites
          </Button>
          <Button icon="ArrowUpRight" onClick={() => show("closed")}>
            Back to YouTube
          </Button>
        </div>
      )}
      {["saved", "queue"].includes(mode) && (
        <div class="panel">
          <h2>{mode === "saved" ? "Favourites" : "Up next"}</h2>
          {(mode === "saved" ? favorites : list).map((t) => (
            <button class="track" key={t.id} onClick={() => select(t)}>
              <Cover song={t} />
              <Label song={t} />
            </button>
          ))}
          {!(mode === "saved" ? favorites : list).length && (
            <p>
              {mode === "saved"
                ? "Tap the heart to save a track."
                : "No recommendations available."}
            </p>
          )}
        </div>
      )}
      <div class="deck">
        {ad && (
          <button class="ad" onClick={() => show("closed")}>
            Ad playing · Show YouTube controls
          </button>
        )}
        {progress}
        {controls}
        <div class="tools">
          <Button
            icon="MessageSquareQuote"
            label="Lyrics"
            aria-pressed={mode === "words"}
            onClick={() => show(mode === "words" ? "art" : "words")}
          />
          {mute}
          {air && (
            <button aria-label="AirPlay" onClick={() => video()?.webkitShowPlaybackTargetPicker()}>
              <svg width="24" height="24" fill="currentColor" viewBox="0 0 24 24">
                <path d="M5 22 12 14 19 22Z" />
                <path d="M5 17H2V3H22V17H19" fill="none" stroke="currentColor" stroke-width="2" />
              </svg>
            </button>
          )}
          <Button
            icon="ListMusic"
            label="Up next"
            aria-pressed={mode === "queue"}
            onClick={() => (mode === "queue" ? show("art") : openList())}
          />
        </div>
      </div>
      {message && <output>{message}</output>}
    </section>
  );
}
render(<Player />, mount);
