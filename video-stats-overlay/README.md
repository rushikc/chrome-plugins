# Video Stats Overlay

A Chrome extension that overlays a black simulated video QA stats box on HTML5 video players. Useful for demoing or recording video testing scenarios — the overlay looks like built-in player telemetry.

## Features

- Toggle overlay on/off from the extension popup
- Works on any site with HTML5 `<video>` elements (YouTube, Vimeo, etc.)
- Stays aligned with the video in normal and fullscreen modes
- Drag the overlay anywhere on the video player — position is saved automatically
- Six stat lines:
  - **UID** — unit identifier (configurable)
  - **MATCH** — event/match name (configurable)
  - **BITRATE** — simulated, updates every 2s
  - **FPS** — simulated, updates every 2s
  - **RES** — video resolution (from element when available)
  - **BUFFER** — simulated, updates every 2s

## Install

1. Open `chrome://extensions` in Chrome
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select this folder (`video-stats-overlay/`)
5. After code changes, click the **Reload** button on the extension card
6. Refresh any open YouTube tabs

## Usage

1. Pin the extension icon in the Chrome toolbar
2. Navigate to any page with a video (e.g. YouTube) and start playback
3. A black stats box appears in the top-left corner of the video
4. Click the extension icon to toggle the overlay on or off
5. Click **Open settings** in the popup (or right-click the icon → Options) to change Unit ID and Match name

## Settings

| Field | Default |
|-------|---------|
| Unit ID | `UNIT-7F3A-9B2C-0041` |
| Match name | `BEST Plays of the 2019 NBA Finals` |

Changes apply immediately to open tabs — no refresh needed for UID and match name.

## Test Checklist

- [ ] Load extension and play a YouTube video — overlay appears top-left
- [ ] Enter fullscreen — overlay stays visible and aligned
- [ ] Toggle off in popup — overlay disappears
- [ ] Toggle on — overlay reappears
- [ ] Change Unit ID / Match name in settings — values update on video
- [ ] Test on a non-YouTube HTML5 video page

## Limitations

- Bitrate, FPS, and buffer values are **simulated** — not real stream telemetry
- Pages with multiple visible videos get one overlay per video
- Some sites with heavy shadow DOM may need future site-specific support
