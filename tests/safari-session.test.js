import test from "node:test";
import assert from "node:assert/strict";
import { attachSession, createSessionLogger } from "../safari/session.js";

test("remote actions follow the current video and restore prior handlers on close", async () => {
  const actions = {};
  const audioSession = { type: "auto" };
  const ytPlay = () => "yt-play";
  const ytPause = () => "yt-pause";
  actions.play = ytPlay;
  actions.pause = ytPause;
  const mediaSession = {
    setActionHandler(key, fn) {
      actions[key] = fn;
    },
  };
  let v = null,
    message;
  const close = attachSession(
    { audioSession, mediaSession },
    () => v,
    (m) => (message = m),
    { priorHandlers: { play: ytPlay, pause: ytPause } },
  );
  assert.equal(audioSession.type, "playback");
  actions.play();
  v = {
    paused: true,
    async play() {
      this.paused = false;
    },
    pause() {
      this.paused = true;
    },
  };
  assert.equal(v.paused, true);
  actions.play();
  assert.equal(v.paused, false);
  actions.pause();
  assert.equal(v.paused, true);
  v = {
    paused: true,
    play: async () => {
      throw Error();
    },
  };
  actions.play();
  await Promise.resolve();
  assert.match(message, /Safari/);
  close();
  assert.equal(audioSession.type, "auto");
  assert.equal(actions.play, ytPlay);
  assert.equal(actions.pause, ytPause);
});

test("remote actions do not clobber unknown site handlers with null on close", () => {
  const calls = [];
  const audioSession = { type: "auto" };
  const mediaSession = {
    setActionHandler(key, fn) {
      calls.push([key, fn]);
    },
  };
  const close = attachSession({ audioSession, mediaSession }, () => null, () => {});
  assert.equal(audioSession.type, "playback");
  calls.length = 0;
  close();
  assert.equal(audioSession.type, "auto");
  assert.deepEqual(calls, []);
});

test("unavailable APIs and existing audio routing are respected", () => {
  attachSession({})();
  const audioSession = { type: "play-and-record" };
  attachSession({ audioSession })();
  assert.equal(audioSession.type, "play-and-record");
});

test("session logger classifies interruption, hidden, decoder error, and site pause without forcing play", () => {
  const doc = new EventTarget();
  doc.hidden = false;
  doc.visibilityState = "visible";
  const win = new EventTarget();
  const audioSession = new EventTarget();
  audioSession.type = "playback";
  audioSession.state = "active";
  let playCalls = 0;
  const v = new EventTarget();
  v.paused = false;
  v.ended = false;
  v.currentTime = 12;
  v.readyState = 4;
  v.networkState = 1;
  v.error = null;
  v.play = () => {
    playCalls++;
    return Promise.resolve();
  };
  const entries = [];
  const stop = createSessionLogger(doc, win, { audioSession }, () => v, {
    enabled: true,
    onEvent: (e) => entries.push(e),
  });

  // OS interruption pause
  audioSession.state = "interrupted";
  v.paused = true;
  v.dispatchEvent(new Event("pause"));
  assert.equal(entries.at(-1).reason, "os-interruption");

  // Page hidden pause
  audioSession.state = "active";
  doc.hidden = true;
  doc.visibilityState = "hidden";
  v.dispatchEvent(new Event("pause"));
  assert.equal(entries.at(-1).reason, "page-hidden");

  // Decoder failure
  doc.hidden = false;
  doc.visibilityState = "visible";
  v.error = { code: 3, message: "decode error" };
  v.dispatchEvent(new Event("error"));
  assert.equal(entries.at(-1).reason, "decoder-error");

  // Visible non-error pause
  v.error = null;
  v.dispatchEvent(new Event("pause"));
  assert.equal(entries.at(-1).reason, "site-or-user-pause");

  assert.equal(playCalls, 0);
  stop();
});
