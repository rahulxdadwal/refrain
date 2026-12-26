import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright";

test("music mode, keyboard, persistence, queue, search failure and exit", async () => {
  const ext = path.resolve("dist");
  const browser = await chromium.launchPersistentContext("", {
    channel: "chromium",
    executablePath: process.env.CHROME_PATH,
    headless: true,
    args: ["--disable-extensions-except=" + ext, "--load-extension=" + ext],
  });
  try {
    const page = browser.pages()[0];
    page.setDefaultTimeout(4500);
    const errors = [];
    let failedOnce = false,
      failCaptions = true;
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (r) => {
      const u = new URL(r.request().url());
      const padded = u.pathname.includes("/TUVcZfQe-Kw/");
      if (u.hostname === "i.ytimg.com" && padded && u.pathname.endsWith("/maxresdefault.jpg")) {
        return r.fulfill({
          contentType: "image/svg+xml",
          headers: { "access-control-allow-origin": "*" },
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90"><rect width="120" height="90" fill="gray"/></svg>',
        });
      }
      if (
        u.hostname === "i.ytimg.com" &&
        u.pathname.endsWith(padded ? "/hqdefault.jpg" : "/maxresdefault.jpg")
      ) {
        // Square art with colored side bars vs a wide image with content at the edge.

        return r.fulfill({
          contentType: "image/svg+xml",
          headers: { "access-control-allow-origin": "*" },
          body: `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540">
            <rect width="960" height="540" fill="#203c4b"/>
            <rect x="210" width="540" height="540" fill="#121820"/>
            ${padded ? "" : '<rect x="10" y="90" width="160" height="70" fill="white"/>'}
          </svg>`,
        });
      }
      if (u.hostname === "lrclib.net") {
        const trackName = u.searchParams.get("track_name");
        if (trackName === "As It Was" && !failedOnce) {
          failedOnce = true;
          return r.abort();
        }
        return r.fulfill({
          headers: { "access-control-allow-origin": "*" },
          json:
            trackName === "Starboy"
              ? [
                  {
                    trackName,
                    artistName: "The Weeknd",
                    syncedLyrics: "[00:01]Opening line\n[00:13]Next line",
                    duration: 230,
                  },
                ]
              : trackName === "As It Was"
                ? [
                    {
                      trackName,
                      artistName: "Harry Styles",
                      plainLyrics: "Plain example",
                      duration: 180,
                    },
                  ]
                : [],
        });
      }
      if (u.hostname !== "www.youtube.com") return r.abort();
      if (u.pathname === "/api/timedtext") {
        if (failCaptions) return r.fulfill({ status: 503, body: "" });
        assert.equal(u.searchParams.get("fmt"), "json3");
        assert.equal(u.searchParams.get("lang"), "pa");
        return r.fulfill({
          json: { events: [{ tStartMs: 1200, segs: [{ utf8: "Caption line" }] }] },
        });
      }
      if (u.pathname === "/results") return r.fulfill({ status: 503, body: "" });
      const player =
        u.pathname === "/watch"
          ? '<ytd-watch-flexy><div id="player-container"><div id="movie_player"><video class="html5-main-video"></video></div></div></ytd-watch-flexy>'
          : "";
      return r.fulfill({
        contentType: "text/html",
        body: '<ytd-app><ytd-masthead><div id="end"></div></ytd-masthead>' + player + "</ytd-app>",
      });
    });
    await page.goto("https://www.youtube.com/");
    const app = page.locator("#refrain");
    const button = (name) => app.getByRole("button", { name, exact: true });
    await page.getByText("Music mode", { exact: false }).click();
    const blocker = app.getByRole("switch", { name: "Ad blocker" });
    await blocker.waitFor();
    const worker = browser.serviceWorkers()[0] ?? (await browser.waitForEvent("serviceworker"));
    async function checkRules(count) {
      const rules = await worker.evaluate(async (expected) => {
        for (let i = 0; i < 50; i++) {
          const rules = await chrome.declarativeNetRequest.getSessionRules();
          if (rules.length === expected) return rules;
          await new Promise((resolve) => setTimeout(resolve, 40));
        }
        return chrome.declarativeNetRequest.getSessionRules();
      }, count);
      assert.equal(rules.length, count);
      return rules;
    }
    const [rule] = await checkRules(5);
    const matches = await worker.evaluate(async (tabId) => {
      const youtube = "https://www.youtube.com";
      const ad = "https://googleads.g.doubleclick.net/pagead/ads";
      async function blocked(url, initiator = youtube, tab = tabId) {
        const result = await chrome.declarativeNetRequest.testMatchOutcome({
          url,
          initiator,
          tabId: tab,
          type: "xmlhttprequest",
        });
        return result.matchedRules.length > 0;
      }
      return Promise.all([
        blocked(ad),
        blocked(youtube + "/api/stats/ads?x=1"),
        blocked(youtube + "/youtubei/v1/player"),
        blocked("https://rr1.googlevideo.com/videoplayback"),
        blocked(ad, "https://example.org"),
        blocked(ad, youtube, tabId + 1),
      ]);
    }, rule.condition.tabIds[0]);
    assert.deepEqual(matches, [true, true, false, false, false, false]);
    await blocker.click();
    await checkRules(0);
    await page.reload();
    await blocker.waitFor();
    assert.equal(await blocker.getAttribute("aria-checked"), "false");
    await blocker.click();
    await checkRules(5);
    await button("Favourites").click();
    await app.getByText("No favourites yet").waitFor();
    await page.keyboard.press("Control+k");
    assert.equal(
      await app.locator("input[type=search]").evaluate((el) => el.matches(":focus")),
      true,
    );
    await page.keyboard.type("unavailable");
    await page.keyboard.press("Enter");
    await button("Retry").waitFor();
    await button("Home").click();
    await button("Save featured track").click();
    await button("Add to favourites").click();
    await button("Save featured track").click();
    await app.locator("dialog").getByText("New playlist").click();
    await app.getByLabel("Playlist name").fill("Night drive");
    await app.locator("dialog button[type=submit]").click();
    assert.equal(await button("Night drive").locator("small").innerText(), "1 track");
    assert.equal(await button("Favourites").locator(".count").innerText(), "1");
    await button("Night drive").click();
    await button("Play Starboy").waitFor();
    await page.reload();
    await button("Play Starboy").waitFor();
    await button("Favourites").click();
    await button("Play Starboy").waitFor();
    await button("Home").click();
    await button("Play").click();
    await page.waitForURL("**/watch?v=34Na4j8AVgA");
    await app.locator("footer").waitFor();
    await page.locator("#movie_player").evaluate((player) => {
      player.classList.add("ad-showing");
      const skip = document.createElement("button");
      skip.className = "ytp-skip-ad-button";
      skip.disabled = true;
      skip.textContent = "Skip";
      skip.onclick = () => (player.dataset.skipped = "yes");
      player.append(skip);
    });
    await page.waitForTimeout(450);
    assert.equal(await page.locator("#movie_player").getAttribute("data-skipped"), null);
    await page.locator(".ytp-skip-ad-button").evaluate((el) => (el.disabled = false));
    await page.locator("#movie_player[data-skipped]").waitFor();
    await page.locator("#movie_player").evaluate((player) => {
      player.classList.remove("ad-showing");
      player.querySelector(".ytp-skip-ad-button").remove();
    });
    const toggle = app.locator(".trackToggle");
    const album = app.locator(".album");
    const panelTrack = app.locator(".nowTrack");
    await panelTrack.press("Enter");
    await button("Close Now Playing").click();
    await app.locator(".nowTrack:focus").waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await button("Menu").click();
    await button("Favourites").click();
    await button("Play Starboy").waitFor();
    await page.setViewportSize({ width: 1340, height: 840 });
    await button("Home").click();
    await toggle.locator("strong").click();
    await button("Close Now Playing").click();
    assert.equal(await app.locator("main").isVisible(), true);
    await button("Lyrics").click();
    await button("Enter full screen").click();
    await button("Exit full screen").waitFor();
    assert.equal(
      await page.evaluate(() => document.fullscreenElement === document.documentElement),
      true,
    );
    async function checkDock(opacity) {
      await page.waitForFunction((expected) => {
        const footer = document.querySelector("#refrain").shadowRoot.querySelector("footer");
        return getComputedStyle(footer).opacity === expected;
      }, String(opacity));
    }
    await page.mouse.move(550, 400);
    await checkDock(0);
    const shortcut = button("Show cover art");
    assert.ok(await shortcut.locator(".cover").isVisible());
    await shortcut.click();
    await album.waitFor();
    await button("Close Now Playing").click();
    await album.waitFor({ state: "detached" });
    await checkDock(0);
    await page.mouse.move(660, 839);
    await checkDock(1);
    const volume = app.getByLabel("Volume", { exact: true });
    await volume.hover();
    await page.mouse.down();
    await page.mouse.move(650, 360);
    await checkDock(1);
    await page.mouse.up();
    await checkDock(0);
    await toggle.focus();
    await page.keyboard.press("Tab");
    await checkDock(1);
    await button("Exit full screen").click();
    await checkDock(1);
    await button("Enter full screen").waitFor();
    await button("Enter full screen").click();
    await button("Exit full screen").waitFor();
    await page.keyboard.press("Escape");
    await button("Enter full screen").waitFor();
    await app.locator(".lyrics").waitFor();
    const left = app.getByRole("separator", { name: "Library panel" });
    const right = app.getByRole("separator", { name: "Video and queue panel" });
    async function drag(handle, delta) {
      const { x, y, width, height } = await handle.boundingBox();
      await page.mouse.move(x + width / 2, y + height / 2);
      await page.mouse.down();
      await page.mouse.move(x + width / 2 + delta, y + height / 2, { steps: 8 });
      await page.mouse.up();
    }
    const dimensions = () =>
      page.locator("#player-container").evaluate((el) => [el.clientWidth, el.clientHeight]);
    const playerSize = await dimensions();
    assert.ok(playerSize.every((size) => size > 0));
    await drag(left, -215);
    await drag(right, 335);
    await button("Restore panels").waitFor();
    const lyrics = app.locator(".lyrics");
    assert.equal((await lyrics.boundingBox()).width, page.viewportSize().width);
    assert.equal(await page.locator("video").isVisible(), false);
    // The hidden native player must still have a usable layout for YouTube.
    assert.deepEqual(await dimensions(), playerSize);
    // Simulate stale dimensions written by the host during a track change.
    await page.locator("#movie_player").evaluate((player) => {
      const bar = document.createElement("div");
      bar.className = "ytp-chrome-bottom";
      bar.style.cssText = "position:absolute;bottom:0;width:100px;height:40px";
      bar.innerHTML = '<div class="ytp-progress-bar-container" style="width:100px"></div>';
      player.append(bar);
    });
    await drag(right, -350);
    await drag(left, 220);
    const bar = page.locator(".ytp-chrome-bottom");
    assert.equal(await bar.evaluate((el) => el.offsetWidth), playerSize[0] - 24);
    assert.equal(await bar.evaluate((el) => el.firstChild.offsetWidth), playerSize[0] - 24);
    assert.equal(await page.locator("video").isVisible(), true);
    assert.equal(await left.getAttribute("aria-valuenow"), "100");
    await left.press("ArrowLeft");
    assert.equal(await left.getAttribute("aria-valuenow"), "0");
    await left.press("ArrowRight");
    await button("Expand lyrics").click();
    await button("Restore panels").click();
    const current = app.locator('.verses button[aria-current="true"]');
    await page.locator("video").evaluate((v) => (v.currentTime = 2));
    await current.filter({ hasText: "Opening line" }).waitFor();
    await button("Next line").click();
    await current.filter({ hasText: "Next line" }).waitFor();
    await current
      .locator("span")
      .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [390, 1340]) {
      await page.setViewportSize({ width, height: 840 });
      await button("Expand lyrics").click();
      assert.equal((await lyrics.boundingBox()).width, width);
      const beforeCover = await dimensions();
      const opener = width === 390 ? shortcut : toggle;
      await opener.locator(".cover").click();
      await album.waitFor();
      assert.deepEqual(await dimensions(), beforeCover);
      assert.equal(await toggle.getAttribute("aria-expanded"), "true");
      assert.ok(await toggle.locator(".cover").isVisible());
      assert.equal(await album.locator("strong").innerText(), "Starboy");
      await album.locator("img").evaluate((img) => img.decode());
      const art = await album.locator(".cover").boundingBox();
      assert.ok(Math.abs(art.width / art.height - 16 / 9) < 0.01);
      const text = await lyrics.boundingBox();
      const player = await app.locator("footer").boundingBox();
      assert.ok(width === 390 ? art.y + art.height <= text.y : art.x + art.width <= text.x);
      assert.ok(text.y + text.height <= player.y);
      await current.filter({ hasText: "Next line" }).waitFor();
      const adjust = await button("Adjust sync").boundingBox();
      const close = await button("Close Now Playing").boundingBox();
      const gap = close.x - adjust.x - adjust.width;
      assert.ok(gap >= 0 && gap <= 12 && Math.abs(close.y - adjust.y) < 2);
      if (width === 390) await button("Collapse artwork").click();
      else await page.keyboard.press("Escape");
      await album.waitFor({ state: "detached" });
      assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      await page.waitForFunction((el) => el.matches(":focus"), await opener.elementHandle());
      await button("Restore panels").click();
      const sizes = await app
        .locator(".verses button span")
        .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().width));
      assert.ok(sizes[1] > sizes[0] * 1.15);
      assert.equal(
        await app.locator(".verses").evaluate((el) => el.scrollWidth === el.clientWidth),
        true,
      );
    }
    const verses = app.locator(".verses");
    async function browse() {
      await verses.dispatchEvent("wheel", { deltaY: 200 });
      await button("Follow playback").waitFor();
      await verses.evaluate((list) => (list.scrollTop = list.scrollHeight));
    }
    async function checkCenter(text) {
      await button("Follow playback").waitFor({ state: "detached" });
      await current.filter({ hasText: text }).waitFor();
      await page.waitForFunction(() => {
        const list = document.querySelector("#refrain").shadowRoot.querySelector(".verses");
        const line = list.querySelector('[aria-current="true"]');
        return (
          line &&
          Math.abs(
            line.offsetTop + line.offsetHeight / 2 - list.scrollTop - list.clientHeight / 2,
          ) < 2
        );
      });
    }
    await browse();
    await checkCenter("Next line");
    for (const time of [2, 13]) {
      await browse();
      await page.locator("video").evaluate((v, t) => {
        v.currentTime = t;
        v.dispatchEvent(new Event("seeking"));
      }, time);
      await button("Follow playback").waitFor({ state: "detached", timeout: 1000 });
      await checkCenter(time === 2 ? "Opening line" : "Next line");
    }
    await page.emulateMedia({ reducedMotion: "no-preference" });
    assert.equal(await page.locator("video").evaluate((v) => v.currentTime), 13);
    assert.equal(await lyrics.locator("h2, small").count(), 0);
    const sync = button("Adjust sync");
    await sync.click();
    assert.equal(await sync.getAttribute("aria-pressed"), "true");
    await sync.click();
    assert.equal(await sync.getAttribute("aria-pressed"), "false");
    await sync.click();
    await button("Opening line").click();
    await button("Reset timing").click();
    // First click used the document fallback. Simulate the live desktop router
    // for subsequent transitions and verify the existing player survives.
    const original = await page.locator("video").elementHandle();
    await page.evaluate(() => {
      document.querySelector("ytd-app").handleNavigate = ({ command }) => {
        history.pushState({}, "", command.commandMetadata.webCommandMetadata.url);
        document.dispatchEvent(new Event("yt-navigate-finish"));
      };
    });
    await page.locator("video").evaluate((v) => v.dispatchEvent(new Event("ended")));
    await page.waitForURL("**/watch?v=TUVcZfQe-Kw");
    assert.equal(await original.evaluate((v) => v === document.querySelector("video")), true);
    await app.getByText("No matching lyrics for this video.").waitFor();
    assert.equal(await app.locator(".lyricSearch").count(), 0);
    await toggle.click();
    await album.locator("img[data-square]").waitFor();
    assert.match(await album.locator("img").getAttribute("src"), /hqdefault\.jpg$/);
    for (const width of [390, 1340]) {
      await page.setViewportSize({ width, height: 840 });
      const cover = await album.locator(".cover").boundingBox();
      assert.ok(Math.abs(cover.width - cover.height) < 1);
      assert.ok(Math.abs(cover.x + cover.width / 2 - width / 2) < 1);
      assert.ok(cover.y + cover.height < (await button("Search lyrics").boundingBox()).y);
    }
    await button("Search lyrics").click();
    for (const width of [390, 1340]) {
      await page.setViewportSize({ width, height: 840 });
      const form = app.locator(".lyricSearch");
      assert.ok(
        await form.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth,
        ),
      );
    }
    await button("Cancel").click();
    await button("Search lyrics").click();
    // Model the host player's shortcuts, including capture and key release.
    await page.evaluate(() => {
      window.playerKeys = [];
      window.playerMuteToggles = 0;
      const v = document.querySelector("video");
      v.muted = false;
      window.playerBefore = { muted: v.muted, paused: v.paused, time: v.currentTime };
      for (const type of ["keydown", "keypress", "keyup"]) {
        window.addEventListener(
          type,
          (event) => {
            if (event.code === "Space") window.playerKeys.push(type);
            if (type === "keydown") {
              if (/^[mM]$/.test(event.key)) {
                event.preventDefault();
                v.muted = !v.muted;
                window.playerMuteToggles++;
                window.playerKeys.push("mute:" + event.key);
              } else if (/^[kjKlL0-9]$/.test(event.key)) {
                event.preventDefault();
                if (/^[kK]$/.test(event.key)) {
                  if (v.paused) v.play();
                  else v.pause();
                } else {
                  v.currentTime = Math.max(0, v.currentTime + 5);
                }
                window.playerKeys.push("key:" + event.key);
              }
            }
          },
          true,
        );
      }
    });
    const titleField = app.getByLabel("Song title");
    await titleField.fill("");
    await titleField.pressSequentially("hum M jkl 123");
    assert.equal(await titleField.inputValue(), "hum M jkl 123");
    const artistField = app.getByLabel("Artist (optional)", { exact: true });
    await artistField.fill("");
    await artistField.pressSequentially("hum M jkl 123");
    assert.equal(await artistField.inputValue(), "hum M jkl 123");
    assert.deepEqual(await page.evaluate(() => window.playerKeys), []);
    assert.equal(await page.evaluate(() => window.playerMuteToggles), 0);
    assert.deepEqual(
      await page.evaluate(() => {
        const v = document.querySelector("video");
        return { muted: v.muted, paused: v.paused, time: v.currentTime };
      }),
      await page.evaluate(() => window.playerBefore),
    );
    await titleField.fill("");
    await titleField.pressSequentially("Star boy");
    assert.equal(await titleField.inputValue(), "Star boy");
    await artistField.fill("");
    assert.equal(await artistField.inputValue(), "");
    await titleField.fill("   ");
    await titleField.press("Enter");
    assert.equal(await titleField.evaluate((el) => el.validity.valid), false);
    await titleField.fill("Starboy");
    await titleField.press("Enter");
    await button("Opening line").waitFor();
    await button("Search lyrics").press("Enter");
    assert.equal(await titleField.inputValue(), "Starboy");
    await button("Cancel").click();
    await button("Opening line").waitFor();
    await button("Search lyrics").click();
    await titleField.fill("Starboy");
    await artistField.fill("");
    await artistField.pressSequentially("The Weeknd");
    assert.equal(await artistField.inputValue(), "The Weeknd");
    assert.deepEqual(await page.evaluate(() => window.playerKeys), []);
    await button("Cancel").click();
    await button("Opening line").waitFor();
    // Outside an editor, pressing m must reach the host player once.
    await page.keyboard.press("m");
    assert.equal(await page.evaluate(() => window.playerMuteToggles), 1);
    assert.equal(await page.locator("video").evaluate((v) => v.muted), true);
    // Reset mute before continuing.
    await page.keyboard.press("m");
    assert.equal(await page.evaluate(() => window.playerMuteToggles), 2);
    assert.equal(await page.locator("video").evaluate((v) => v.muted), false);
    await button("Search lyrics").click();
    await titleField.fill("Starboy");
    await artistField.fill("The Weeknd");
    await button("Search lyrics").click();
    await button("Opening line").waitFor();
    await button("Close Now Playing").click();
    await button("Close lyrics").click();
    await button("Next").click();
    await page.waitForURL("**/watch?v=H5v3kku4y6Q");
    assert.equal(await original.evaluate((v) => v === document.querySelector("video")), true);
    await button("Lyrics").click();
    await app.locator(".lyrics").getByText("Retry").click();
    await app.getByText("Plain example").waitFor();
    await page.keyboard.press("Escape");
    await app.locator(".lyrics").waitFor({ state: "detached" });
    const titles = app.locator(".upnext strong");
    const before = await titles.allTextContents();
    await app.locator(".promote").first().press("Enter");
    await app.locator(".upnext .track:focus").waitFor();
    assert.deepEqual(await titles.allTextContents(), [before[1], before[0], ...before.slice(2)]);
    assert.equal(await app.locator("aside .count").innerText(), String(before.length));
    assert.ok(page.url().endsWith("H5v3kku4y6Q"));
    await button("Edit queue").click();
    await button("Move down").first().click();
    await button("Light mode").click();
    await button("Dark mode").waitFor();
    const remove = app.locator("aside").getByRole("button", { name: "Remove from queue" });
    for (let i = 0; i < before.length; i++) await remove.first().click();
    await worker.evaluate(async () => {
      const stale = { id: "abcdefghijk", title: "NOOR MAHAL", artist: "Chani Nattan" };
      await chrome.storage.local.set({
        favorites: [stale],
        lists: [{ id: "test", name: "Test", tracks: [stale] }],
      });
    });
    // Navigation can change the URL before the player updates its metadata.
    await page.evaluate(() => {
      const player = document.querySelector("#movie_player");
      player.getVideoData = () => ({
        video_id: "H5v3kku4y6Q",
        title: "NOOR MAHAL",
        author: "Chani Nattan",
      });
      const canvas = document.createElement("canvas");
      const video = player.querySelector("video");
      video.srcObject = canvas.captureStream(20);
      video.muted = true;
      setInterval(() => canvas.getContext("2d").fillRect(0, 0, 1, 1), 50);
      video.play();
      history.pushState({}, "", "/watch?v=abcdefghijk");
      document.dispatchEvent(new Event("yt-navigate-finish"));
    });
    await toggle.getByText("YouTube video").waitFor();
    await page.locator("#movie_player").evaluate((player) => {
      player.getVideoData = () => ({
        video_id: "abcdefghijk",
        title: "Haye Mera Dil",
        author: "Alfaaz",
      });
    });
    await toggle.getByText("Haye Mera Dil").waitFor();
    await button("Recently played").click();
    await button("Play Haye Mera Dil").waitFor();
    const repaired = await worker.evaluate(() => chrome.storage.local.get(["favorites", "lists"]));
    assert.equal(repaired.favorites[0].title, "Haye Mera Dil");
    assert.equal(repaired.lists[0].tracks[0].artist, "Alfaaz");
    assert.match(await toggle.locator("img").getAttribute("src"), /\/abcdefghijk\//);
    // Simulate the watch page changing before the old player response is replaced.
    await page.locator("#movie_player").evaluate((player) => {
      player.getPlayerResponse = () => ({
        videoDetails: { videoId: "H5v3kku4y6Q", shortDescription: "Lyrics:\nPrevious\nVideo" },
      });
    });
    await button("Lyrics").click();
    await app.getByText("No matching lyrics for this video.").waitFor();
    await button("Close lyrics").click();
    await page.locator("#movie_player").evaluate((player) => {
      player.getPlayerResponse = () => ({
        videoDetails: { videoId: "abcdefghijk", shortDescription: player.dataset.description },
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [
              {
                kind: "asr",
                baseUrl: "https://www.youtube.com/api/timedtext?v=abcdefghijk&lang=en",
              },
              { baseUrl: "https://www.youtube.com/api/timedtext?v=abcdefghijk&lang=pa" },
            ],
          },
        },
      });
      player.dataset.description = "LYRICS:\nFirst verse\nSecond verse\n#Promo";
    });
    await button("Lyrics").click();
    await app.locator(".plain").waitFor();
    assert.equal(await app.locator(".plain").textContent(), "First verse\nSecond verse");
    await page.locator("video").evaluate(async (video) => {
      // Native metadata is shared with the extension's isolated world.
      const bytes = new Uint8Array(44 + 80000).fill(128);
      const header = new DataView(bytes.buffer);
      for (const [offset, name] of [
        [0, "RIFF"],
        [8, "WAVEfmt "],
        [36, "data"],
      ])
        bytes.set(new TextEncoder().encode(name), offset);
      for (const [offset, value] of [
        [4, bytes.length - 8],
        [16, 16],
        [20, 65537],
        [24, 8000],
        [28, 8000],
        [32, 524289],
        [40, 80000],
      ])
        header.setUint32(offset, value, true);
      video.srcObject = null;
      video.src = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
      await new Promise((resolve) => (video.onloadedmetadata = resolve));
      video.currentTime = 6;
    });
    await app.getByText("Estimated timing").waitFor();
    await app
      .locator('.verses [aria-current="true"]')
      .filter({ hasText: "Second verse" })
      .waitFor();
    for (const width of [390, 1340]) {
      await page.setViewportSize({ width, height: 840 });
      await checkCenter("Second verse");
      assert.ok(
        await app.locator(".lyrics .group").evaluate((el) => el.scrollWidth <= el.clientWidth),
      );
    }
    await button("Adjust sync").press("Enter");
    await button("First verse").press("Enter");
    await button("Reset timing").waitFor();
    await button("Close lyrics").click();
    failCaptions = false;
    await button("Lyrics").click();
    await button("Caption line").waitFor();
    await page.keyboard.press("Escape");
    await button("Search for a track").click();
    assert.ok(await app.locator("header input").evaluate((el) => el.matches(":focus")));
    await button("Back to YouTube").click();
    await page.locator("html:not([data-refrain])").waitFor({ state: "attached" });
    assert.equal(await bar.evaluate((el) => getComputedStyle(el).width), "100px");
    await checkRules(0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
