export const validId = (id) => typeof id === "string" && /^[\w-]{11}$/.test(id);

export function fromLink(input) {
  try {
    const url = new URL(input);
    const host = url.hostname.replace(/^(www|m)\./, "");
    const id =
      host === "youtu.be"
        ? url.pathname.slice(1)
        : host === "youtube.com" && url.pathname === "/watch"
          ? url.searchParams.get("v")
          : null;
    return validId(id) ? id : null;
  } catch {
    return null;
  }
}

// Some label uploads use "Song - Lyrical (version) | Singer | ..."
// or "Lyrical: Song | Singer | ..." instead of "Artist - Song".
// Also repair entries saved by older builds.
export function resolveCredits(song) {
  const [format, credit] = song.title.split("|").map((part) => part.trim());
  const noiseCredit =
    /^(?:ft\.?|feat\.?|featuring|official|lyrics?|out now|full video|\d{4})\b/i;
  const prefixed = format.match(
    /^(?:official\s+)?(?:lyrical(?:\s+video)?|lyrics?|lyric\s+video|music\s+video|audio(?:\s+song)?|video\s+song|full\s+(?:video(?:\s+song)?|song)|video)\s*[:：–—-]\s*(.+)$/i,
  );
  if (prefixed?.[1]?.trim()) {
    return {
      ...song,
      title: prefixed[1].trim(),
      artist: credit && !noiseCredit.test(credit) ? credit : song.artist,
    };
  }
  const lyrical = format.match(
    /^(.+?)\s*[(\[](?:official\s+)?(?:lyrical|lyrics?)(?:\s+video)?[)\]]\s*(.*)$/i,
  );
  const singer = lyrical?.[2] || credit;
  // Label uploads often put the performer immediately after the format.
  const name =
    lyrical?.[1].trim() ||
    format
      .replace(/\s*[(\[]official\s+(?:(?:music\s+)?video|audio|visuali[zs]er)[)\]]$/i, "")
      .trim();
  if (name && name !== format && singer && !noiseCredit.test(singer))
    return { ...song, title: name, artist: singer };
  if (
    !/^(?:official\s+)?(?:lyrical|lyrics?|lyric video|music video|audio|video song|video)\b/i.test(
      format,
    ) ||
    !singer ||
    !song.artist ||
    song.artist === "YouTube"
  )
    return song;
  return { ...song, title: song.artist, artist: singer };
}

export function track(id, rawTitle, channel = "", duration = "") {
  let title =
    rawTitle
      ?.trim()
      .replace(
        /\s*[(\[](?:official\s+)?(?:music video|video|audio|visuali[zs]er|lyrical video|lyric video|lyrics|official video|HD|4K)[)\]](?=\s*(?:$|ft\.|feat\.))/i,
        "",
      ) || "YouTube video";
  let artist = channel
    .trim()
    .replace(/ - Topic$/i, "")
    .replace(/VEVO$/i, "");
  const split = title.match(/^(.{1,55}?)\s+[-–—]\s+(.+)$/);
  if (split) {
    const left = split[1].trim();
    const right = split[2].trim();
    const norm = (v) =>
      v
        .normalize("NFKD")
        .toLowerCase()
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\p{L}\p{M}\p{N}]/gu, "");
    const rightParts = right
      .split("|")
      .map((part) => part.replace(/\s*[([].*$/, "").trim())
      .filter(Boolean);
    const channelNorm = norm(artist);
    if (
      channelNorm &&
      norm(left) !== channelNorm &&
      rightParts.some((part) => norm(part) === channelNorm)
    ) {
      title = left;
      artist = rightParts[0];
    } else {
      artist = left;
      title = right;
    }
  }
  return resolveCredits({ id, title, artist: artist || "YouTube", duration });
}

export function mergeTracks(...lists) {
  const seen = new Set();
  return lists.flat().filter((t) => {
    if (!validId(t?.id) || seen.has(t.id)) return false;
    seen.add(t.id);
    return true;
  });
}

// Read only the public search page returned for the user's query. Never execute
// page scripts or follow continuations. YouTube uses two result layouts.
export function results(html) {
  const match = html.match(/var ytInitialData\s*=\s*(\{.*?\});\s*<\/script>/s);
  const sections =
    match &&
    JSON.parse(match[1]).contents?.twoColumnSearchResultsRenderer?.primaryContents
      ?.sectionListRenderer?.contents;
  if (!sections) throw Error("Unsupported YouTube results");
  const items = sections.flatMap((s) => s.itemSectionRenderer?.contents || []);
  const text = (v) => v?.simpleText || v?.runs?.map((r) => r.text).join("") || "";
  return mergeTracks(
    items.map((item) => {
      const video = item.videoRenderer;
      if (video)
        return track(
          video.videoId,
          text(video.title),
          text(video.ownerText || video.longBylineText),
          text(video.lengthText),
        );
      const card = item.lockupViewModel;
      const meta = card?.metadata?.lockupMetadataViewModel;
      if (meta && card.contentType === "LOCKUP_CONTENT_TYPE_VIDEO") {
        const rows = meta.metadata?.contentMetadataViewModel?.metadataRows;
        return track(
          card.contentId,
          meta.title?.content,
          rows?.[0]?.metadataParts?.[0]?.text?.content,
        );
      }
    }),
  );
}

export async function search(query, signal) {
  const res = await fetch("/results?search_query=" + encodeURIComponent(query), {
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  });
  if (!res.ok) throw Error("Search unavailable");
  return results(await res.text());
}

export function suggestions() {
  const items = document.querySelectorAll(
    "ytd-watch-flexy:not([hidden]) #related yt-lockup-view-model, ytd-compact-video-renderer, ytd-browse:not([hidden]) ytd-rich-item-renderer, ytd-search:not([hidden]) ytd-video-renderer",
  );
  return mergeTracks(
    Array.from(items, (el) => {
      const a = el.querySelector(
        'a#video-title, h3 a[href*="/watch"], a.yt-lockup-metadata-view-model__title',
      );
      const id = a && fromLink(a.href);
      if (!id || !a.textContent.trim() || el.closest("[hidden]")) return;
      return track(
        id,
        a.textContent,
        el.querySelector('a[href^="/@"],a[href^="/channel/"]')?.textContent,
      );
    }),
  ).slice(0, 24);
}

export const picks = [
  track("34Na4j8AVgA", "Starboy", "The Weeknd feat. Daft Punk"),
  track("TUVcZfQe-Kw", "Levitating", "Dua Lipa feat. DaBaby"),
  track("H5v3kku4y6Q", "As It Was", "Harry Styles"),
  track("4NRXx6U8ABQ", "Blinding Lights", "The Weeknd"),
  track("1G4isv_Fylg", "Paradise", "Coldplay"),
  track("kJQP7kiw5Fk", "Despacito", "Luis Fonsi feat. Daddy Yankee"),
  track("hT_nvWreIhg", "Counting Stars", "OneRepublic"),
  track("9bZkp7q19f0", "Gangnam Style", "PSY"),
  track("0KSOMA3QBU0", "Dark Horse", "Katy Perry feat. Juicy J"),
  track("60ItHLz5WEA", "Faded", "Alan Walker"),
  track("JGwWNGJdvx8", "Shape of You", "Ed Sheeran"),
  track("OPf0YbXqDm0", "Uptown Funk", "Mark Ronson feat. Bruno Mars"),
];
