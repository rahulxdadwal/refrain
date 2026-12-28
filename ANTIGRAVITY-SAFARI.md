# Refrain Safari implementation and verification

Act as the engineer responsible for finishing the iOS Safari preview in this working tree. Implement, test, debug, rebuild and verify. Start with a baseline and proceed without waiting for routine decisions. Keep updates short. Prioritize real playback evidence. If a platform limitation blocks one item, document the evidence and proceed with the others.

## Scope and current state

- Work from /Users/rahuldadwal/Documents/ChatGPT/Refrain. Read applicable AGENTS.md, safari/README.md, package.json and relevant sources. Check git status including untracked safari and tests files. Preserve all prior work. No resets, commits, publishing, credentials or unrelated changes.
- Simulator ONLY. Physical device symbols previously consumed 13 GB. Check df -h ~. Use the existing booted iPhone 18 Pro Max iOS 27.3. Avoid new runtimes, large downloads, erasing devices, signing changes and extra DerivedData copies.
- The player is a Preact overlay on YouTube in Safari. The native app is an extension host. Start in safari/mobile.jsx, playback.js, session.js, simulator-codecs.js, build.js, manifest.json, ads.json, background.js, src/player.js, navigate.js, catalog.js and Lyrics.jsx. Edit sources. Xcode explicitly lists bundled resources, so verify every new file is bundled.
- User confirmed foreground sound, synced Punjabi lyrics and auto-next after the simulator AV1 workaround and end handler. Ad handling improved but some ads remain. Preserve these gains and the existing design. Background and lock previously paused. The latest installed build requests navigator.audioSession.type playback and registers mediaSession play/pause while open. 15 focused tests passed. A local Safari page verified playback → auto on cleanup. Real background audio and lock controls are UNVERIFIED. The simulator reported pictureInPictureEnabled false. Two localhost diagnostic tabs may remain.
- Use local generated H.264/AAC test patterns with a quiet test tone and mocked watch pages for automation. Use user-provided or authorized media for live playback. Avoid fetching protected songs, copying lyrics, bypassing access restrictions, or storing private browsing data. Keep audio settings unchanged.

## Simulator follow-up tasks

Keep the agreed foreground-only scope. Skip the earlier background and lock investigation and acceptance checks. Use the existing simulator only.

- Fix typing in Search lyrics first. With the hardware keyboard, typing hum leaves hu and toggles mute. Inspect src/keyboard.js (currently guards only Space), the open #refrain shadow root and YouTube capture listeners. Isolate player shortcuts while typing in Refrain text fields. Preserve native text insertion, IME, paste, cursor movement, Tab, Enter submission, Escape and range controls. Keep shortcuts working outside editors.
- Extend tests/extension.test.js with a simulated YouTube capture handler that consumes M and toggles mute. Reproduce before fixing. Type “hum M jkl 123” in both title and artist fields using real key events. Assert exact text, unchanged mute, playback and seek state, and one mute toggle on m after leaving the editor. Check mobile WebKit and desktop, then retest in Simulator Safari with hardware keyboard if available.
- Investigate the 0:04 Ad playing banner with YouTube video / YouTube placeholders. Distinguish real ads from stale flags. Verify skip and mute restoration, correct title and artist after ad exit, and lyrics recovery after auto-next. Add regression cases and run the full suite. Rebuild, install and verify the simulator bundle including keyboard.js. Record live checks separately from mocks.

## Work in this order

