import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Button, Cover } from "./ui.jsx";
import { video, inAd, currentId } from "./player.js";
import { estimateLines, fetchLyrics, fitPlayback, lookupTerms } from "./lyrics.js";

function TimedLines({ lines, song, renderActions, estimated }) {
  const box = useRef();
  const resumeTimer = useRef();
  const [active, highlight] = useState(-1);
  const [follow, auto] = useState(true);
  const [sync, align] = useState(false);
  const [offset, setOffset] = useState(0);
  function resume() {
    clearTimeout(resumeTimer.current);
    auto(true);
  }
  function browse() {
    if (sync) return;
    auto(false);
    clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(resume, 3000);
  }
  useEffect(() => () => clearTimeout(resumeTimer.current), []);
  useEffect(() => {
    function tick() {
      const v = video();
      if (!v || inAd() || currentId() !== song.id) return;
      highlight(lines.findLastIndex((line) => line.time + offset <= v.currentTime));
    }
    function onSeek(event) {
      if (event.target !== video() || inAd() || currentId() !== song.id) return;
      tick();
      if (!sync) resume();
    }
    // Both the native player and Refrain's slider seek the same media element.
    document.addEventListener("seeking", onSeek, true);
    document.addEventListener("seeked", onSeek, true);
    tick();
    const id = setInterval(tick, 150);
    return () => {
      clearInterval(id);
      document.removeEventListener("seeking", onSeek, true);
      document.removeEventListener("seeked", onSeek, true);
    };
  }, [offset, lines, song.id, sync]);
  useEffect(() => {
    const list = box.current;
    if (!follow || !list) return;
    const row = list.children[active];
    function center() {
      list.scrollTo({
        top: row ? row.offsetTop - (list.clientHeight - row.offsetHeight) / 2 : 0,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    }
    center();
    const resize = new ResizeObserver(center);
    resize.observe(list);
    return () => resize.disconnect();
  }, [active, follow]);
  function select(line) {
    const v = video();
    if (!v || inAd() || currentId() !== song.id) return;
    if (sync) {
      setOffset(v.currentTime - line.time);
      align(false);
    } else v.currentTime = Math.max(0, line.time + offset);
    resume();
  }
  return (
    <>
      <div class="group">
        <div class="lineTools">
          {sync ? (
            <span>Choose the line playing now</span>
          ) : (
            <>
              {estimated && follow && !offset && <span>Estimated timing</span>}
              {offset !== 0 && <Button onClick={() => setOffset(0)}>Reset timing</Button>}
              {!follow && <Button onClick={resume}>Follow playback</Button>}
            </>
          )}
        </div>
        {renderActions(
          <Button
            onClick={() => {
              clearTimeout(resumeTimer.current);
              align(!sync);
              auto(sync);
            }}
            class="syncToggle"
            aria-pressed={sync}
          >
            Adjust sync
          </Button>,
        )}
      </div>
      <div
        class="verses"
        ref={box}
        onWheel={browse}
        onTouchMove={browse}
        onTouchEnd={() => {
          if (!follow) browse();
        }}
        onKeyDown={(e) => {
          if (["Tab", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"].includes(e.key))
            browse();
        }}
      >
        {lines.map((line, i) => (
          <Button
            key={i}
            aria-current={active === i ? "true" : undefined}
            onClick={() => select(line)}
          >
            <span>{line.text}</span>
          </Button>
        ))}
      </div>
    </>
  );
}

export function Lyrics({ song, close, wide, toggleWide, openCover }) {
  const [editing, edit] = useState(false);
  const [manual, correct] = useState(null);
  const detected = lookupTerms(song);
  const { speed } = detected;
  const { track_name, artist_name } = manual ?? detected;
  const [attempt, retry] = useState(0);
  const [result, set] = useState();
  const [adActive, setAdActive] = useState(() => Boolean(inAd()));
  useEffect(() => {
    const check = () => setAdActive(Boolean(inAd()));
    check();
    const t = setInterval(check, 400);
    return () => clearInterval(t);
  }, [song.id]);
  useEffect(() => {
    if (adActive && !manual) {
      set(undefined);
      return;
    }
    const controller = new AbortController();
    set(undefined);
    const timer = setTimeout(() => {
      const dur = !inAd() && Number.isFinite(video()?.duration) ? video().duration : 0;
      fetchLyrics({ track_name, artist_name, speed }, dur, controller.signal, song.id, {
        automatic: !manual,
      })
        .then((data) => {
          if (!controller.signal.aborted && currentId() === song.id) set(data);
        })
        .catch(() => {
          if (!controller.signal.aborted && currentId() === song.id) set({ error: true });
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [song.id, track_name, artist_name, speed, attempt, manual, adActive]);
  const [duration, setDuration] = useState(0);
  const plain = result?.lines?.length ? null : result?.plain;
  useEffect(() => {
    if (!plain && !speed) return;
    function update() {
      if (!inAd() && currentId() === song.id) setDuration(video()?.duration || 0);
    }
    update();
    document.addEventListener("durationchange", update, true);
    document.addEventListener("playing", update, true);
    return () => {
      document.removeEventListener("durationchange", update, true);
      document.removeEventListener("playing", update, true);
    };
  }, [plain, speed, song.id]);
  const lines = useMemo(
    () =>
      plain
        ? estimateLines(plain, duration)
        : fitPlayback(result?.lines, result?.originalDuration, duration, speed),
    [plain, duration, result, speed],
  );
  const renderActions = (syncToggle) => (
    <>
      <Button class="coverShortcut" label="Show cover art" hidden={!toggleWide} onClick={openCover}>
        <Cover song={song} />
      </Button>
      {toggleWide && (
        <Button
          icon={wide ? "FoldHorizontal" : "UnfoldHorizontal"}
          label={wide ? "Restore panels" : "Expand lyrics"}
          onClick={toggleWide}
        />
      )}
      {!editing && (lines?.length || plain) && (
        <Button icon="Search" label="Search lyrics" onClick={() => edit(true)} />
      )}
      {syncToggle}
      <Button label={toggleWide ? "Close lyrics" : "Close Now Playing"} icon="X" onClick={close} />
    </>
  );
  const unavailable = result !== undefined && !result?.lines?.length && !result?.plain;
  return (
    <section
      class="lyrics"
      aria-label="Lyrics"
      data-unavailable={unavailable && !editing ? "true" : undefined}
    >
      {(editing || !lines?.length) && <div class="group">{renderActions()}</div>}
      {!editing && lines?.length ? (
        <TimedLines
          song={song}
          lines={lines}
          estimated={!!plain || lines !== result.lines}
          renderActions={renderActions}
        />
      ) : !editing && result?.plain ? (
        <div class="plain" tabIndex={0}>
          {result.plain}
        </div>
      ) : (
        <div class="lyricStatus">
          <p role="status">
            {editing
              ? "Search lyrics"
              : result === undefined
                ? "Looking for lyrics…"
                : result?.error
                  ? "Couldn’t load lyrics."
                  : result?.instrumental
                    ? "Instrumental track"
                    : "No matching lyrics for this video."}
          </p>
          {unavailable && !editing && (
            <Button class="findLyrics" icon="Search" size={16} onClick={() => edit(true)}>
              Search lyrics
            </Button>
          )}
          {editing && (
            <form
              class="lyricSearch"
              onSubmit={(event) => {
                event.preventDefault();
                const fields = new FormData(event.currentTarget);
                correct({
                  track_name: fields.get("title").trim(),
                  artist_name: fields.get("artist").trim(),
                });
                edit(false);
                retry(attempt + 1);
              }}
            >
              <input
                autoFocus
                name="title"
                required
                pattern=".*\S.*"
                aria-label="Song title"
                placeholder="Song title"
                defaultValue={track_name}
              />
              <input
                name="artist"
                aria-label="Artist (optional)"
                placeholder="Artist (optional)"
                defaultValue={manual?.artist_name ?? (speed ? artist_name : "")}
              />
              <div class="actions">
                <Button onClick={() => edit(false)}>Cancel</Button>
                <button type="submit" class="primary">
                  Search lyrics
                </button>
              </div>
            </form>
          )}
          {result?.error && !editing && <Button onClick={() => retry(attempt + 1)}>Retry</Button>}
        </div>
      )}
    </section>
  );
}
