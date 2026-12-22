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
