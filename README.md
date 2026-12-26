# Refrain

A personal music mode for **www.youtube.com** on desktop Chrome and Brave. It keeps the YouTube player on screen while you browse a music library, run searches and edit your queue. No server, API key or paid service is required to run the extension.

> Looking for the iPhone/iPad Safari preview? It is kept separately on the [`ios-safari`](https://github.com/rahulxdadwal/refrain/tree/ios-safari) branch (foreground-only, installed via Xcode).

## Install

1. Open the [latest release](https://github.com/rahulxdadwal/refrain/releases/latest). Under **Assets**, download the versioned `Refrain-<version>.zip` file and extract it into a permanent folder. The **Source code** archives require a separate build.
2. Open `chrome://extensions` or `brave://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and choose the extracted folder containing `manifest.json` and `music.js`. Keep that folder in place.
4. Refresh any open YouTube tabs. Click **Music mode** in the YouTube header or use the Refrain toolbar action. Choose **Back to YouTube** to leave the mode.

**Updating an existing installation?** Replace the files inside the same extension folder, click **Reload** on the Refrain card, then refresh YouTube. Removing the extension deletes your local library.

## Listening

In **Up next**, click a track to play it immediately. Hover over a later track or tab to its up arrow to move it to the front without changing the current song. Click the cover or title below the video to open **Now Playing**.

Click the **thumbnail, title or artist** in the floating player to open **Now Playing**. The cover appears beside the lyrics or above them in a narrow window. Refrain trims solid side bars when it detects square artwork inside a wide YouTube thumbnail. Other thumbnails keep their full width.

In lyrics view, the cover thumbnail at the top right opens **Now Playing** even when the dock is hidden. Click either cover, click **×** or press **Esc** to return to your previous layout.

Click the four-corner icon beside **Back to YouTube** to put the entire music view in full screen. Move the pointer to the bottom edge or tab into the controls to reveal the dock. It stays visible on touch-only devices. Press **Esc** or click the icon again to leave. The browser may briefly reveal its controls at the top edge.

- Press **⌘ K** or **Ctrl K** to search regular YouTube or paste a watch or youtu.be link. Press **Space** outside text fields and buttons to play or pause.
- The opening selection is curated. **From YouTube** shows suggestions available on the underlying page, which can include non-music videos. The local library adds favourites, playlists and the last 100 distinct videos played in music mode.
- Use the three-dot menu to save a video or add it to the queue. Open **Queue** to reorder or remove tracks. Selecting a shelf track also adds the remaining shelf tracks after existing queue items.
- Track changes use YouTube’s in-page navigation. If it is unavailable, Refrain opens the watch page normally. Buffering can still cause a pause. The browser may require a click on the native player to start playback. YouTube can continue autoplay when the queue runs out.

## Ad blocker

Refrain includes an **Ad blocker** switch above the theme control. It defaults to on and remembers your choice across Music Mode tabs. No second extension is needed.

Chrome’s `declarativeNetRequest` permission lets Refrain block requests to selected advertising domains and YouTube ad endpoints. The rules apply only to requests initiated by www.youtube.com in Music Mode tabs. Refrain removes the tab from the rules when you exit Music Mode or close the tab. It also clicks YouTube’s Skip button when available.

Some in-stream ads still play. [YouTube says blocking ads violates its terms and may restrict playback](https://support.google.com/youtube/answer/14129599?hl=en). To disable filtering and automatic skipping, turn **Ad blocker** off. Refresh YouTube if playback was interrupted.

## Lyrics

If the lyrics belong to another recording, click the search icon beside **Adjust sync** to change the title or artist. If lyrics are unavailable, Now Playing centers the artwork. Choose **Search lyrics** and enter a song title. Leave the artist blank to search across artists, or enter a name to narrow the results. Choose **Cancel** to return to the cover. Typing shortcuts (spaces, letters, digits, and arrow keys) inside Refrain text fields leave playback, mute, and seeking unchanged.

Automatic lookup removes common video labels and can retry without the channel name. Refrain also handles reversed `Song - Artist | Producer` and prefixed `Lyrical:` / `Full Video:` titles, keeps Indic vowel signs distinct during matching, and allows minor spelling or transliteration differences on manual multi-word searches. For longer titles, Refrain can search with part of the title and check the full spelling against each result. It uses playback duration to distinguish recordings when available. If several songs share a title, entering the performer narrows manual searches.

Drag the vertical grips toward the screen edges to fold the library or queue. Drag inward to restore them. Click a grip to toggle it, or focus it with Tab and use the arrow keys. **Expand lyrics** beside the close button folds both panels and hides the search bar. Click **Restore panels** to reverse it. Enter browser full screen first to hide the tabs as well.

Click the speech bubble beside the heart on the floating player. Timed lyrics follow playback. Seeking in either player or clicking a line immediately resumes tracking. Scroll to browse, then pause scrolling for three seconds to return to the current line, or choose **Follow playback** to return sooner. For a video with a longer intro, turn on **Adjust sync** and click the line you hear. Toggle it off to cancel. The offset applies while this view stays open for this track. Press Escape to return to your library.

While the lyrics view is open, Refrain sends search terms drawn from the song title and artist or channel name to [LRCLIB](https://lrclib.net/) without cookies or a referrer. The request runs independently of playback. Refrain prefers synced lyrics from LRCLIB, then timed YouTube captions. If only plain lyrics from LRCLIB or a labeled section in the video description are available, **Estimated timing** spaces the lines evenly across the video once its duration is known. **Adjust sync** can correct a constant delay. Estimates can drift during instrumental breaks or tempo changes. Captions may be auto-generated and can contain mistakes. Some tracks have no lyrics from either source. For slowed and sped-up edits, Refrain uses the performer credited alongside the speed label and estimates timing from the two durations when possible. Cuts and extra intros can affect alignment. YouTube ads pause lyric tracking.

## Troubleshooting

- If Music mode is missing after installation, refresh the YouTube tab and check that Refrain is enabled in the browser extensions page.
- If an update does not appear, click **Reload** on the extension card and refresh YouTube.
- If lyrics do not match, use **Search lyrics** to edit the song title and artist. For a timing mismatch, enable **Adjust sync** and select the line currently playing.

## Privacy and limitations

The content script runs only on https://www.youtube.com/. Search requests go directly to YouTube and artwork loads from YouTube's thumbnail service. Existing YouTube account and watch history settings apply. No analytics or Refrain server. Local library data and theme are shared across tabs and YouTube accounts in the same browser profile. The tab queue and current search live in extension session storage. Removing the extension deletes local data.

This is an independent browser customization. It does not extract audio, download music or provide Premium entitlements. Playback depends on YouTube and the browser. Page changes can break search parsing, video positioning or suggestions. If a video needs sign-in, consent or age verification, return to YouTube to complete that step.

## Development

With Node.js 22 or newer, run `npm ci && npm run build` from the source checkout. Load the resulting `dist` folder using the steps above. After rebuilding, reload the extension and refresh YouTube.

Run `npx playwright install chromium` once or set `CHROME_PATH` to a Chrome for Testing executable. Run `npm test` to rebuild and execute unit and isolated extension tests. Tests use a local fixture and a disposable browser profile. Live playback requires a separate smoke test on YouTube.

The Manifest V3 content script uses Preact and Lucide icons. esbuild bundles all executable code locally.
