import test from "node:test";
import assert from "node:assert/strict";
import { clock } from "../src/player.js";

test("formats playback time across minute boundaries", () => {
  for (const [seconds, expected] of [
    [0, "0:00"],
    [9.9, "0:09"],
    [59.99, "0:59"],
    [60, "1:00"],
    [3600, "60:00"],
  ]) {
    assert.equal(clock(seconds), expected);
  }
});

test("falls back safely for invalid playback times", () => {
  for (const seconds of [-1, NaN, Infinity, -Infinity, undefined]) {
    assert.equal(clock(seconds), "0:00");
  }
});
