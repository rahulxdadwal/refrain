import test from "node:test";
import assert from "node:assert/strict";
import { onTrackEnd, skipAd, adHandler } from "../safari/playback.js";

test("skip ignores hidden controls and clicks only once", () => {
  let clicks = 0;
  const button = { offsetWidth: 30, matches: () => false, click: () => clicks++ };
  const doc = { querySelectorAll: () => [{ offsetWidth: 0 }, button] };
  skipAd(doc, skipAd(doc));
  assert.equal(clicks, 1);
});

for (const scenario of ["ad", "native", "missing", "inactive", "closed", "repeat"]) {
  test("track end " + scenario, (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let clicks = 0, advances = 0, plays = 0;
    const media = new EventTarget();
    media.ended = true;
    media.play = async () => { plays++; };
    media.querySelector = () => scenario === "missing" ? null : {
      click() {
        clicks++;
        if (scenario === "native") media.ended = false;
      },
    };
    const stop = onTrackEnd({
      doc: media, id: "track", currentId: () => "track", video: () => media,
      inAd: () => scenario === "ad", repeat: scenario === "repeat",
      advance: () => advances++,
    });
    media.dispatchEvent(new Event("ended"));
    if (scenario === "closed") stop();
    t.mock.timers.tick(1500);
    t.mock.timers.tick(2500);
    assert.equal(clicks, Number(["native", "inactive"].includes(scenario)));
    assert.equal(advances, Number(["missing", "inactive"].includes(scenario)));
    assert.equal(plays, Number(scenario === "repeat"));
    stop();
  });
}

for (const scenario of ["short", "unseekable", "already muted", "song", "transition", "long"]) {
  test("ad fallback " + scenario, () => {
    const v = {
      currentTime: 1, currentSrc: "clip", duration: scenario === "long" ? 190 : 20,
      muted: scenario === "already muted",
      seekable: { length: scenario === "unseekable" ? 0 : 1, start: () => 0, end: () => 20 },
    };
    let ad = scenario !== "song";
    const handler = adHandler({ querySelectorAll: () => [] }, () => v, () => ad);
    handler.update();
    v.currentTime = 2;
    if (scenario === "transition") v.currentSrc = "new";
    handler.update();
    assert.equal(v.currentTime, ["short", "already muted"].includes(scenario) ? 19.9 : 2);
    assert.equal(v.muted, ["short", "already muted", "unseekable"].includes(scenario));
    ad = false;
    handler.update();
    assert.equal(v.muted, scenario === "already muted");
  });
}

test("skip ignores buttons hidden via style, height, or aria-hidden", () => {
  let clicks = 0;
  const hiddenStyle = {
    offsetWidth: 40,
    offsetHeight: 20,
    hidden: false,
    closest: () => null,
    matches: () => false,
    ownerDocument: {
      defaultView: {
        getComputedStyle: () => ({ display: "block", visibility: "hidden", pointerEvents: "auto", opacity: "1" }),
      },
    },
    click: () => clicks++,
  };
  const zeroOpacity = {
    ...hiddenStyle,
    ownerDocument: {
      defaultView: {
        getComputedStyle: () => ({ display: "block", visibility: "visible", pointerEvents: "auto", opacity: "0" }),
      },
    },
  };
  const ariaHidden = { ...hiddenStyle, closest: () => ({}), ownerDocument: undefined };
  const zeroHeight = { ...hiddenStyle, offsetHeight: 0, ownerDocument: undefined };
  const visible = {
    offsetWidth: 40,
    offsetHeight: 24,
    hidden: false,
    closest: () => null,
    matches: () => false,
    ownerDocument: {
      defaultView: {
        getComputedStyle: () => ({ display: "flex", visibility: "visible", pointerEvents: "auto", opacity: "1" }),
      },
    },
    click: () => clicks++,
  };
  const doc = { querySelectorAll: () => [hiddenStyle, zeroOpacity, ariaHidden, zeroHeight, visible] };
  skipAd(doc);
  assert.equal(clicks, 1);
});

