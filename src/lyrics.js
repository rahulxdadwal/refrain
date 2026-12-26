import { youtubeLyrics } from "./youtubeLyrics.js";
import { resolveCredits } from "./catalog.js";

// The Aashiqui 2 hook is often used as the upload title. Keep qualifiers
// like "unplugged" intact so other recordings don't match by substring.
function catalogTitle(title) {
  title =
    title
      .replace(
        /\s*(?:[-–—:]\s*)?(?:\bofficial\s+(?:music\s+)?(?:video|audio|visuali[sz]er)|\b(?:full\s+)?(?:lyric(?:al|s)?\s+video|video\s+song|audio\s+song)|\bfull\s+song)\s*(?:hd|4k)?$/i,
        "",
      )
      .replace(/\s+[-–—]\s+(?:lyrics?|from\s+["“].*["”])$/i, "")
      .trim() || title;
  return /^sunn?\s+raha\s+hai(?:\s+na\s+tu)?$/i.test(title) ? "Sunn Raha Hai" : title;
}

// Speed labels often occupy their own credit field between song and singer.
function speedEdit(title) {
  const parts = title.split("|").map((part) => part.trim());
  const tag =
    /(?:^|\s*[(\[]|\s+[-–—]\s+)\s*(slowed(?:\s+down)?|sped\s*up)(?:\s*(?:\+|&|and)?\s*reverb(?:ed)?)?\s*[)\]]?$/i;
  const index = parts.findIndex((part) => tag.test(part));
  if (index < 0) return null;
  const match = parts[index].match(tag);
  parts[index] = parts[index].slice(0, match.index).trim();
  const [track, credit] = parts.filter(Boolean);
  if (!track) return null;
  return { track, credit, speed: /^slowed/i.test(match[1]) ? "slowed" : "sped" };
}

export function fitPlayback(lines, originalDuration, duration, speed) {
  if (!lines?.length || !speed) return lines;
  const ratio = duration / originalDuration;
  if (
    !(speed === "slowed"
      ? ratio > 1.02 && ratio <= 1.6
      : speed === "sped" && ratio < 0.98 && ratio >= 0.65)
  )
    return lines;
  return lines.map((line) => ({ ...line, time: line.time * ratio }));
}

