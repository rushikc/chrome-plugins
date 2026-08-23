# chrome-plugins

A monorepo of self-contained Chrome extensions. Each plugin lives in its own folder with its own `manifest.json` and `README.md`.

## Plugins

| Plugin | Folder | Description |
|--------|--------|-------------|
| Video Stats Overlay | [`video-stats-overlay/`](video-stats-overlay/) | Toggleable simulated video QA stats overlay for HTML5 players |

## Loading an Extension (Unpacked)

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select the plugin folder (e.g. `video-stats-overlay/`) — not the repo root
5. The extension icon appears in the toolbar; pin it for quick access

## Adding a New Plugin

1. Create a new folder at the repo root (e.g. `my-plugin/`)
2. Add a `manifest.json`, source files, and a `README.md`
3. Register it in the table above

Each plugin is fully independent — no shared build step required.