test("consecutive ads reusing the same skip button element still click Skip", () => {
  let clicks = 0;
  const btn = { offsetWidth: 30, offsetHeight: 20, matches: () => false, click: () => clicks++ };
  const v = { currentSrc: "ad-1", duration: 15, currentTime: 5, paused: false, ended: false, seekable: { length: 0 } };
  const handler = adHandler({ querySelectorAll: () => [btn] }, () => v, () => true);
  // First ad clicked immediately on tick 1 (no seek sample taken)
  handler.update();
  assert.equal(clicks, 1);
  // Same ad still showing same button: do not double-click
  v.currentTime = 6;
  handler.update();
  assert.equal(clicks, 1);
  // Second consecutive ad starts immediately on same video element with new src and same button
  v.currentSrc = "ad-2";
  v.currentTime = 0;
  handler.update();
  assert.equal(clicks, 2);
});

test("ad handler survives null/throwing seekable and clears mute state even if unmute throws", () => {
  let throwUnmute = false;
  const v = {
    currentSrc: "ad-clip",
    duration: 20,
    currentTime: 1,
    _muted: false,
    get muted() {
      return this._muted;
    },
    set muted(val) {
      if (!val && throwUnmute) throw Error("detached");
      this._muted = val;
    },
    seekable: null,
  };
  let ad = true;
  const handler = adHandler({ querySelectorAll: () => [] }, () => v, () => ad);
  handler.update();
  v.currentTime = 2;
  handler.update();
  assert.equal(v.muted, true);
  assert.equal(v.currentTime, 2);
  throwUnmute = true;
  ad = false;
  assert.doesNotThrow(() => handler.update());
  // After resetting, a new ad should not reuse stale state
  throwUnmute = false;
  v._muted = false;
  ad = true;
  v.currentSrc = "ad-clip-2";
  v.currentTime = 1;
  handler.update();
  handler.reset();
  assert.equal(v.muted, false);
});

test("stale ad-showing class across track switch resets ad handler without seeking real song", () => {
  let trackId = "songAAAAAAA";
  const v = {
    currentSrc: "clip-1",
    duration: 25,
    currentTime: 1,
    muted: false,
    seekable: { length: 1, start: () => 0, end: () => 25 },
  };
  const handler = adHandler({ querySelectorAll: () => [] }, () => v, () => true, () => trackId);
  handler.update();
  // Track changes while ad-showing class is momentarily stale
  trackId = "songBBBBBBB";
  v.currentTime = 2;
  handler.update();
  assert.equal(v.currentTime, 2);
  assert.equal(v.muted, false);
});

