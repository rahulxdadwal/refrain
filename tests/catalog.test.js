import test from "node:test";
import assert from "node:assert/strict";
import { fromLink, track, mergeTracks, results } from "../src/catalog.js";
import { clock, nextState } from "../src/player.js";

const a = track("abcdefghijk", "Band — Song (Official Music Video)", "Channel");
const b = track("12345678901", "Blue", "Artist - Topic");
test("recognizes YouTube links without accepting arbitrary hosts or malformed IDs", () => {
  for (const url of [
    "https://youtu.be/abcdefghijk?t=22",
    "https://m.youtube.com/watch?feature=share&v=abcdefghijk&t=42s",
    "https://www.youtube.com/watch?v=abcdefghijk&list=abc",
  ])
    assert.equal(fromLink(url), a.id);
  for (const url of [
    "not a link",
    "https://example.com/watch?v=abcdefghijk",
    "https://youtu.be/bad",
    "https://www.youtube.com.example.com/watch?v=abcdefghijk",
    "https://www.youtube.com/watch?list=abcdefghijk",
  ])
    assert.equal(fromLink(url), null);
});
test("uses song metadata while preserving qualifiers", () => {
  assert.equal(a.artist, "Band");
  assert.equal(a.title, "Song");
  assert.equal(b.artist, "Artist");
  assert.equal(track(a.id, "Song (Live)").title, "Song (Live)");
  assert.deepEqual(mergeTracks([a, null], [b, a]), [a, b]);
});
test("parses both video search layouts, skips unrelated cards and detects consent pages", () => {
  const page = (items) =>
    "<script>var ytInitialData = " +
    JSON.stringify({
      contents: {
        twoColumnSearchResultsRenderer: {
          primaryContents: {
            sectionListRenderer: { contents: [{ itemSectionRenderer: { contents: items } }] },
          },
        },
      },
    }) +
    ";</script>";
  const rows = [
    { adSlotRenderer: {} },
    { videoRenderer: { videoId: a.id, title: { runs: [{ text: "Band - Song" }] } } },
    {
      lockupViewModel: {
        contentId: b.id,
        contentType: "LOCKUP_CONTENT_TYPE_VIDEO",
        metadata: { lockupMetadataViewModel: { title: { content: "Blue" } } },
      },
    },
  ];
  assert.deepEqual(
    results(page(rows)).map((t) => t.id),
    [a.id, b.id],
  );
  assert.deepEqual(results(page([])), []);
  assert.throws(() => results("consent required"));
});
test("queue transition drops selected track and retains previous track", () => {
  const current = { past: [], song: a };
  const next = nextState(current, b, [b, a]);
  assert.deepEqual(next.past, [a]);
  assert.deepEqual(next.queue, [a]);
  assert.equal(clock(123.4), "2:03");
  assert.equal(clock(Infinity), "0:00");
});
