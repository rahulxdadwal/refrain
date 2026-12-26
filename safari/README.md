# Refrain for Safari on iPhone and iPad

This preview runs on YouTube watch pages in Safari. The mini player floats inside the page. It does not create a Home Screen widget or replace iOS playback controls. Playback is foreground-only: iOS Safari suspends inline YouTube video when switching apps or locking the screen, and YouTube unloads the stream while hidden; tap **Play** after returning to Safari to resume.

## Build and install

1. From the repository root, run `npm ci` and `npm run build:safari` with Node.js 22 or newer.
2. With full Xcode installed, run `xcrun safari-web-extension-converter "$PWD/safari/dist" --app-name Refrain --bundle-identifier com.rahulxdadwal.refrain`. Choose the iOS app scheme, set your signing team for the app and extension targets, select your device and run the app.
3. Alternatively, zip the **contents** of `safari/dist` with `manifest.json` at the root. Use [Apple's Safari Web Extension Packager](https://developer.apple.com/documentation/safariservices/packaging-and-distributing-safari-web-extensions-with-app-store-connect) with an enrolled developer account to prepare a TestFlight build. The ZIP itself cannot be installed in Safari.
4. In Settings, open Safari’s Extensions section. Enable Refrain and allow access to www.youtube.com and m.youtube.com. Refresh the watch page.

## Listen

Start a video in Safari and tap **Refrain**. Tap the song name or speech bubble for lyrics. Tap a timed line to seek. Tap the handle or swipe down from it to minimize. Tap the mini player’s title to expand it. Use the device volume buttons. AirPlay appears when the player offers a route picker.

The list button shows recommendations found on the page. Under **More options**, you can find favourites, repeat and the ad blocker. Favourites are stored locally in this extension. Lyrics lookup sends the track name and artist to LRCLIB and can use YouTube descriptions or captions.

## Ad filtering

The default rules block selected ad requests initiated by mobile and desktop YouTube pages in Safari, including while the panel is closed. With filtering enabled, Refrain checks for a Skip button even while its panel is closed. For detected ads up to 60 seconds long, it also tries to seek near the end and temporarily mutes the ad. The switch changes filtering across YouTube tabs. Reload open tabs after switching. Some video ads still play. If playback is interrupted, turn the blocker off and refresh.

## Simulator playback

Run `npm run build:safari -- --simulator` before building in Xcode for the iOS simulator. This tells YouTube AV1 is unavailable before player startup, so it can choose a different codec. Reload the page after installing. Run `npm run build:safari` again before packaging for distribution.
