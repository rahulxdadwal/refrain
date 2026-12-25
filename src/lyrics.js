import { youtubeLyrics } from "./youtubeLyrics.js";
import { resolveCredits } from "./catalog.js";
// YouTube video titles frequently include credits that aren't part of the song name.
export function lookupTerms(input) {
  const song = resolveCredits(input);
  const primary = (value) => value.replace(/\s+(?:ft\.?|feat\.?|featuring)\s+.*/i, "").trim();
  // Label uploads often place the performer between the format and producer credits.
  const credit = song.title.match(
    /^(.+?)\s*[(\[]official\s+(?:audio|(?:music\s+)?video)[)\]]\s*(?!\s*(?:ft\.?|feat\.?|featuring)\s)([\p{L}\p{N}][^|]{0,60})\|/iu,
  );
  // Some artists put their channel name after the song, followed by a hook.
  const reversed = song.title.match(/^(.+?)\s*[-–—]\s*([^([|]+?)(?=\s*[(\[|]|$)/u);
  const title =
    reversed && normalize(reversed[2]) === normalize(song.artist)
      ? reversed[1]
      : (credit?.[1] ?? song.title);
  const artist = credit?.[2] ?? song.artist;
  return {
    track_name: primary(
      title
        .replace(/\s*[(\[](?:ft\.?|feat\.?|with|official|lyrics?\b|audio\b).*?[)\]]/gi, "")
        .split("|")[0],
    ),
    artist_name: primary(artist).split(/, | & /)[0],
  };
}

export function parseLyrics(source) {
  const lines = [];
  for (const row of source.split(/\r?\n/)) {
    const text = row.replace(/\[[^\]]*\]/g, "").trim();
    if (!text || text === "♪") continue;
    for (const match of row.matchAll(/\[(\d+):(\d{2}(?:\.\d+)?)\]/g)) {
      lines.push({ time: Number(match[1]) * 60 + Number(match[2]), text });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

const normalize = (value) =>
  value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
export function chooseLyrics(hits, terms, duration) {
  const title = normalize(terms.track_name),
    artist = normalize(terms.artist_name);
  const rank = (h) =>
    Number(!!h.syncedLyrics) * 4 +
    Number(normalize(h.artistName) === artist) * 2 -
    Math.min(1, Math.abs(h.duration - duration) / 60);
  return hits
    .filter(
      (h) =>
        h.trackName &&
        h.artistName &&
        (h.syncedLyrics || h.plainLyrics || h.instrumental) &&
        normalize(lookupTerms({ title: h.trackName, artist: h.artistName }).track_name) === title &&
        normalize(h.artistName).includes(artist),
    )
    .sort((a, b) => rank(b) - rank(a))[0];
}

async function lrclibLyrics(terms, duration, signal) {
  if (!terms.track_name || !terms.artist_name || terms.artist_name === "YouTube") return null;
  async function search(params) {
    const response = await fetch("https://lrclib.net/api/search?" + new URLSearchParams(params), {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    });
    if (!response.ok) throw Error("Lyrics unavailable");
    return chooseLyrics(await response.json(), terms, duration);
  }
  let hit = await search(terms);
  // LRCLIB's fielded and free-text indexes can return different recordings.
  if (!hit?.syncedLyrics && !hit?.instrumental) {
    try {
      const alternative = await search({ q: terms.track_name + " " + terms.artist_name });
      if (alternative?.syncedLyrics || !hit) hit = alternative;
    } catch (error) {
      if (!hit || signal.aborted) throw error;
    }
  }
  if (!hit) return null;
  const lines = parseLyrics(hit.syncedLyrics || "");
  return { lines, plain: hit.plainLyrics, instrumental: hit.instrumental };
}

export async function fetchLyrics(terms, duration, signal, videoId) {
  let error, result;
  try {
    result = await lrclibLyrics(terms, duration, signal);
    if (result?.lines.length || result?.instrumental) return result;
  } catch (cause) {
    signal.throwIfAborted();
    error = cause;
  }
  try {
    const fallback = await youtubeLyrics(videoId, signal);
    if (fallback?.lines.length) return fallback;
    if (!result?.plain) result = fallback;
  } catch (cause) {
    signal.throwIfAborted();
    error = cause;
  }
  if (!result && error) throw error;
  return result;
}

export function estimateLines(plain, duration) {
  if (!plain || !Number.isFinite(duration) || duration <= 0) return [];
  const rows = plain
    .split(/\r?\n/)
    .map((row) => row.trim())
    .filter(Boolean);
  if (rows.length < 2) return [];
  return rows.map((text, i) => ({ text, time: (duration * i) / rows.length }));
}
