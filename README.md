# Refrain

**A personal music mode for YouTube on desktop Chrome and Brave.**

Refrain transforms any `www.youtube.com` watch page into a focused music library with a floating player, synced lyrics, queue management, favourites, playlists, and lightweight ad filtering—with no backend server, API key, account, or subscription required.

[![Latest Release](https://img.shields.io/github/v/release/rahulxdadwal/refrain?label=desktop)](https://github.com/rahulxdadwal/refrain/releases/latest)
[![Manifest V3](https://img.shields.io/badge/manifest-v3-2b6cb0)](manifest.json)
[![Node](https://img.shields.io/badge/node-%E2%89%A522-339933)](package.json)

> **Looking for iPhone / iPad Safari?**  
> The iOS Safari preview is maintained separately on the [`ios-safari`](https://github.com/rahulxdadwal/refrain/tree/ios-safari) branch (tag `safari-v0.1.0`) so the desktop Chrome/Brave extension stays clean on `main`. See [Platform matrix](#platform-matrix) below.

---

## Platform matrix

| Platform | Branch / Release | Status | Notes |
| --- | --- | --- | --- |
| **Chrome, Brave, Edge, Arc** (Desktop) | `main` / [`v0.4.7`](https://github.com/rahulxdadwal/refrain/releases/latest) | Stable | Free, no expiry, load unpacked via developer mode |
| **Safari** (iPhone / iPad) | [`ios-safari`](https://github.com/rahulxdadwal/refrain/tree/ios-safari) / `safari-v0.1.0` | Preview | Foreground-only; installed via Xcode |

> Chrome and Brave on iOS do not support extensions, so mobile installs are scoped to Safari on the separate `ios-safari` branch.

---

## Features

- **Focused music layout** — keeps the native YouTube player visible while replacing page clutter with a library, queue, and bottom dock. Includes resizable side panels, full-screen music view, and dark/light themes.
- **Synced lyrics** — fetches timed lyrics from [LRCLIB](https://lrclib.net/) with fallback to YouTube timed captions and video descriptions (**Estimated timing**). Supports manual search, minor spelling/transliteration tolerance, reversed/label-prefixed YouTube titles, Indic vowel-sign matching, speed-edit scaling, and per-track **Adjust sync** offsets.
- **Local library & queue** — favourites, custom playlists, listening history (last 100 distinct tracks), and drag-free queue reordering/promotion stored locally in the browser profile.
- **Smart artwork framing** — automatically trims solid side bars when square cover art is embedded in a wide YouTube thumbnail; preserves full width for wide artwork.
- **Built-in ad filtering** — toggleable `declarativeNetRequest` filter scoped strictly to active Music Mode tabs on `www.youtube.com`, paired with automatic Skip button clicking when available.
- **Safe keyboard handling** — typing shortcuts (spaces, letters, digits, arrow keys) inside Refrain text fields stay local and never toggle mute, pause, or seek on YouTube.

---

## Installation (Chrome & Brave)

1. Open the [latest release](https://github.com/rahulxdadwal/refrain/releases/latest). Under **Assets**, download **`Refrain-<version>.zip`** (not the auto-generated Source code archives) and extract it to a permanent folder.
2. Open `chrome://extensions` or `brave://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder containing `manifest.json` and `music.js`. Keep that folder on disk.
4. Refresh any open YouTube tabs. Click **Music mode** in the YouTube header (or click the Refrain toolbar icon). Click **Back to YouTube** to exit.

**Updating:** Replace the files in the same extracted folder, click **Reload** on the Refrain card, and refresh YouTube. Removing the extension deletes your local library.

---

## Usage & Shortcuts

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Cmd K` / `Ctrl K` | Search YouTube or paste a `watch` / `youtu.be` URL |
| `Space` | Play or pause (outside text fields and buttons) |
| `Esc` | Close **Now Playing**, leave full screen, or return from lyrics |
| `Tab` + `ArrowLeft` / `ArrowRight` | Resize the library or queue panel grip |

### Panels & Now Playing

- **Open Now Playing:** click the thumbnail, title, or artist in the floating player (or the cover shortcut in the top-right corner of lyrics view). Click the cover, **×**, or press `Esc` to return.
- **Queue management:** click any track in **Up next** to play it immediately. Selecting a shelf track queues the remaining tracks after existing items. Use the up arrow to promote a track without interrupting playback.
- **Collapsible layout:** drag either vertical grip outward to fold the library or queue, or click **Expand lyrics** to hide both panels and the search bar.
- **Full screen:** click the four-corner icon next to **Back to YouTube**. Move the pointer to the bottom edge (or tab into controls) to reveal the dock; it stays visible on touch-only devices.
- **Navigation:** track switches use YouTube's in-page router and fall back to standard navigation when unavailable. Buffering or browser autoplay rules may occasionally require a click on the native player.

---

## Lyrics

Open lyrics via the speech-bubble button beside the heart icon in the floating player.

- **Source priority:** synced LRCLIB lyrics → timed YouTube captions → plain LRCLIB lyrics or a labeled video-description section (**Estimated timing**, evenly spaced once duration is known).
- **Title matching:** strips common upload labels, handles reversed `Song - Artist | Producer` and prefixed `Lyrical:` / `Full Video:` titles, keeps Indic vowel signs (e.g., Gurmukhi/Devanagari matras) distinct, and uses track duration to pick the right recording.
- **Slowed / sped-up edits:** extracts the credited performer beside speed tags and scales timestamps proportionally when source and playback durations are available.
- **Manual search & corrections:** click the search icon next to **Adjust sync** (or **Search lyrics** when unavailable). Leave the artist blank to search broadly, or fill it in to narrow results. Manual multi-word searches tolerate minor spelling or transliteration differences.
- **Manual sync:** click **Adjust sync**, then click the line you currently hear to apply a track-local timing offset.
- **Browse & follow:** scroll freely—auto-follow pauses for 3 seconds (or click **Follow playback** to resume immediately). Seeking or clicking any line jumps playback and re-enables tracking.

YouTube ads automatically pause lyric tracking so ad durations never contaminate song lookup or timing.

---

## Ad Filtering

Refrain includes an **Ad blocker** switch above the theme toggle (enabled by default; preference persists across Music Mode tabs).

- Uses Chrome's `declarativeNetRequest` permission to block selected ad domains and YouTube ad endpoints **only** for requests initiated by `www.youtube.com` inside active Music Mode tabs.
- Removes tab rules automatically when you exit Music Mode or close the tab, and clicks YouTube's Skip button when visible and enabled.
- Does not block YouTube's primary media domain (`googlevideo.com`).

> Some server-stitched in-stream ads can still play. Note that [YouTube says blocking ads violates its terms and may restrict playback](https://support.google.com/youtube/answer/14129599?hl=en). Turn **Ad blocker** off and refresh YouTube if playback is interrupted.

---

## Privacy & Limitations

- **Scope:** runs exclusively on `https://www.youtube.com/`. No analytics, telemetry, or Refrain-operated server.
- **Network requests:** searches go directly to YouTube, thumbnails load from `i.ytimg.com`, and when the lyrics view is open, track title/artist terms are sent to `lrclib.net` without cookies or a referrer.
- **Storage:** favourites, playlists, history, and theme are stored in `chrome.storage.local` (shared across tabs/accounts in the same browser profile). Active tab queue and current search live in `chrome.storage.session`.
- **Independence:** Refrain is an unofficial browser customization. It does not download audio, bypass sign-in/consent/age gates, or grant YouTube Premium features. YouTube layout changes can affect parsing, positioning, or suggestions.

---

## Troubleshooting

| Issue | Fix |
| --- | --- |
| **Music mode** button missing | Refresh the YouTube tab and confirm Refrain is enabled in `chrome://extensions` / `brave://extensions`. |
| Update not taking effect | Replace files in the existing folder, click **Reload** on the extension card, then refresh YouTube. |
| Wrong or missing lyrics | Click **Search lyrics** to edit the title/artist (leave artist blank for broader matching). |
| Lyrics out of sync | Toggle **Adjust sync** and click the line currently playing. |
| Ad interferes with playback | Toggle **Ad blocker** off and refresh the YouTube tab. |

---

## Development

**Requirements:** Node.js 22 or newer.

```bash
npm ci
npm run build
```

Load the generated `dist/` folder as an unpacked extension. After rebuilding, reload the extension and refresh YouTube.

### Tests

```bash
# Optional one-time browser install (or point CHROME_PATH to an existing Chromium binary)
npx playwright install chromium

npm test
```

`npm test` rebuilds `dist/` and runs unit tests alongside an isolated Chromium Playwright suite using local fixtures and a disposable browser profile. Live YouTube playback should be smoke-tested separately.

### Tech stack

- **UI:** Preact
- **Icons:** Lucide
- **Bundler:** esbuild (all executable code bundled locally)
- **Platform:** Chromium Manifest V3
