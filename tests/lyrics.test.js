import test from "node:test";
import assert from "node:assert/strict";
import { lookupTerms, parseLyrics, chooseLyrics } from "../src/lyrics.js";
test("normalize featured artist variations and ignore unrelated songs", () => {
  const terms = lookupTerms({ title: "Waves (Official Video) ft. Lee", artist: "North feat. Lee" });
  assert.deepEqual(terms, { track_name: "Waves", artist_name: "North" });
  assert.equal(
    lookupTerms({ title: "Dancing With A Stranger", artist: "North" }).track_name,
    "Dancing With A Stranger",
  );
  const plain = { trackName: "Waves", artistName: "North", duration: 201, plainLyrics: "line" };
  const synced = { ...plain, syncedLyrics: "[00:01]line", duration: 203 };
  assert.equal(chooseLyrics([plain, synced], terms, 200), synced);
  assert.equal(chooseLyrics([{ ...plain, trackName: "Tides" }], terms, 200), undefined);
  assert.equal(chooseLyrics([plain], terms, 200), plain);
});
test("sort repeated LRC timestamps and ignore tags and blank lines", () => {
  assert.deepEqual(parseLyrics("[ar:Demo]\n[01:02.3][00:02.50]Again\n[00:06]\n[00:03]Next"), [
    { time: 2.5, text: "Again" },
    { time: 3, text: "Next" },
    { time: 62.3, text: "Again" },
  ]);
});

test("use inline artist credits instead of the label for official audio uploads", () => {
  const terms = lookupTerms({
    title: "Love Salary (Official Audio) Cheema Y | Gur Sidhu",
    artist: "Brown Town Music",
  });
  assert.deepEqual(terms, { track_name: "Love Salary", artist_name: "Cheema Y" });
  assert.equal(
    lookupTerms({ title: "Waves (Official Audio) ft. Lee | HD", artist: "North" }).artist_name,
    "North",
  );
});

import { track } from "../src/catalog.js";
import { fetchLyrics } from "../src/lyrics.js";
test("lyrical uploads and saved entries recover song and performer", () => {
  const title = "Lyrical ((Jhankar)) | Atif Aslam | Shreya Ghoshal | Vivek Oberoi | Prince";
  const terms = { track_name: "Tere Liye", artist_name: "Atif Aslam" };
  const song = track("rs5gAjNytAo", "Tere Liye - " + title, "Tips");
  assert.equal(song.title, "Tere Liye");
  assert.deepEqual(lookupTerms(song), terms);
  assert.deepEqual(lookupTerms({ title, artist: "Tere Liye" }), terms);
});
test("retry fielded results with free text but keep artist validation", async (t) => {
  const hit = { trackName: "Waves", artistName: "North", plainLyrics: "Example", duration: 100 };
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(
      new URL(url).searchParams.has("q")
        ? [
            { ...hit, artistName: "Other", syncedLyrics: "[00:00]Incorrect" },
            { ...hit, syncedLyrics: "[00:01]Example" },
          ]
        : [hit],
    ),
  );
  const match = await fetchLyrics(
    { track_name: "Waves", artist_name: "North" },
    100,
    new AbortController().signal,
  );
  assert.equal(match.lines[0].time, 1);
});

test("label uploads use the first pipe credit for both display and lyrics", () => {
  const title = "Raataan Kaaliyan (Official Video) | Parmish Verma | Laddi Chahal";
  const song = track("abcdefghijk", title, "SDA Studios");
  assert.equal(song.title, "Raataan Kaaliyan");
  assert.equal(song.artist, "Parmish Verma");
  assert.deepEqual(lookupTerms({ title, artist: "SDA Studios" }), {
    track_name: song.title,
    artist_name: song.artist,
  });
});

import { captionLines, descriptionLyrics } from "../src/youtubeLyrics.js";

test("Dusky uses the channel credit, excluding the hook and visualizer label", () => {
  const song = track(
    "acnHDzmxwyc",
    "DUSKY- SAJJN ( TERE SUIT VAKHI TO TANG NI ) OFFICIAL VISUALS) | NEW PUNJABI MUSIC 2026",
    "SAJJN",
  );
  assert.deepEqual(lookupTerms(song), { track_name: "DUSKY", artist_name: "SAJJN" });
  assert.equal(
    lookupTerms({ title: "Half-Life (Live)", artist: "Band" }).track_name,
    "Half-Life (Live)",
  );
});

test("description lyrics preserve stanzas and exclude credits and promotions", () => {
  const credits = "Singer / Lyrics / Composer - Artist\nMusic - Artist\nVisuals - Studio";
  assert.equal(descriptionLyrics(credits), null);
  assert.equal(descriptionLyrics("Lyrics:\nArtist\nhttps://example.com"), null);
  assert.equal(
    descriptionLyrics(
      credits +
        "\n\nLYRICS:\r\n\nFirst line  \nSecond line\n\n\nThird line\n\nMarketed & Distributed by Label\nhttps://example.com",
    ),
    "First line\nSecond line\n\nThird line",
  );
});

