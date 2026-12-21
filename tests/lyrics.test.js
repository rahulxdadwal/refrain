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
