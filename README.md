# Refrain

A distraction-free music mode for **YouTube** on desktop **Chrome & Brave** — no server, API key, or subscription needed.

[![Desktop Release](https://img.shields.io/github/v/release/rahulxdadwal/refrain?label=version)](https://github.com/rahulxdadwal/refrain/releases/latest)
[![Manifest V3](https://img.shields.io/badge/manifest-v3-2b6cb0)](manifest.json)
[![Node](https://img.shields.io/badge/node-%E2%89%A522-339933)](package.json)

![Refrain Music Mode home screen](docs/home.png)
![Refrain Now Playing with synced lyrics](docs/now-playing.png)

## Why Refrain

- **Music-first YouTube** — turns any watch page into a clean library, queue, and floating player while keeping YouTube's native video player intact.
- **Synced lyrics that actually match** — pulls timed lyrics from [LRCLIB](https://lrclib.net/) (plus YouTube captions/descriptions), handles reversed & label-prefixed titles, preserves Indic vowel signs (Punjabi/Hindi), tolerates minor manual-search typos, and includes **Adjust sync**.
- **Built-in ad filtering** — toggleable tab-scoped `declarativeNetRequest` rules + automatic Skip button clicking (never blocks `googlevideo.com`).
- **Private & local** — favourites, playlists, queue, and history (last 100 tracks) live in your browser profile. Zero backend, zero analytics.
- **Safe shortcuts** — typing in Refrain search boxes never triggers YouTube's mute, pause, or seek keys.

## Tech

**Chrome Manifest V3** · **Preact** · **Lucide** · **esbuild** · **Playwright** tests · **Node.js ≥ 22**

## Install (Chrome & Brave)

1. Download **`Refrain-0.4.7.zip`** from the [latest release](https://github.com/rahulxdadwal/refrain/releases/latest) and extract it to a permanent folder.
2. Open `chrome://extensions` or `brave://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the extracted folder (with `manifest.json`).
4. Refresh YouTube and click **Music mode** in the header (or the toolbar icon).

**iPhone / iPad Safari preview:** maintained separately on the [`ios-safari`](https://github.com/rahulxdadwal/refrain/tree/ios-safari) branch (`safari-v0.1.0`, foreground-only, installed via Xcode).

## Develop

```bash
npm ci && npm run build   # builds dist/
npm test                  # unit + Playwright tests
```

*Note: UI screenshots use placeholder gradient artwork and sample lyric text.*