test("caption timing uses seconds and ignores formatting and music-only cues", () => {
  assert.deepEqual(
    captionLines({
      events: [
        { tStartMs: 0 },
        { tStartMs: 200, segs: [{ utf8: "[Music]" }] },
        { tStartMs: 500, segs: [{ utf8: "\n" }] },
        { tStartMs: 1450, segs: [{ utf8: "Two" }, { utf8: " words" }] },
        { tStartMs: 1000, segs: [{ utf8: "First" }] },
      ],
    }),
    [
      { time: 1, text: "First" },
      { time: 1.45, text: "Two words" },
    ],
  );
});

import { estimateLines } from "../src/lyrics.js";

test("lyric videos use inline and pipe-separated performers for new and saved tracks", () => {
  for (const [title, artist, track_name, artist_name] of [
    [
      "Ranjha (Lyric Video) Noor Chahal | Ranjha Ranjha Kardi",
      "Universal Music India",
      "Ranjha",
      "Noor Chahal",
    ],
    [
      "Heartless (Lyrical Video) | Badshah ft. Aastha Gill | Gurickk",
      "Sony Music India",
      "Heartless",
      "Badshah",
    ],
  ]) {
    for (const entry of [{ title, artist }, track("abcdefghijk", title, artist)]) {
      assert.deepEqual(lookupTerms(entry), { track_name, artist_name });
    }
  }
});

test("estimated timing skips breaks and waits for a finite duration", () => {
  for (const duration of [0, Infinity, NaN]) assert.deepEqual(estimateLines("A\nB", duration), []);
  assert.deepEqual(estimateLines("A\n\nB\nA", 90), [
    { text: "A", time: 0 },
    { text: "B", time: 30 },
    { text: "A", time: 60 },
  ]);
});

test("title-only searches omit artist and retry with just the title", async (t) => {
  const title = "kabhi jo badal barse";
  const queries = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    const params = new URL(url).searchParams;
    queries.push(Object.fromEntries(params));
    return Response.json(
      params.has("q")
        ? [
            { trackName: "Other song", artistName: "North", syncedLyrics: "[00:00]Wrong" },
            {
              trackName: "Kabhi Jo Badal Barse",
              artistName: "South",
              syncedLyrics: "[00:01]Example",
            },
          ]
        : [],
    );
  });
  const result = await fetchLyrics(
    { track_name: title, artist_name: "" },
    200,
    new AbortController().signal,
  );
  assert.deepEqual(queries, [{ track_name: title }, { q: title }]);
  assert.equal(result.lines[0].text, "Example");
});

test("full song uploads search by title without treating the uploader or film as a singer", () => {
  const terms = lookupTerms({
    title: "Sun Raha hai Na Tu (Full Song) | Aashiqui 2 | Arijit Singh | Aditya Roy Kapur",
    artist: "VIRAT",
  });
  assert.deepEqual(terms, { track_name: "Sunn Raha Hai", artist_name: "" });
  const hit = {
    trackName: 'Sun Raha Hai Na Tu (From "Aashiqui 2")',
    artistName: "Example",
    plainLyrics: "Example",
    duration: 230,
  };
  assert.equal(chooseLyrics([hit], terms, 230), hit);
});

test("title-only hook searches select the closest synced recording and respect explicit artist", async (t) => {
  const hits = [315, 390].map((duration, i) => ({
    duration,
    trackName: "Sunn Raha Hai",
    artistName: i ? "Ankit Tiwari" : "Shreya Ghoshal",
    syncedLyrics: "[00:01]Fixture " + i,
  }));
  const queries = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    queries.push(Object.fromEntries(new URL(url).searchParams));
    return Response.json(hits);
  });
  for (const [title, duration, artist, expected] of [
    ["Sun Raha hai Na Tu", 392, "", 1],
    ["Sunn Raha Hai Na Tu", 315, "", 0],
    ["Sun Raha Hai", 315, "Ankit Tiwari", 1],
  ]) {
    const result = await fetchLyrics(
      { track_name: title, artist_name: artist },
      duration,
      new AbortController().signal,
    );
    assert.equal(result.lines[0].text, "Fixture " + expected);
    assert.deepEqual(queries.pop(), {
      track_name: "Sunn Raha Hai",
      ...(artist ? { artist_name: artist } : {}),
    });
  }
});

