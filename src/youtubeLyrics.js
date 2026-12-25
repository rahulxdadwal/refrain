import { lyricSources } from "./player.js";

// Require a standalone heading so "Lyrics by ..." credits aren't treated as verses.
export function descriptionLyrics(description) {
  if (typeof description !== "string") return null;
  const rows = description.split(/\r?\n/).map((row) => row.trim());
  const heading = rows.findIndex((row) => /^(?:song\s+)?lyrics\s*[:：-]?$/i.test(row));
  if (heading < 0) return null;
  const lines = [];
  for (const row of rows.slice(heading + 1)) {
    if (
      /https?:\/\/|^[@#©℗]|^[-_=*]{3,}$|^(?:credits|follow|subscribe|marketed|distributed|stream|listen now|connect with)\b/i.test(
        row,
      )
    )
      break;
    if (row || lines.at(-1)) lines.push(row);
  }
  return lines.filter((row) => /\p{L}/u.test(row)).length >= 2 ? lines.join("\n").trim() : null;
}

export function captionLines(data) {
  const lines = [];
  for (const event of data?.events ?? []) {
    if (!Number.isFinite(event?.tStartMs) || event.tStartMs < 0 || !Array.isArray(event.segs))
      continue;
    const text = event.segs
      .map((s) => s.utf8)
      .join("")
      .replace(/\s+/g, " ")
      .trim();
    if (!text || /^(?:[♪♫\s]+|\[.*?\]|\(music\))$/i.test(text)) continue;
    lines.push({ time: event.tStartMs / 1000, text });
  }
  return lines.sort((a, b) => a.time - b.time);
}

export async function youtubeLyrics(id, signal) {
  signal.throwIfAborted();
  const source = lyricSources(id);
  const plain = descriptionLyrics(source?.description);
  const fallback = plain ? { lines: [], plain } : null;
  if (!source?.captionUrl) return fallback;
  try {
    const lines = await timedCaptions(source.captionUrl, id, signal);
    return lines?.length ? { lines } : fallback;
  } catch (error) {
    signal.throwIfAborted();
    if (!fallback) throw error;
    return fallback;
  }
}

async function timedCaptions(captionUrl, id, signal) {
  // URLs come from page-world events. Only fetch this video's YouTube captions.
  const url = new URL(captionUrl);
  if (
    !["https://www.youtube.com", "https://m.youtube.com"].includes(url.origin) ||
    url.pathname !== "/api/timedtext" ||
    url.searchParams.get("v") !== id
  )
    return null;
  url.searchParams.set("fmt", "json3");
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
  });
  if (!response.ok) return null;
  const body = await response.text();
  if (!body.trim()) return null;
  return captionLines(JSON.parse(body));
}
