import { useEffect, useRef, useState } from "preact/hooks";
import { Button } from "./ui.jsx";
import { video, inAd, currentId } from "./player.js";
import { fetchLyrics, lookupTerms } from "./lyrics.js";

function TimedLines({ lines, song }) {
  const box = useRef();
  const [active, highlight] = useState(-1);
  const [follow, auto] = useState(true);
  const [sync, align] = useState(false);
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    function tick() {
      const v = video();
      if (!v || inAd() || currentId() !== song.id) return;
      highlight(lines.findLastIndex((line) => line.time + offset <= v.currentTime));
    }
    tick();
    const id = setInterval(tick, 150);
    return () => clearInterval(id);
  }, [offset, lines, song.id]);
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
    auto(true);
  }
  return (
    <>
      <div class="lineTools">
        <Button
          onClick={() => {
            align(!sync);
            auto(sync);
          }}
          aria-pressed={sync}
        >
          {sync ? "Cancel sync" : "Adjust sync"}
        </Button>
        {sync ? (
          <span>Choose the line playing now</span>
        ) : (
          <>
            {offset !== 0 && <Button onClick={() => setOffset(0)}>Reset timing</Button>}
            {!follow && <Button onClick={() => auto(true)}>Follow playback</Button>}
          </>
        )}
      </div>
      <div
        class="verses"
        ref={box}
        onWheel={() => auto(false)}
        onTouchStart={() => auto(false)}
        onKeyDown={(e) => {
          if (e.key === "Tab") auto(false);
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

export function Lyrics({ song, close }) {
  const [manual, correct] = useState(null);
  const { track_name, artist_name } = manual ?? lookupTerms(song);
  const [attempt, retry] = useState(0);
  const [result, set] = useState();
  useEffect(() => {
    const controller = new AbortController();
    set(undefined);
    const timer = setTimeout(() => {
      fetchLyrics({ track_name, artist_name }, video()?.duration || 0, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) set(data);
        })
        .catch(() => {
          if (!controller.signal.aborted) set({ error: true });
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [track_name, artist_name, attempt]);
  return (
    <section class="lyrics" aria-label="Lyrics">
      <div class="group">
        <h2>Lyrics</h2>
        <small>LRCLIB</small>
        <Button label="Close lyrics" icon="X" onClick={close} />
      </div>
      {result?.lines?.length ? (
        <TimedLines song={song} lines={result.lines} />
      ) : result?.plain ? (
        <div class="plain" tabIndex={0}>
          {result.plain}
        </div>
      ) : (
        <div class="lyricStatus" role="status">
          <p>
            {result === undefined
              ? "Looking for lyrics…"
              : result?.error
                ? "Couldn’t reach LRCLIB."
                : result?.instrumental
                  ? "Instrumental track"
                  : "No matching lyrics for this video."}
          </p>
          {result === null && (
            <form
              class="lyricSearch"
              onSubmit={(event) => {
                event.preventDefault();
                const fields = new FormData(event.currentTarget);
                correct({
                  track_name: fields.get("title").trim(),
                  artist_name: fields.get("artist").trim(),
                });
                retry(attempt + 1);
              }}
            >
              <input
                name="title"
                required
                aria-label="Song title"
                placeholder="Song title"
                defaultValue={track_name}
              />
              <input
                name="artist"
                required
                aria-label="Artist"
                placeholder="Artist"
                defaultValue={artist_name === "YouTube" ? "" : artist_name}
              />
              <button type="submit" class="primary">
                Search lyrics
              </button>
            </form>
          )}
          {result?.error && <Button onClick={() => retry(attempt + 1)}>Retry</Button>}
        </div>
      )}
    </section>
  );
}