test("automatic search can drop an uploader, but manual artist filters stay in force", async (t) => {
  const terms = lookupTerms({
    title: "City Lights – Official Music Video HD",
    artist: "Channel 123",
  });
  assert.deepEqual(terms, { track_name: "City Lights", artist_name: "Channel 123" });
  const hit = {
    trackName: "City Lights",
    artistName: "North",
    duration: 210,
    plainLyrics: "Example",
  };
  t.mock.method(globalThis, "fetch", async (url) => {
    const params = new URL(url).searchParams;
    return Response.json(
      params.get("track_name") === "City Lights" && !params.has("artist_name") ? [hit] : [],
    );
  });
  const signal = new AbortController().signal;
  assert.equal(await fetchLyrics(terms, 209, signal), null);
  assert.equal(
    (await fetchLyrics(terms, 209, signal, undefined, { automatic: true })).plain,
    "Example",
  );
  assert.equal(await fetchLyrics(terms, 360, signal, undefined, { automatic: true }), null);
});

test("partial searches require the full title to be close and the recording to fit", async (t) => {
  const terms = { track_name: "Chandni Raatein", artist_name: "Uploader" };
  const hit = {
    trackName: "Chaandni Raatein",
    artistName: "North",
    duration: 210,
    syncedLyrics: "[00:01]Right",
  };
  const choices = [
    { ...hit, trackName: "Chandni Raatein Remix", syncedLyrics: "[00:02]Wrong version" },
    { ...hit, trackName: "Chandni", syncedLyrics: "[00:03]Substring" },
    { ...hit, duration: 350, syncedLyrics: "[00:04]Wrong length" },
    hit,
  ];
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(new URL(url).searchParams.get("q") === "Raatein" ? choices : []),
  );
  const signal = new AbortController().signal;
  const auto = { automatic: true };
  assert.equal((await fetchLyrics(terms, 214, signal, undefined, auto)).lines[0].text, "Right");
  assert.equal(await fetchLyrics(terms, 0, signal, undefined, auto), null);
  assert.equal(await fetchLyrics(terms, 214, signal), null);
  assert.equal(await fetchLyrics({ ...terms, artist_name: "North" }, 0, signal), null);
  choices.splice(2, 1);
  assert.equal(
    (await fetchLyrics({ ...terms, artist_name: "North" }, 0, signal)).lines[0].text,
    "Right",
  );
});

test("an aborted lookup never starts additional requests", async (t) => {
  const controller = new AbortController();
  const requests = t.mock.method(globalThis, "fetch", async () => {
    controller.abort();
    return Response.json([]);
  });
  await assert.rejects(
    fetchLyrics(
      { track_name: "Evening Lights", artist_name: "Channel" },
      200,
      controller.signal,
      undefined,
      { automatic: true },
    ),
    { name: "AbortError" },
  );
  assert.equal(requests.mock.callCount(), 1);
});

test("a matching runtime beats a much longer synced namesake across search indexes", async (t) => {
  const terms = { track_name: "Nightfall", artist_name: "" };
  const close = {
    trackName: "Nightfall",
    artistName: "North",
    duration: 212,
    plainLyrics: "Right",
  };
  const far = {
    trackName: "Nightfall",
    artistName: "South",
    duration: 380,
    syncedLyrics: "[00:01]Wrong",
  };
  assert.equal(chooseLyrics([far, close], terms, 210), close);
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(new URL(url).searchParams.has("q") ? [far] : [close]),
  );
  const result = await fetchLyrics(terms, 210, new AbortController().signal);
  assert.equal(result.plain, "Right");
});

import { fitPlayback } from "../src/lyrics.js";
test("speed edits keep the credited singer even when another version matches playback length", async (t) => {
  const terms = lookupTerms({
    title: "Nit Khair Manga | [Slowed+Reverb] | Rahat Fateh Ali Khan",
    artist: "Pleasure",
  });
  assert.deepEqual(terms, {
    track_name: "Nit Khair Manga",
    artist_name: "Rahat Fateh Ali Khan",
    speed: "slowed",
  });
  const other = {
    trackName: "Nit Khair Manga",
    artistName: "Hans Raj Hans",
    duration: 274,
    syncedLyrics: "[00:02]Wrong",
  };
  const correct = {
    ...other,
    artistName: terms.artist_name,
    duration: 230,
    syncedLyrics: "[00:10]Example",
  };
  let hits = [other, correct];
  const queries = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    queries.push(new URL(url).searchParams);
    return Response.json(hits);
  });
  const fetchEdit = () =>
    fetchLyrics(terms, 274, new AbortController().signal, undefined, { automatic: true });
  const result = await fetchEdit();
  assert.equal(result.lines[0].text, "Example");
  assert.equal(queries[0].get("artist_name"), terms.artist_name);
  assert.equal(queries[0].has("speed"), false);
  hits = [other];
  assert.equal(await fetchEdit(), null);
});