// YouTube video titles frequently include credits that aren't part of the song name.
export function lookupTerms(input) {
  const edit = speedEdit(input.title);
  const song = edit
    ? { title: edit.track, artist: edit.credit || input.artist }
    : resolveCredits(input);
  // Movie uploads mix film, cast and singer credits after the title.
  const film = song.title.match(/^(.+?)\s*[(\[]full\s+(?:video\s+)?song[)\]]\s*\|/i);
  if (film) return { track_name: catalogTitle(film[1].trim()), artist_name: "" };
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
    ...(edit && { speed: edit.speed }),
    track_name: catalogTitle(
      primary(
        title
          .replace(
            /\s*[(\[](?:ft\.?|feat\.?|with|official|lyric(?:al|s)?\b|(?:music|full)\s+video\b|full\s+(?:video\s+)?song\b|audio\b|from\s+["“]).*?[)\]]/gi,
            "",
          )
          .split("|")[0],
      ),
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
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "");

const qualifiers =
  /^(?:remix|lofi|slowed|sped|reverb|unplugged|acoustic|live|cover|instrumental|karaoke|mashup|version)$/i;

function editDistance(a, b) {
  const m = a.length,
    n = b.length;
  const dp = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const next = dp[j];
      dp[j] =
        a[i - 1] === b[j - 1]
          ? prev
          : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = next;
    }
  }
  return dp[n];
}

function wordsSimilar(a, b) {
  if (a === b) return true;
  const min = Math.min(a.length, b.length);
  const d = editDistance(a, b);
  if (min >= 3 && d <= 1) return true;
  if (min >= 4 && d <= 2) {
    let prefix = 0;
    while (prefix < min && a[prefix] === b[prefix]) prefix++;
    if (prefix >= 3) return true;
  }
  return false;
}

function closeTokens(rawA, rawB) {
  const split = (s) =>
    s
      .split(/\s+/)
      .map(normalize)
      .filter(Boolean);
  const a = split(rawA),
    b = split(rawB);
  if (a.length < 2 || b.length < 2) return false;
  for (const w of b) {
    if (qualifiers.test(w) && !a.includes(w)) return false;
  }
  const used = new Set();
  let matched = 0;
  for (const wa of a) {
    const idx = b.findIndex((wb, j) => !used.has(j) && wordsSimilar(wa, wb));
    if (idx >= 0) {
      used.add(idx);
      matched++;
    }
  }
  return matched / a.length >= 0.75 && matched / b.length >= 0.75;
}

// Compare the whole title even when a partial query retrieved the candidate.
function closeSpelling(a, b) {
  if (Math.min(a.length, b.length) < 8) return false;
  const undouble = (s) => s.replace(/([a-z])\1+/g, "$1");
  if (undouble(a) === undouble(b)) return true;
  if (Math.abs(a.length - b.length) > 1 || !/^[a-z]+$/.test(a + b)) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + Number(a.length >= b.length)) === b.slice(i + Number(b.length >= a.length));
}

export function chooseLyrics(hits, terms, duration) {
  const titleText = catalogTitle(terms.track_name);
  const title = normalize(titleText),
    artist = normalize(terms.artist_name || "");
  const gap = (h) =>
    duration > 0 && Number.isFinite(duration) && h.duration > 0
      ? Math.abs(h.duration - duration)
      : null;
  function matchesTitle(h) {
    const candidateText = lookupTerms({ title: h.trackName, artist: h.artistName }).track_name;
    const candidate = normalize(candidateText);
    const difference = gap(h);
    if (candidate === title)
      return !terms.inferred || (difference === null ? title.length >= 8 : difference <= 25);
    if (!terms.approximate) return false;
    if (closeSpelling(title, candidate)) return difference === null ? !!artist : difference <= 12;
    if (terms.manual && closeTokens(titleText, candidateText))
      return difference === null ? true : difference <= 25;
    return false;
  }
  // Prefer a plausible recording over a different-length namesake, even
  // when the latter has timestamps. Break close ties in favor of sync.
  const rank = (h) =>
    Number((gap(h) ?? Infinity) <= 12) * 8 +
    Number(!!h.syncedLyrics) * 4 +
    Number(normalize(h.artistName) === artist) * 2 -
    Math.min(1, (gap(h) ?? 60) / 60);
  const matches = hits
    .filter(
      (h) =>
        h.trackName &&
        h.artistName &&
        (h.syncedLyrics || h.plainLyrics || h.instrumental) &&
        matchesTitle(h) &&
        (!artist || normalize(h.artistName).includes(artist)),
    )
    .sort((a, b) => rank(b) - rank(a));
  if ((terms.inferred || terms.approximate) && matches.length > 1 && gap(matches[0]) === null)
    return undefined;
  return matches[0];
}

async function lrclibLyrics(terms, duration, signal, automatic) {
  if (!terms.track_name) return null;
  if (terms.artist_name === "YouTube") {
    if (!automatic || terms.track_name === "YouTube video") return null;
    terms = { track_name: terms.track_name };
  }
  terms = { ...terms, track_name: catalogTitle(terms.track_name) };
  // Bound the entire retry sequence, including shortened queries.
  const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(12000)]);
  async function search(params, match = terms) {
    requestSignal.throwIfAborted();
    const response = await fetch("https://lrclib.net/api/search?" + new URLSearchParams(params), {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: requestSignal,
    });
    if (!response.ok) throw Error("Lyrics unavailable");
    const json = await response.json();
    const exact = chooseLyrics(json, match, duration);
    if (exact || automatic || match.approximate) return exact;
    return chooseLyrics(json, { ...match, approximate: true, manual: true }, duration);
  }
  let hit = await search(terms.artist_name ? terms : { track_name: terms.track_name });
  // LRCLIB's fielded and free-text indexes can return different recordings.
  if (!hit?.syncedLyrics && !hit?.instrumental) {
    try {
      const alternative = await search({
        q: [terms.track_name, terms.artist_name].filter(Boolean).join(" "),
      });
      if (alternative) hit = hit ? chooseLyrics([hit, alternative], terms, duration) : alternative;
    } catch (error) {
      if (!hit || signal.aborted) throw error;
    }
  }
  // A channel is only a hint. Never drop an artist supplied in the search form.
  if (!hit && automatic && terms.artist_name) {
    const titleOnly = { track_name: terms.track_name };
    hit = await search(titleOnly, { ...titleOnly, inferred: true });
  }
  if (!hit && normalize(terms.track_name).length >= 8) {
    const words = terms.track_name.split(/\s+/);
    const half = Math.ceil(words.length / 2);
    const fragments = new Set([words.slice(0, half).join(" "), words.slice(-half).join(" ")]);
    if (words.length === 1 && terms.artist_name) fragments.add(terms.artist_name);
    for (const q of fragments) {
      if (q === terms.track_name || normalize(q).length < 4) continue;
      hit = await search(
        { q },
        {
          track_name: terms.track_name,
          artist_name: automatic ? "" : terms.artist_name,
          inferred: automatic,
          approximate: true,
          manual: !automatic,
        },
      );
      if (hit) break;
    }
  }
  if (!hit) return null;
  const lines = parseLyrics(hit.syncedLyrics || "");
  return {
    lines,
    plain: hit.plainLyrics,
    instrumental: hit.instrumental,
    originalDuration: hit.duration,
  };
}

export async function fetchLyrics(terms, duration, signal, videoId, { automatic = false } = {}) {
  let error, result;
  try {
    const { speed, ...query } = terms;
    result = await lrclibLyrics(query, duration, signal, automatic && !speed);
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