1. Background and lock. Baseline plain Safari vs Refrain on the same permitted playable clip. Instrument media events, visibility, paused/ended, readyState, error, currentTime and audio session changes with timestamps behind a debug flag. Distinguish site pause, OS interruption, suspension, and decoder failure. Check whether isolated-world handlers reach the active media session. Avoid clobbering YouTube handlers on close, track change or rerender. Review session.js cleanup which currently sets handlers to null. Use supported APIs. Never fake visibility, loop play(), use silent keepalives or force resume after pause/interruption. If continuous playback is unsupported, provide reliable user-initiated resume where available and document the exact limit.
2. Ad reliability. Verify actual ruleset and switch state across reloads. Test disabled filtering, enabled Skip, delayed/hidden buttons, consecutive ads, nonseekable media, stale ad classes during a track switch, and restoration of prior mute state on source change, close, toggle off and exceptions. Never seek a real song or trigger repeat/next from an ad. Compare maintained Safari-compatible filtering options including AdGuard, licensing, permissions, size and update costs before adding any dependency. Avoid broad media-domain blocking. Report observed limits honestly.
3. Lyrics. Investigate reversed title/artist and failed lookup after auto-next. Example screenshot displayed SUKHA | PRODGK as title and ATTRACTION as artist. Verify against metadata before changing parsing. Test plain and pipe-separated titles, multilingual metadata, stale async responses, ad duration contamination, offline/retry, manual search and sync offset. Use synthetic lyric fixtures. Preserve desktop behavior.
4. Regression and polish. Verify play/pause, seeking, next/previous, repeat, queue, favourites persistence, mini player, back to YouTube and player reopen. Check touch targets, keyboard focus, wrapping and overflow on narrow mobile and desktop if UI changes. Avoid redesign.

## Required acceptance checks

- Start with node --test tests/safari-*.test.js. Add failing regression cases before fixes. Run npm test for the full suite including desktop Playwright. Record any missing browser dependencies separately. Prefer installed browsers. No large automatic installs.
- Use a repeatable local browser fixture plus actual simulator Safari. A local page alone does not run the domain-limited extension. Verify injection separately on an authorized YouTube page. Record environment, expected and actual results. Do not count mocked tests as live passes.
- From stable audible playback sample elapsed time, switch to Settings for 15 seconds and return. Repeat with Device Hub Device → Lock for 15 seconds. Test twice each. Require continuous audible output and elapsed time within 2 seconds of wall time, no duplicate playback or jump. Confirm remote pause stays paused for 10 seconds, Play resumes once, and closing Refrain returns control. If unable to observe audio or lock, request one short user check and mark pending.
- Test three consecutive end transitions with repeat off, including native YouTube advance and fallback. Exactly one next track must start per transition. Repeat on must replay the same song. Confirm manual next near the end cancels any pending fallback and ads never consume queue entries.
- Run the following from repository root after changes. Confirm the UDID still identifies the intended booted simulator before installation. Stop on command failures and diagnose. Verify the normal Safari build excludes the simulator filter, then leave the simulator build installed.

```bash
set -euo pipefail
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
udid=1F17D271-0628-4410-ADB9-06F67C0514F6
xcrun simctl list devices booted | grep -F "($udid) (Booted)"
npm run build:safari
if grep -q av01 safari/dist/navigate.js; then exit 1; fi
npm run build:safari -- --simulator
grep -q av01 safari/dist/navigate.js
project=safari/Refrain/Refrain.xcodeproj
args=(-project "$project" -scheme Refrain -configuration Debug -destination "platform=iOS Simulator,id=$udid")
xcodebuild "${args[@]}" -quiet build
products=$(xcodebuild "${args[@]}" -showBuildSettings | awk -F ' = ' '/ BUILT_PRODUCTS_DIR = / && !seen++ {print $2}')
test -n "$products" && test -d "$products/Refrain.app" || exit 1
xcrun simctl install "$udid" "$products/Refrain.app"
app=$(xcrun simctl get_app_container "$udid" com.rahulxdadwal.refrain)
for file in mobile.js navigate.js manifest.json ads.json background.js; do
  cmp "safari/dist/$file" "$app"/PlugIns/*.appex/"$file"
done
```

Reload the test tab after installing. Keep a short SAFARI-STATUS.md with changed files, baseline, actual test results, unresolved issues and next step. End with a concise summary for Rahul, separating verified results from remaining manual checks. Include a short plain-language explanation of network rules, Skip controls and temporary muting.