test("three consecutive end transitions advance once each and manual cancel prevents fallback", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const queue = ["t1", "t2", "t3", "t4"];
  let index = 0;
  let advances = 0;
  let nativeClicks = 0;
  const doc = new EventTarget();
  const v = { currentSrc: "src-0", ended: false, currentTime: 10, duration: 10 };
  const makeStop = () =>
    onTrackEnd({
      doc,
      id: queue[index],
      currentId: () => queue[index],
      video: () => v,
      inAd: () => false,
      repeat: false,
      advance: () => {
        advances++;
        index++;
        v.currentSrc = "src-" + index;
        v.ended = false;
      },
      tell: () => {},
    });

  // Transition 1: native YouTube advance works
  doc.querySelector = () => ({
    click: () => {
      nativeClicks++;
      index++;
      v.currentSrc = "src-" + index;
      v.ended = false;
    },
  });
  let stop = makeStop();
  v.ended = true;
  const e1 = new Event("ended");
  Object.defineProperty(e1, "target", { value: v });
  doc.dispatchEvent(e1);
  // Re-dispatching won't double-advance
  t.mock.timers.tick(1500);
  t.mock.timers.tick(2500);
  assert.equal(index, 1);
  assert.equal(nativeClicks, 1);
  assert.equal(advances, 0);
  stop();

  // Transition 2: native button missing -> fallback advances once
  doc.querySelector = () => null;
  stop = makeStop();
  v.ended = true;
  const e2 = new Event("ended");
  Object.defineProperty(e2, "target", { value: v });
  doc.dispatchEvent(e2);
  t.mock.timers.tick(1500);
  t.mock.timers.tick(2500);
  assert.equal(index, 2);
  assert.equal(advances, 1);
  stop();

  // Transition 3: native button fails to advance -> fallback advances once
  doc.querySelector = () => ({ click: () => { nativeClicks++; } });
  stop = makeStop();
  v.ended = true;
  const e3 = new Event("ended");
  Object.defineProperty(e3, "target", { value: v });
  doc.dispatchEvent(e3);
  t.mock.timers.tick(1500);
  t.mock.timers.tick(2500);
  assert.equal(index, 3);
  assert.equal(advances, 2);
  stop();

  // Manual next near the end cancels pending fallback
  stop = makeStop();
  v.ended = true;
  const e4 = new Event("ended");
  Object.defineProperty(e4, "target", { value: v });
  doc.dispatchEvent(e4);
  stop.cancel();
  t.mock.timers.tick(5000);
  assert.equal(index, 3);
  assert.equal(advances, 2);
  stop();
});

test("playing or seeking cancels a pending track end fallback", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let advances = 0;
  const doc = new EventTarget();
  doc.querySelector = () => null;
  const v = { currentSrc: "src-1", ended: true };
  const stop = onTrackEnd({
    doc,
    id: "t1",
    currentId: () => "t1",
    video: () => v,
    inAd: () => false,
    repeat: false,
    advance: () => advances++,
    tell: () => {},
  });
  const endEv = new Event("ended");
  Object.defineProperty(endEv, "target", { value: v });
  doc.dispatchEvent(endEv);
  const seekEv = new Event("seeking");
  Object.defineProperty(seekEv, "target", { value: v });
  doc.dispatchEvent(seekEv);
  t.mock.timers.tick(5000);
  assert.equal(advances, 0);
  stop();
});

test("inAd ignores stale ad-showing when player getAdState reports no active ad", async () => {
  const { inAd } = await import("../src/player.js");
  const prevDoc = globalThis.document;
  try {
    let classes = new Set(["ad-showing"]);
    let hasSkip = false;
    let adState = 0;
    const listeners = new Map();
    globalThis.document = {
      querySelector: (sel) =>
        sel === "#movie_player"
          ? {
              classList: { contains: (c) => classes.has(c) },
              querySelector: () => (hasSkip ? { offsetWidth: 40 } : null),
            }
          : null,
      addEventListener: (name, fn) => listeners.set(name, fn),
      removeEventListener: (name) => listeners.delete(name),
      dispatchEvent: (ev) => {
        if (ev.type === "refrain:read-ad" && adState !== undefined) {
          listeners.get("refrain:ad")?.({ detail: JSON.stringify({ adState }) });
        }
      },
    };
    // Stale ad-showing with getAdState() === 0, no ad-interrupting, no skip button
    assert.equal(inAd(), false);
    // Real ad according to getAdState() === 1
    adState = 1;
    assert.equal(inAd(), true);
    // adState === -1 but ad-interrupting still present -> active ad
    adState = -1;
    classes.add("ad-interrupting");
    assert.equal(inAd(), true);
    // adState === 0, no ad-interrupting, but skip button visible -> active ad
    classes.delete("ad-interrupting");
    hasSkip = true;
    assert.equal(inAd(), true);
    // No getAdState reported (legacy mock) -> falls back to ad-showing
    hasSkip = false;
    adState = undefined;
    assert.equal(inAd(), true);
  } finally {
    globalThis.document = prevDoc;
  }
});
