import { PanelHandle } from "./PanelHandle.jsx";
import { useLayoutEffect } from "preact/hooks";
import { useState, useEffect, useRef } from "preact/hooks";
import {
  resolveCredits,
  track,
  mergeTracks,
  picks,
  suggestions,
  search,
  fromLink,
} from "./catalog.js";
import { session, video, currentId, currentTrack, nextState, inAd } from "./player.js";
import { art, Button, Icon, Cover, Label } from "./ui.jsx";
import { Lyrics } from "./Lyrics.jsx";
import { Transport } from "./Transport.jsx";

const empty = { favorites: [], recent: [], lists: [], theme: "dark", blockAds: true };
const views = {
  Home: "House",
  Favourites: "Heart",
  "Recently played": "Clock3",
  Queue: "ListMusic",
};
const has = (list, t) => list.some((item) => item.id === t.id);
const without = (list, t) => list.filter((item) => item.id !== t.id);
const toggle = (list, t) => (has(list, t) ? without(list, t) : [t, ...list]);
function shuffled(list) {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function ShelfTitle({ name }) {
  const title = useRef();
  const [bounds, setBounds] = useState([true, true]);
  useEffect(() => {
    const el = title.current.nextElementSibling;
    function measure() {
      const start = el.scrollLeft < 1,
        end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
      setBounds((old) => (old[0] === start && old[1] === end ? old : [start, end]));
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", measure);
    };
  });
  return (
    <div class="shelfTitle" ref={title}>
      <h2>{name}</h2>
      {!bounds.every(Boolean) && (
        <div class="paging">
          {[-1, 1].map((dir, i) => (
            <Button
              icon={i ? "ChevronRight" : "ChevronLeft"}
              label={(i ? "Next " : "Previous ") + name}
              disabled={bounds[i]}
              onClick={() => {
                const el = title.current.nextElementSibling;
                el.scrollBy({
                  left: el.clientWidth * dir,
                  behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                    ? "instant"
                    : "smooth",
                });
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function App({ initial, exit }) {
  const [lib, setLibrary] = useState(null);
  const library = useRef(lib);
  library.current = lib;
  const [state, set] = useState(() => ({
    view: "Home",
    past: [],
    query: "",
    matches: [],
    ...initial,
    queue: (initial?.queue ?? []).map(resolveCredits),
    song: initial?.song?.id === currentId() ? resolveCredits(initial.song) : currentTrack(),
  }));
  const { view, queue, song, repeat, shuffle, query, matches } = state;
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    function syncFullscreen() {
      setFullscreen(document.fullscreenElement === document.documentElement);
    }
    document.addEventListener("fullscreenchange", syncFullscreen);
    syncFullscreen();
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);
  async function toggleFullscreen() {
    try {
      // Both the extension and YouTube's player are children of the document root.
      if (document.fullscreenElement === document.documentElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    } catch {
      notice("Full screen is unavailable. Try the browser’s View menu.");
    }
  }
  const [lyrics, showLyrics] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const [savedLibraryWidth, setLibraryWidth] = useState(100);
  const [savedQueueWidth, setQueueWidth] = useState(100);
  const reading = !!song && (lyrics || coverOpen);
  // Temporarily fold both panels without losing the user's split positions.
  const libraryWidth = coverOpen ? 0 : savedLibraryWidth;
  const queueWidth = coverOpen ? 0 : savedQueueWidth;
  const trackToggle = useRef(null);
  const queueList = useRef(null);
  const coverOrigin = useRef(null);
  function openCover(event) {
    coverOrigin.current = event.currentTarget;
    setCoverOpen(true);
  }
  function closeCover() {
    setCoverOpen(false);
    // Wait until the lyrics shortcut and player panel are interactive again.
    const origin = coverOrigin.current;
    requestAnimationFrame(() => (origin?.offsetWidth ? origin : trackToggle.current)?.focus());
  }
  const [compact, setCompact] = useState(() => matchMedia("(max-width: 1100px)").matches);
  useEffect(() => {
    const query = matchMedia("(max-width: 1100px)");
    const update = () => setCompact(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const wide = reading && (compact || !libraryWidth) && !queueWidth;
  useLayoutEffect(() => {
    // The native player lives outside the extension's shadow tree.
    const root = document.documentElement;
    if (reading) {
      root.style.setProperty("--refrain-slide", String(1 - queueWidth / 100));
      root.toggleAttribute("data-refrain-folded", queueWidth === 0);
    }
    return () => {
      root.style.removeProperty("--refrain-slide");
      root.removeAttribute("data-refrain-folded");
    };
  }, [reading, queueWidth]);
  function toggleWide() {
    setLibraryWidth(wide ? 100 : 0);
    setQueueWidth(wide ? 100 : 0);
  }
  const [index, slide] = useState(0);
  const [related, recommend] = useState([]);
  const [busy, loading] = useState(false);
  const [error, fail] = useState(false);
  const [modal, dialog] = useState(null);
  const [menu, expand] = useState(false);
  const [toast, say] = useState("");
  const [missing, unavailable] = useState(false);
  const main = useRef(),
    input = useRef(),
    timer = useRef(),
    request = useRef(),
    moving = useRef(null);
  function notice(text) {
    clearTimeout(timer.current);
    say(text);
    timer.current = setTimeout(() => say(""), 3200);
  }
  function change(patch) {
    set((old) => ({ ...old, ...patch }));
  }
  function save(patch) {
    setLibrary((old) => ({ ...old, ...patch }));
    chrome.storage.local
      .set(patch)
      .catch(() => notice("Could not save changes. Check extension storage."));
  }
  const [filterError, setFilterError] = useState(false);
  useEffect(() => {
    if (!lib) return;
    let current = true;
    chrome.runtime
      .sendMessage({ type: "filterAds", enabled: lib.blockAds })
      .catch(() => null)
      .then((reply) => {
        if (!current) return;
        setFilterError(!reply?.ok);
        if (!reply?.ok) notice("Couldn’t update the ad filter. Reload Refrain.");
      });
    return () => {
      current = false;
    };
  }, [lib?.blockAds]);
  function visit(name) {
    setCoverOpen(false);
    showLyrics(false);
    expand(false);
    dialog(null);
    change({ view: name });
    main.current?.scrollTo(0, 0);
  }
  useEffect(() => {
    const stored = chrome.storage.local.get(empty);
    stored.then(setLibrary).catch(() => {
      setLibrary(empty);
      notice("Library unavailable. Try reopening Refrain.");
    });
    function sync(changes, area) {
      if (area === "local")
        setLibrary((old) => ({
          ...old,
          ...Object.fromEntries(
            Object.entries(changes).map(([k, v]) => [k, v.newValue ?? empty[k]]),
          ),
        }));
    }
    chrome.storage.onChanged.addListener(sync);
    return () => {
      chrome.storage.onChanged.removeListener(sync);
      request.current?.abort();
      clearTimeout(timer.current);
      moving.current?.abort();
    };
  }, []);
  useEffect(() => {
    function refresh() {
      const items = suggestions().filter((t) => t.id !== currentId());
      if (items.length) recommend(items);
    }
    function navigated() {
      if (moving.current) return;
      if (currentId() !== song?.id && (currentId() || song)) change({ song: currentTrack() });
      refresh();
    }
    const timers = [300, 1400, 4000, 8500].map((delay) => setTimeout(refresh, delay));
    document.addEventListener("yt-navigate-finish", navigated);
    return () => {
      timers.forEach(clearTimeout);
      document.removeEventListener("yt-navigate-finish", navigated);
    };
  }, [song?.id]);
  useEffect(() => {
    if (!moving.current) session(state).catch(() => notice("Could not save this queue."));
  }, [state]);
  useLayoutEffect(() => {
    const onKey = (e) => {
      if (e.composedPath()[0]?.getAttribute?.("role") === "separator" && e.key === " ") return;
      if (
        e.key === " " &&
        !modal &&
        song &&
        video() &&
        !["BUTTON", "INPUT"].includes(e.composedPath()[0]?.tagName)
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (video().paused)
          video()
            .play()
            .catch(() => notice("Use the YouTube player to resume."));
        else video().pause();
        return;
      }
      if (e.key === "Escape" && !modal && coverOpen) {
        e.stopImmediatePropagation();
        closeCover();
        return;
      }
      if (e.key === "Escape" && !modal && document.fullscreenElement === document.documentElement) {
        e.stopImmediatePropagation();
        document.exitFullscreen().catch(() => {});
        return;
      }
      if (e.key === "Escape" && !modal && !document.fullscreenElement) {
        expand(false);
        showLyrics(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "k" && !modal) {
        e.preventDefault();
        if (wide) {
          setCoverOpen(false);
          toggleWide();
          requestAnimationFrame(() => input.current?.select());
        } else input.current?.select();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [modal, song, wide, coverOpen]);
  useEffect(() => {
    if (!lib || !song) return;
    const id = setInterval(check, 800);
    function check() {
      const v = video();
      if (moving.current || !v || inAd() || currentId() !== song.id) return;
      const actual = currentTrack(song);
      if (!actual || actual.id !== song.id || actual.title === "YouTube video") return;
      const item = { ...song, title: actual.title, artist: actual.artist };
      if (item.title !== song.title || item.artist !== song.artist) {
        change({ song: item });
        return;
      }
      // Paused videos still need correct credits, but don't count as plays.
      if (v.paused || v.currentTime < 0.1) return;
      clearInterval(id);

      // Repair any stale saved labels for this exact video, preserving list order.
      const { recent, favorites, lists } = library.current;
      const stale = (entry) =>
        entry.id === item.id && (entry.title !== item.title || entry.artist !== item.artist);
      const repair = (entry) =>
        stale(entry) ? { ...entry, title: item.title, artist: item.artist } : entry;
      const patch = { recent: mergeTracks([item], recent).slice(0, 100) };
      if (favorites.some(stale)) patch.favorites = favorites.map(repair);
      if (lists.some((list) => list.tracks.some(stale)))
        patch.lists = lists.map((list) => ({ ...list, tracks: list.tracks.map(repair) }));
      save(patch);
    }
    check();
    return () => clearInterval(id);
  }, [!!lib, song?.id, song?.title, song?.artist]);
  useEffect(() => {
    if (!song) return;
    const id = setTimeout(
      () => unavailable(!video() || !!document.querySelector("#movie_player.ytp-error")),
      8000,
    );
    function onEnd(e) {
      if (e.target !== video() || inAd() || moving.current || currentId() !== song.id) return;
      if (repeat) {
        e.target.currentTime = 0;
        e.target.play().catch(() => notice("Press play to repeat."));
      } else if (queue.length) next();
    }
    document.addEventListener("ended", onEnd, true);
    return () => {
      document.removeEventListener("ended", onEnd, true);
      clearTimeout(id);
    };
  }, [state]);
  function play(item, list = [], back = false) {
    item = resolveCredits(item);
    moving.current?.abort();
    let future = without(mergeTracks(queue, list), item);
    if (back) future = mergeTracks([song], future);
    const target = nextState(state, item, future);
    if (back) target.past = state.past.slice(0, -1);
    if (item.id === currentId() && video()) {
      if (!inAd()) {
        video().currentTime = 0;
        video()
          .play()
          .catch(() => notice("Press play on YouTube."));
      }
      set(target);
      return;
    }
    const transition = new AbortController();
    moving.current = transition;
    const { signal } = transition;
    signal.addEventListener(
      "abort",
      () => {
        moving.current = null;
      },
      { once: true },
    );
    unavailable(false);
    set(target);

    // Keep the document and live player. Persist concurrently with navigation.
    const saved = session(target).catch(() => notice("Could not save this queue."));
    const fallback = async () => {
      await saved;
      if (!signal.aborted) location.assign("/watch?v=" + item.id);
    };
    const finish = () => {
      if (currentId() !== item.id) return;
      transition.abort();
      change({ song: item });
    };
    document.addEventListener("yt-navigate-finish", finish, { signal });
    const timeout = setTimeout(() => {
      if (currentId() === item.id) finish();
      else fallback();
    }, 2500);
    signal.addEventListener("abort", () => clearTimeout(timeout), { once: true });
    const unsupported = document.dispatchEvent(
      new CustomEvent("refrain:watch", { detail: item.id, cancelable: true }),
    );
    if (unsupported) fallback();
  }
  function next() {
    if (queue.length) play(queue[0]);
  }
  function prev() {
    if (state.past.length && (video()?.currentTime || 0) < 4) play(state.past.at(-1), [], true);
    else if (video() && !inAd()) video().currentTime = 0;
  }
  async function find(value) {
    const q = value.trim();
    if (!q) return;
    const id = fromLink(q);
    if (id) {
      play(track(id, "YouTube video"));
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    visit("Search");
    change({ query: q, matches: [] });
    loading(true);
    fail(false);
    try {
      const data = await search(q, controller.signal);
      if (!controller.signal.aborted) change({ matches: data });
    } catch {
      if (!controller.signal.aborted) fail(true);
    } finally {
      if (!controller.signal.aborted) loading(false);
    }
  }

  if (!lib)
    return (
      <div class="app">
        <p role="status">Opening your library…</p>
      </div>
    );
  const { favorites, recent, lists, theme } = lib;
  const playlist = lists.find((p) => p.id === view);
  const featured = picks[index];
  const isHome = view === "Home" || (!playlist && !views[view] && view !== "Search");
  const collection =
    playlist?.tracks ||
    { Search: matches, Favourites: favorites, "Recently played": recent, Queue: queue }[view] ||
    [];
  const add = (t) => {
    if (t.id === song?.id) {
      notice("Already playing");
      return;
    }
    if (has(queue, t)) {
      notice("Already in queue");
      return;
    }
    change({ queue: [...queue, t] });
    notice("Added to queue");
  };
  function promote(t) {
    change({ queue: [t, ...without(queue, t)] });
    requestAnimationFrame(() => {
      if (!queueList.current) return;
      queueList.current.scrollTop = 0;
      queueList.current.querySelector(".track")?.focus({ preventScroll: true });
    });
    notice("Playing next · " + t.title);
  }
  const like = (t) => save({ favorites: toggle(favorites, t) });
  const update = (p) => save({ lists: lists.map((l) => (l.id === p.id ? p : l)) });
  function create(e) {
    e.preventDefault();
    const name = e.target.elements.title.value.trim();
    if (!name) return;
    const id = crypto.randomUUID();
    save({ lists: [...lists, { id, name, tracks: modal.song ? [modal.song] : [] }] });
    if (!modal.song) visit(id);
    else notice("Added to " + name);
    dialog(null);
  }
  function move(i, step) {
    const list = [...queue];
    const [t] = list.splice(i, 1);
    list.splice(i + step, 0, t);
    change({ queue: list });
  }
  function row(t, i, list = collection, isQueue = false) {
    const liked = has(favorites, t);
    return (
      <div class={"row " + (t.id === song?.id ? "current" : "")} key={t.id}>
        <Button
          class="track"
          label={"Play " + t.title}
          onClick={() =>
            play(
              t,
              isQueue || view === "Search" || view === "Recently played" ? [] : list.slice(i + 1),
            )
          }
        >
          <Cover song={t} />
          <Label song={t} />
        </Button>
        {isQueue ? (
          <>
            <Button icon="ArrowUp" label="Move up" disabled={!i} onClick={() => move(i, -1)} />
            <Button
              icon="ArrowDown"
              label="Move down"
              disabled={i === list.length - 1}
              onClick={() => move(i, 1)}
            />
            <Button
              icon="X"
              label="Remove from queue"
              onClick={() => change({ queue: without(queue, t) })}
            />
          </>
        ) : (
          <>
            <small class="duration">{t.duration}</small>
            <Button
              icon="Heart"
              label={liked ? "Remove from favourites" : "Add to favourites"}
              class={liked ? "accent" : ""}
              filled={liked}
              onClick={() => like(t)}
            />
            <Button icon="ListPlus" label="Add to queue" onClick={() => add(t)} />
            <Button
              icon="Ellipsis"
              label="Playlist options"
              onClick={() => dialog({ kind: "save", song: t })}
            />
          </>
        )}
      </div>
    );
  }
  function shelf(name, items) {
    if (!items.length) return null;
    return (
      <section>
        <ShelfTitle name={name} />
        <div class="shelf">
          {items.map((t, i) => (
            <article key={t.id}>
              <Button
                class="tile"
                label={"Play " + t.title}
                onClick={() => play(t, items.slice(i + 1))}
              >
                <Cover song={t} />
                <Label song={t} />
              </Button>
              <Button
                icon="Ellipsis"
                class="more"
                label={"Options for " + t.title}
                onClick={() => dialog({ kind: "save", song: t })}
              />
            </article>
          ))}
        </div>
      </section>
    );
  }
  const openList = (t) => dialog({ kind: "save", song: t });
  const searchEmpty = view === "Search" && error;
  const title = playlist?.name || (view === "Search" ? "Results for “" + query + "”" : view);
  return (
    <div
      class={"app " + (song ? "playing " : "") + (menu ? "expanded " : "")}
      style={
        reading
          ? {
              "--library-open": String(libraryWidth / 100),
              "--queue-open": String(queueWidth / 100),
            }
          : undefined
      }
      data-fullscreen={fullscreen ? "true" : undefined}
      data-wide={wide ? "true" : undefined}
      data-theme={theme}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <img class="ambience" alt="" src={art(song || featured)} />
      <nav
        aria-label="Music library"
        inert={reading && libraryWidth === 0 && !menu ? true : undefined}
      >
        <div class="brand">
          <Icon name="AudioLines" size={31} />
          Refrain
          <Button class="smallOnly" icon="X" label="Close menu" onClick={() => expand(false)} />
        </div>
        <h3 class="libraryHeading">Library</h3>
        {Object.entries(views).map(([name, icon]) => (
          <Button
            key={name}
            icon={icon}
            label={name}
            aria-current={view === name ? "page" : undefined}
            onClick={() => visit(name)}
          >
            {name}
            {name === "Queue" && !!queue.length && <small class="count">{queue.length}</small>}
            {name === "Favourites" && !!favorites.length && (
              <small class="count">{favorites.length}</small>
            )}
          </Button>
        ))}
        <div class="group">
          <h3>Playlists</h3>
          {!!lists.length && (
            <Button icon="Plus" label="New playlist" onClick={() => dialog({ kind: "create" })} />
          )}
        </div>
        <div class="playlists">
          {lists.map((p) => (
            <Button
              label={p.name}
              key={p.id}
              aria-current={view === p.id ? "page" : undefined}
              onClick={() => visit(p.id)}
            >
              {p.tracks.length ? (
                <Cover song={p.tracks[0]} />
              ) : (
                <span class="cover">
                  <Icon name="Music2" size={16} />
                </span>
              )}
              <span class="label">
                <strong>{p.name}</strong>
                <small>
                  {p.tracks.length} {p.tracks.length === 1 ? "track" : "tracks"}
                </small>
              </span>
            </Button>
          ))}
          {!lists.length && (
            <Button class="create" icon="Plus" onClick={() => dialog({ kind: "create" })}>
              Create a playlist
            </Button>
          )}
        </div>
        <Button
          class="adFilter"
          icon="Shield"
          role="switch"
          aria-checked={lib.blockAds}
          label="Ad blocker"
          onClick={() => save({ blockAds: !lib.blockAds })}
        >
          Ad blocker
          <small>{filterError ? "Error" : lib.blockAds ? "On" : "Off"}</small>
        </Button>
        <Button
          class="theme"
          icon={theme === "dark" ? "Sun" : "Moon"}
          onClick={() => save({ theme: theme === "dark" ? "light" : "dark" })}
        >
          {theme === "dark" ? "Light" : "Dark"} mode
        </Button>
      </nav>
      {menu && <Button class="scrim" label="Dismiss menu" onClick={() => expand(false)} />}
      <header>
        <Button class="smallOnly" icon="Menu" label="Menu" onClick={() => expand(true)} />
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            find(input.current.value);
          }}
        >
          <Icon name="Search" size={18} />
          <input
            type="search"
            autocomplete="off"
            name="query"
            ref={input}
            defaultValue={query}
            placeholder="Search YouTube or paste a link"
            aria-label="Search YouTube or paste a link"
            maxLength={250}
          />
          <kbd>⌘ K</kbd>
        </form>
        <Button
          class="fullscreen"
          icon={fullscreen ? "Minimize" : "Maximize"}
          label={fullscreen ? "Exit full screen" : "Enter full screen"}
          onClick={toggleFullscreen}
        />
        <Button class="exit" onClick={exit} label="Back to YouTube">
          <span>Back to YouTube</span>
          <Icon name="ArrowUpRight" size={17} />
        </Button>
      </header>
      <main ref={main} hidden={reading}>
        <div class="inner">
          {isHome ? (
            <>
              <h1>Listen Now</h1>
              {!song && (
                <div class="feature">
                  <Cover song={featured} large />
                  <div class="featureText">
                    <h2>{featured.title}</h2>
                    <p>{featured.artist}</p>
                    <div class="actions">
                      <Button
                        class="primary"
                        icon="Play"
                        size={16}
                        filled
                        onClick={() => play(featured, picks.slice(index + 1))}
                      >
                        Play
                      </Button>
                      <Button
                        class="glass"
                        icon="Plus"
                        label="Save featured track"
                        onClick={() => openList(featured)}
                      />
                    </div>
                  </div>
                  <div class="arrows">
                    {[-1, 1].map((dir) => (
                      <Button
                        class="glass"
                        icon={dir < 0 ? "ChevronLeft" : "ChevronRight"}
                        label={dir < 0 ? "Previous feature" : "Next feature"}
                        onClick={() => slide((index + dir + 3) % 3)}
                      />
                    ))}
                  </div>
                </div>
              )}
              {shelf("Recently played", recent.slice(0, 12))}
              {shelf("From YouTube", related)}
              {shelf("Pop essentials", picks.slice(3))}
              {shelf("Favourites", favorites)}
            </>
          ) : (
            <>
              <div class="sectionTitle">
                <h1>{title}</h1>
                {playlist && (
                  <Button
                    icon="Trash2"
                    label="Delete playlist"
                    onClick={() => dialog({ kind: "delete" })}
                  />
                )}
                {view === "Recently played" && !!recent.length && (
                  <Button onClick={() => dialog({ kind: "clear" })}>Clear history</Button>
                )}
              </div>
              {view === "Search" && busy ? (
                <p role="status">Searching YouTube…</p>
              ) : collection.length ? (
                collection.map((t, i) => row(t, i, collection, view === "Queue"))
              ) : (
                <div class="empty">
                  <Icon name={views[view] || "Music2"} size={34} />
                  <h2>
                    {searchEmpty
                      ? "YouTube search is unavailable"
                      : view === "Search"
                        ? "No videos found"
                        : view === "Queue"
                          ? "Your queue is empty"
                          : playlist
                            ? "No tracks yet"
                            : view === "Favourites"
                              ? "No favourites yet"
                              : "No listening history yet"}
                  </h2>
                  <p>
                    {playlist
                      ? "Use a track’s options to add it here."
                      : view === "Queue"
                        ? "Add a track with the queue button."
                        : view === "Favourites"
                          ? "Use the heart to save a track."
                          : view === "Search"
                            ? "Try another search or paste a YouTube link."
                            : "Play a track to see it here."}
                  </p>
                  <Button
                    class="primary"
                    onClick={() => (searchEmpty ? find(query) : input.current.focus())}
                  >
                    {searchEmpty ? "Retry" : "Search YouTube"}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </main>
      {song && (
        <>
          {reading && (
            <div class="listening">
              {coverOpen && (
                <section class="album" aria-label="Now playing">
                  <Button label="Collapse artwork" onClick={closeCover}>
                    <Cover song={song} large album />
                  </Button>
                  <Label song={song} />
                </section>
              )}
              <Lyrics
                key={song.id}
                song={song}
                close={coverOpen ? closeCover : () => showLyrics(false)}
                wide={wide}
                openCover={openCover}
                toggleWide={coverOpen ? undefined : toggleWide}
              />
            </div>
          )}
          {reading && !coverOpen && (
            <>
              <PanelHandle side="left" value={libraryWidth} onChange={setLibraryWidth} />
              <PanelHandle side="right" value={queueWidth} onChange={setQueueWidth} />
            </>
          )}
          <aside
            aria-label="Player and queue"
            inert={reading && queueWidth === 0 ? true : undefined}
          >
            <div class="slot" />
            {missing && <Button onClick={exit}>Check playback on YouTube</Button>}
            <div class="now">
              <button
                type="button"
                class="nowTrack"
                aria-label={"Open Now Playing for " + song.title}
                onClick={openCover}
              >
                <Cover song={song} />
                <Label song={song} />
              </button>
              <Button icon="Ellipsis" label="Track options" onClick={() => openList(song)} />
            </div>
            <div class="group">
              <h2>Up next {queue.length > 0 && <span class="count">{queue.length}</span>}</h2>
              {queue.length > 0 && <Button onClick={() => visit("Queue")}>Edit queue</Button>}
            </div>
            <div class="upnext" ref={queueList}>
              {queue.length ? (
                queue.map((t, i) => (
                  <div class="row" key={t.id}>
                    <Button
                      class="track"
                      label={"Play " + t.title + " now"}
                      onClick={() => play(t)}
                    >
                      <span class="queueArt">
                        <Cover song={t} />
                        <Icon name="Play" size={16} filled />
                      </span>
                      <Label song={t} />
                    </Button>
                    {i > 0 && (
                      <Button
                        class="promote"
                        icon="ArrowUp"
                        size={16}
                        label={"Play next " + t.title}
                        onClick={() => promote(t)}
                      />
                    )}
                    <Button
                      icon="X"
                      label="Remove from queue"
                      onClick={() => change({ queue: without(queue, t) })}
                    />
                  </div>
                ))
              ) : (
                <Button
                  class="queueSearch"
                  icon="Search"
                  size={16}
                  onClick={() => input.current?.select()}
                >
                  Search for a track
                </Button>
              )}
            </div>
          </aside>
          <div class="dockEdge" aria-hidden="true" />
          <Transport
            blockAds={lib.blockAds}
            trackToggle={trackToggle}
            coverOpen={coverOpen}
            toggleCover={() => {
              coverOrigin.current = null;
              expand(false);
              setCoverOpen(!coverOpen);
            }}
            lyrics={reading}
            toggleLyrics={() => {
              setCoverOpen(false);
              showLyrics(!reading);
            }}
            {...{ song, next, prev, repeat, shuffle, queue, notice }}
            cycle={() => change({ repeat: !repeat })}
            mix={() =>
              change({
                queue: shuffle
                  ? (state.original || queue)
                      .filter((t) => has(queue, t))
                      .concat(queue.filter((t) => !has(state.original || [], t)))
                  : shuffled(queue),
                original: shuffle ? [] : queue,
                shuffle: !shuffle,
              })
            }
            favorite={has(favorites, song)}
            like={() => like(song)}
            showQueue={() => visit("Queue")}
          />
        </>
      )}
      {toast && (
        <div class="toast" role="status">
          {toast}
        </div>
      )}
      {modal && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => dialog(null)}
        >
          <div class="group">
            <h2>
              {
                {
                  create: "New playlist",
                  save: "Save track",
                  delete: "Delete playlist?",
                  clear: "Clear listening history?",
                }[modal.kind]
              }
            </h2>
            <Button label="Close" icon="X" onClick={() => dialog(null)} />
          </div>
          {modal.kind === "create" ? (
            <form onSubmit={create}>
              <input
                name="title"
                aria-label="Playlist name"
                required
                pattern={String.raw`.*\S.*`}
                maxLength={60}
                autocomplete="off"
                placeholder="Playlist name"
                autoFocus
              />
              <button type="submit" class="primary">
                Create playlist
              </button>
            </form>
          ) : modal.kind === "save" ? (
            <>
              <div class="track">
                <Cover song={modal.song} />
                <Label song={modal.song} />
              </div>
              <Button
                icon="Heart"
                filled={has(favorites, modal.song)}
                onClick={() => {
                  like(modal.song);
                  dialog(null);
                }}
              >
                {has(favorites, modal.song) ? "Remove from favourites" : "Add to favourites"}
              </Button>
              <Button
                icon="ListPlus"
                onClick={() => {
                  add(modal.song);
                  dialog(null);
                }}
              >
                Add to queue
              </Button>
              <Button icon="Plus" onClick={() => dialog({ ...modal, kind: "create" })}>
                New playlist
              </Button>
              {lists.map((p) => (
                <Button
                  icon={has(p.tracks, modal.song) ? "Check" : "ListMusic"}
                  onClick={() => {
                    update({ ...p, tracks: toggle(p.tracks, modal.song) });
                    dialog(null);
                    notice(
                      has(p.tracks, modal.song) ? "Removed from playlist" : "Added to playlist",
                    );
                  }}
                >
                  {p.name}
                </Button>
              ))}
            </>
          ) : (
            <Button
              class="primary"
              onClick={() => {
                if (modal.kind === "clear") save({ recent: [] });
                else {
                  save({ lists: lists.filter((p) => p.id !== view) });
                  visit("Home");
                }
                dialog(null);
              }}
            >
              {modal.kind === "clear" ? "Clear history" : "Delete " + playlist?.name}
            </Button>
          )}
        </dialog>
      )}
    </div>
  );
}
