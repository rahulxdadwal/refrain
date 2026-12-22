import { useEffect, useState } from "preact/hooks";
import { Button, Cover, Label } from "./ui.jsx";
import { video, inAd, clock } from "./player.js";

export function Transport({
  blockAds,
  song,
  prev,
  next,
  repeat,
  cycle,
  shuffle,
  mix,
  favorite,
  like,
  notice,
  queue,
  showQueue,
  lyrics,
  toggleLyrics,
  trackToggle,
  coverOpen,
  toggleCover,
}) {
  const [status, set] = useState({});
  useEffect(() => {
    let lastSkip;
    function update() {
      const v = video();
      const ad = inAd();
      if (blockAds && ad) {
        const skip = document.querySelector(
          "#movie_player .ytp-skip-ad-button, #movie_player .ytp-ad-skip-button, #movie_player .ytp-ad-skip-button-modern",
        );
        // Only use YouTube's own available Skip button, once per appearance.
        if (skip?.offsetWidth && !skip.matches(':disabled, [aria-disabled="true"]')) {
          if (skip !== lastSkip) skip.click();
          lastSkip = skip;
        } else lastSkip = null;
      } else lastSkip = null;
      set({
        playing: v && !v.paused,
        time: v?.currentTime || 0,
        length: Number.isFinite(v?.duration) ? v.duration : 0,
        ad,
        volume: v?.muted ? 0 : (v?.volume ?? 1),
        ready: !!v,
      });
    }
    update();
    const timer = setInterval(update, 350);
    return () => clearInterval(timer);
  }, [blockAds]);
  const { playing, time, length, ad, volume, ready } = status;
  function play() {
    if (!video()) return;
    if (playing) video().pause();
    else
      video()
        .play()
        .catch(() => notice("Press play in the YouTube player."));
  }
  return (
    <footer>
      <div class="identity">
        <button
          type="button"
          ref={trackToggle}
          class="trackToggle"
          aria-label={(coverOpen ? "Collapse " : "Expand ") + song.title + " by " + song.artist}
          aria-expanded={coverOpen}
          onClick={toggleCover}
        >
          <Cover song={song} />
          <Label song={song} />
        </button>
        <Button
          icon="MessageSquareQuote"
          label="Lyrics"
          aria-pressed={lyrics}
          onClick={toggleLyrics}
        />
        <Button
          icon="Heart"
          label={favorite ? "Remove from favourites" : "Add to favourites"}
          class={favorite ? "accent" : ""}
          filled={favorite}
          onClick={like}
        />
      </div>
      <div class="transport">
        <div class="controls">
          <Button
            icon="Shuffle"
            label="Shuffle queue"
            aria-pressed={shuffle}
            onClick={mix}
            disabled={!queue.length}
          />
          <Button icon="SkipBack" label="Previous" filled onClick={prev} disabled={ad} />
          <Button
            icon={playing ? "Pause" : "Play"}
            label={playing ? "Pause" : "Play"}
            class="round"
            filled
            onClick={play}
            disabled={!ready}
          />
          <Button
            icon="SkipForward"
            label="Next"
            filled
            onClick={next}
            disabled={!queue.length || ad}
          />
          <Button icon="Repeat1" label="Repeat track" aria-pressed={repeat} onClick={cycle} />
        </div>
        <div class="progress">
          <span>{clock(time)}</span>
          <input
            type="range"
            min="0"
            max={length || 1}
            value={time || 0}
            aria-label="Seek"
            disabled={ad || !length}
            onInput={(e) => {
              if (video() && !inAd()) video().currentTime = +e.target.value;
            }}
          />
          <span>{clock(length)}</span>
        </div>
      </div>
      <div class="volume">
        <Button
          icon={volume ? "Volume2" : "VolumeX"}
          label={volume ? "Mute" : "Unmute"}
          disabled={!ready}
          onClick={() => {
            const v = video();
            if (!v) return;
            v.muted = !!volume;
            if (!v.volume) v.volume = 0.6;
          }}
        />
        <input
          aria-label="Volume"
          type="range"
          min="0"
          max="1"
          step=".01"
          value={volume ?? 1}
          onInput={(e) => {
            const v = video();
            if (v) {
              v.volume = +e.target.value;
              v.muted = false;
            }
          }}
          disabled={!ready}
        />
        <Button icon="ListMusic" label="Open queue" onClick={showQueue} />
      </div>
    </footer>
  );
}
