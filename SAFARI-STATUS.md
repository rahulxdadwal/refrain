# Refrain Safari Status

Updated: 2026-12-27 (iPhone 18 Pro Max Simulator, iOS 27.3, `1F17D271-0628-4410-ADB9-06F67C0514F6`)

## Baseline

- Disk free (`df -h ~`): ~9–10 GiB available (96% used). No new runtimes, downloads, or extra DerivedData created.
- Initial tests: 15/15 `tests/safari-*.test.js` passing; 41/41 non-Playwright tests passing.
- `tests/extension.test.js` runs against already-installed Chromium 1243 via `CHROME_PATH` (Playwright expected 1260; no download performed).
- Live Simulator Safari diagnostic page (`http://127.0.0.1:8787/diag.html?label=plain`, H.264/AAC 60s clip with quiet tone):
  - `hasAudioSession: true`, `type: "auto"`, `state: null`
  - `hasMediaSession: true`
  - `pictureInPictureEnabled: false`
  - `readyState: 1`, `duration: 60`

## Changed files

- `safari/session-bridge.js` (new, bundled into `safari/dist/navigate.js` by `safari/build.js`): MAIN-world bridge for `navigator.audioSession` (`auto` <-> `playback`) and `navigator.mediaSession` (`play`/`pause`) that records and restores YouTube's exact prior handlers on close instead of setting them to `null`. No fake visibility, looped `play()`, silent keepalives, or forced resume.
- `safari/session.js`: Avoids clobbering unknown site handlers with `null`; supports bridge mode; adds `createSessionLogger` behind `localStorage["refrain:debug"] === "1"` classifying `os-interruption`, `decoder-error`, `page-suspended`, `page-hidden`, `ended`, and `site-or-user-pause`.
- `safari/build.js`: Prepends `session-bridge.js` into `safari/dist/navigate.js` for all Safari builds; prepends `simulator-codecs.js` (`av01`) only with `--simulator`. Sets `navigate.js` `run_at: "document_start"`. No Xcode file-list change required because `navigate.js` is already bundled.
- `safari/playback.js`: Stricter `skipAd` visibility checks (`hidden`, `aria-hidden`, `offsetHeight`, `getComputedStyle`); tracks ad identity independently from seek samples so consecutive ads reusing the same Skip button still click; guards `seekable` null/exceptions and clears mute state even if unmute throws; accepts `getTrackId` to reset stale `ad-showing` across track switches; exposes `onTrackEnd(...).cancel` and cancels pending fallback on `play`/`playing`/`seeking`/`emptied`.
- `safari/background.js`: Guards malformed/unrelated messages synchronously so non-`adFilter` messages aren't claimed.
- `safari/mobile.jsx`: Uses MAIN-world `bridgeSession` + optional debug logger; keeps session active across transient `song === null` SPA changes; cancels pending end fallback on manual Next/`select()`; null-checks and ad-guards `skip(-1)`; avoids scraping stale DOM or overwriting valid track during ads; strips leading `(N) ` from `document.title`; wraps `ads.update()` in `try/catch` with `ads.reset()`.
- `src/catalog.js`: Flips reversed `"Song - Artist | Producer"` titles when a right-side pipe segment matches the normalized channel name (and the left side doesn't), fixing `"ATTRACTION - SUKHA | PRODGK"` displaying reversed.
- `src/lyrics.js`: Preserves Indic combining marks (Gurmukhi/Devanagari matras & nuktas) in `normalize()` while still stripping Latin diacritics (`\u0300-\u036f`).
- `src/Lyrics.jsx`: Defers automatic lookup while `inAd()` is true (no ad-duration contamination); passes `0` if duration isn't real; guards async `set(data)` with `currentId() === song.id`.
- `tests/safari-session.test.js`, `tests/safari-playback.test.js`, `tests/lyrics.test.js`: Added regression tests before fixes covering handler preservation, logger classification, hidden Skip buttons, consecutive ads, nonseekable/throwing mute restore, stale ad class, 3 consecutive end transitions + manual cancel, reversed `Song - Artist | Producer`, and Punjabi matra preservation.

## Verification results

- `npm test` (with `CHROME_PATH` pointing to installed Chromium 1243): **52/52 passed** (unit + Safari + desktop Playwright `tests/extension.test.js`, 15.16s).
- `npm run build:safari`: passed; verified **no `av01`** in `safari/dist/navigate.js` and `__refrainSessionBridge` present.
- `npm run build:safari -- --simulator`: passed; verified `av01` and `__refrainSessionBridge` present.
- `xcodebuild` (Debug, iOS Simulator `1F17D271-0628-4410-ADB9-06F67C0514F6`) + `xcrun simctl install`: passed. Byte-for-byte `cmp` verified for `mobile.js`, `navigate.js`, `manifest.json`, `ads.json`, `background.js`, `keyboard.js`.
- Playwright WebKit 27.2 mocked `m.youtube.com` check (`390×844` and `320×844`):
  - `ads.json` schema & safety (7 rules, no `googlevideo.com` blocking): **PASS**
  - MAIN-world bridge activates `audioSession.type = "playback"`, records YouTube handlers, restores `auto` & preserves prior handlers on close: **PASS**
  - Reversed title/artist (`ATTRACTION - SUKHA | PRODGK`, channel `SUKHA`): displays `ATTRACTION` / `SUKHA`: **PASS**
  - Overflow & touch targets at `320px` and `390px`: `docOverflow: false`, no clipped elements, all visible buttons >= 44px: **PASS** (note: `.sheet.scrollWidth` reflects clipped `.blur` `scale(1.35)` only)
  - Synced lyrics, favourites persistence, Up next queue, ad blocker switch, repeat toggle, mini player, back to YouTube, reopen: **PASS**

## Ad-filtering options comparison (no dependency added)

| Option | License | Permissions / Scope | Size / Update Cost | Notes |
|---|---|---|---|---|
| **Refrain built-in `ads.json`** (current) | Repo | `declarativeNetRequest` scoped to `youtube.com` / `m.youtube.com` | ~1.7 KB, 7 static rules, zero external updates | Safe, no broad media-domain blocking; misses first-party server-stitched video ads |
| **AdGuard for Safari / AdGuard Content Blocker** | GPL-3.0 (separate app) | Safari Content Blocker rules managed by AdGuard | Separate App Store app, frequent filter updates | Stronger coverage when user installs alongside Refrain; no code dependency to bundle |
| **Bundled EasyList / AdGuard DNR list** | GPL-3.0 / CC BY-SA 3.0 | Large DNR rulesets (Apple limits rules/extension) | MBs + ongoing rebuild/update pipeline & license compliance | Higher maintenance/review risk; YouTube rotates ad URLs faster than static app bundles |
| **uBlock Origin Lite (DNR)** | GPL-3.0 | Broad host permissions in general | Large multi-list ruleset | Heavy for a single-site YouTube music overlay; GPL-3.0 licensing constraints |

Recommendation: Keep Refrain's lightweight 7-rule DNR set + Skip/short-ad fallback, and note users can pair with AdGuard for Safari for stronger network blocking.

## Confirmed background & lock root cause (live iOS 27.3 Simulator logs)

Captured from `MobileSafari` / `com.apple.WebKit:Media` on 2026-12-27 while YouTube played inside Refrain (`vp09` + `opus`, `category = MediaPlayback`, `mode = Default`, `policy = LongFormAudio`, `NowPlayingInfo` registered, `AudioSession` active):

1. **App switch / Settings (`01:17:20.958`):**
   - iOS WebKit fired `MediaSessionManageriOS::applicationDidEnterBackground(0) false`, then `MediaElementSession::beginInterruption(...) state = Playing, type = EnteringBackground`, then `HTMLMediaElement::suspendPlayback(...)` (`rate: 0.000000`).
   - ~300 ms later (`01:17:21.259–.266`), after `visibilityStateChanged -> visible = 0`, YouTube itself called `seek(0)` (from `62.75s`), `removeAudioTrack`, `removeVideoTrack`, and `prepareForLoad` (`selectMediaResource: nothing to load`), flipping `NowPlayingInfo` to `isPlaying = false, duration = NaN` and clearing Now Playing at `01:17:31.267`.
   - Returning to Safari (`01:18:41.401–.452`) reloaded the stream at `62.734s` and resumed at `01:18:42.530`.
2. **Power button / Lock (`01:18:45.850`):**
   - iOS WebKit fired `MediaSessionManageriOS::applicationDidEnterBackground(0) true`, then `MediaElementSession::beginInterruption(...) state = Playing, type = SuspendedUnderLock`, then `HTMLMediaElement::suspendPlayback(...)`.

**Platform limit:** Even with `audioSession.type = "playback"` in the MAIN world and Now Playing active, iOS Safari suspends inline `<video>` elements on app switch and lock, and YouTube's web player tears down the tracks on `visibilityState = hidden` (causing Lock Screen to show "Not Playing"). Refrain intentionally does **not** fake visibility, loop `play()`, inject silent keepalives, or force resume after OS interruptions.

## Decision

Rahul chose **Option 1**: keep Refrain as a foreground-only Safari Web Extension using supported APIs only (with user-initiated **Play** resume when returning to Safari). Documented in `safari/README.md`.

## Simulator follow-up fixes (2026-12-27)

- **`src/keyboard.js`**: Isolated player shortcuts while typing in any Refrain shadow-DOM text editor (`input` except `range`/`checkbox`/`radio`/`button`/`submit`/`reset`/`file`/`color`/`image`/`hidden`, `textarea`, `isContentEditable`). Preserves native text insertion, IME composition (`isComposing`/`keyCode === 229`), paste/Cmd/Ctrl shortcuts, cursor movement, `Tab`, `Enter`, `Escape`, and range controls. Shortcuts keep working normally outside editors.
- **`src/navigate.js` + `src/player.js`**: Added `refrain:read-ad` / `refrain:ad` snapshot exposing `player.getAdState()`. `inAd()` now ignores a stale `ad-showing` class when `getAdState()` explicitly reports no active ad (`adState !== 1`) and neither `ad-interrupting` nor a visible skip button is present. Legacy mocks/players without `getAdState()` keep falling back to `ad-showing`.
- **`safari/mobile.jsx`**: Immediately refreshes `readSong()` when `ad` exits (`true -> false`) or while `!adNow && song?.title === "YouTube video"` instead of waiting up to 1.4s (`ticks++ % 4 === 0`).
- **Tests**:
  - Reproduced typing leak in `tests/extension.test.js` before fix (`"hum M jkl 123"` became `"hu   "` with mute/seek triggered).
  - Reproduced stale `ad-showing` in `tests/safari-playback.test.js` before fix (`inAd()` returned `true` with `getAdState() === 0`).
  - `npm test` (Chromium 1243 via `CHROME_PATH`): **53/53 passed** (15.1s).
  - Playwright WebKit 27.2 mocked `m.youtube.com` check (`390×844`): **PASS** for stale `ad-showing` ignored (`ATTRACTION` / `SUKHA`), `"hum M jkl 123"` + IME in both title and artist fields with zero shortcut leaks, `m` toggling mute once outside editor, range control excluded from guard, real 4s pre-roll ad banner, and post-ad `NextSong` / `NextArtist` + synced lyrics recovery.
  - Simulator build + `xcodebuild` + `xcrun simctl install`: verified normal build excludes `av01`, simulator build includes `av01`, and byte-for-byte `cmp` matches for `mobile.js`, `navigate.js`, `manifest.json`, `ads.json`, `background.js`, and **`keyboard.js`**.

## Remaining live checks (separate from mocks)

- Reload the YouTube watch tab in Simulator Safari and test typing `hum M jkl 123` in **Search lyrics** (title & artist) with the hardware keyboard.
- Confirm real `Ad playing` banner vs stale flags, Skip + mute restoration, `ATTRACTION` / `SUKHA` metadata & synced Punjabi lyrics, and 3 consecutive auto-next transitions (repeat off) + repeat on.

## Next step

When Rahul confirms those live foreground YouTube checks pass (or reports any edge case), run `npm run build:safari` before any device/TestFlight packaging so the simulator-only `av01` filter is excluded.