test("scale timestamps only for compatible speed edits with known durations", () => {
  const lines = [{ time: 50, text: "Fixture" }];
  assert.equal(fitPlayback(lines, 200, 240, "slowed")[0].time, 60);
  assert.equal(fitPlayback(lines, 200, 160, "sped")[0].time, 40);
  assert.equal(fitPlayback(lines, 200, 240), lines);
  assert.equal(fitPlayback(lines, undefined, 240, "slowed"), lines);
  assert.equal(fitPlayback(lines, 200, 160, "slowed"), lines);
  assert.deepEqual(lookupTerms({ title: "Night Fall (Sped Up) | North", artist: "Uploader" }), {
    track_name: "Night Fall",
    artist_name: "North",
    speed: "sped",
  });
});

test("reversed Song - Artist | Producer titles flip when matching channel", () => {
  for (const channel of ["SUKHA", "Sukha - Topic", "PRODGK"]) {
    const song = track("abcdefghijk", "ATTRACTION - SUKHA | PRODGK (Official Video)", channel);
    assert.equal(song.title, "ATTRACTION", channel);
    assert.equal(song.artist, "SUKHA", channel);
    assert.deepEqual(lookupTerms(song), { track_name: "ATTRACTION", artist_name: "SUKHA" });
  }
  const normal = track("abcdefghijk", "Band - Song | Extra", "Label");
  assert.equal(normal.artist, "Band");
  assert.equal(normal.title, "Song | Extra");
  const sameLeft = track("abcdefghijk", "Band - Song", "Band");
  assert.equal(sameLeft.artist, "Band");
  assert.equal(sameLeft.title, "Song");
});

test("multilingual Punjabi vowel signs stay distinct during matching", () => {
  const hits = [
    { trackName: "ਮਾਰ", artistName: "Artist", duration: 200, syncedLyrics: "[00:01]Wrong" },
    { trackName: "ਮੇਰ", artistName: "Artist", duration: 200, syncedLyrics: "[00:01]Right" },
  ];
  assert.equal(chooseLyrics(hits, { track_name: "ਮੇਰ", artist_name: "Artist" }, 200), hits[1]);
});

test("prefixed Lyrical: and parenthesized (Lyrical) titles keep the song title instead of channel", () => {
  const a = track(
    "abcdefghijk",
    "Lyrical: Humme Tumse Hua Hai Pyar | Alka Yagnik | Akshay Kumar",
    "T-Series Bollywood Classics",
  );
  assert.equal(a.title, "Humme Tumse Hua Hai Pyar");
  assert.equal(a.artist, "Alka Yagnik");

  const b = track(
    "abcdefghijk",
    "Official Lyrical: Humme Tumse Hua Hai Pyar | Alka Yagnik",
    "T-Series Bollywood Classics",
  );
  assert.equal(b.title, "Humme Tumse Hua Hai Pyar");
  assert.equal(b.artist, "Alka Yagnik");

  const c = track(
    "abcdefghijk",
    "Humme Tumse Hua Hai Pyar (Lyrical) | Alka Yagnik",
    "T-Series Bollywood Classics",
  );
  assert.equal(c.title, "Humme Tumse Hua Hai Pyar");
  assert.equal(c.artist, "Alka Yagnik");

  const d = track(
    "abcdefghijk",
    "Full Video: Humme Tumse Hua Hai Pyar | Alka Yagnik",
    "T-Series Bollywood Classics",
  );
  assert.equal(d.title, "Humme Tumse Hua Hai Pyar");
  assert.equal(d.artist, "Alka Yagnik");
});

test("manual multi-word searches tolerate minor transliteration and trailing typos", async (t) => {
  const hits = [
    {
      trackName: "Humein Tumse Hua Hai Pyar Remix",
      artistName: "DJ",
      duration: 361,
      syncedLyrics: "[00:01]Wrong remix",
    },
    {
      trackName: "Humein Tumse Hua Hai Pyar",
      artistName: "Alka Yagnik",
      duration: 190,
      syncedLyrics: "[00:01]Wrong duration",
    },
    {
      trackName: "Humein Tumse Hua Hai Pyar",
      artistName: "Alka Yagnik",
      duration: 361,
      syncedLyrics: "[00:01]Matched line",
    },
  ];
  t.mock.method(globalThis, "fetch", async () => Response.json(hits));
  for (const query of ["humme tumse hua hai pyaa", "humme tumse hua hai pyar"]) {
    const res = await fetchLyrics(
      { track_name: query, artist_name: "" },
      361,
      new AbortController().signal,
      undefined,
      { automatic: false },
    );
    assert.equal(res?.lines?.[0]?.text, "Matched line", query);
  }
});
