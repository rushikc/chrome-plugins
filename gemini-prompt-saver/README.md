# Gemini Prompt Saver

Save, organize, and insert reusable prompts into [Gemini](https://gemini.google.com/) from an in-page floating panel. Copy the current conversation as Markdown.

## Features

- Floating button (bottom-right) on Gemini — opens a side panel that pushes the page
- Create, edit, delete, favorite, and tag prompts
- Search and sort (recent, created, A–Z, most used, last used, favorites first)
- **One-click insert** from a prompt card (append or replace) — no second screen
- Multiline-safe Quill insert (`insertText` / `insertParagraph` + DOM fallback)
- Copy the active Gemini chat to the clipboard as Markdown
- Import / export prompts as JSON (Options page)

## Load unpacked

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. **Load unpacked** → select this folder (`gemini-prompt-saver/`)
4. Open [gemini.google.com](https://gemini.google.com/) — the floating button appears automatically

## Usage

| Action | How |
|--------|-----|
| Open panel | Click the floating button (bottom-right), or the toolbar icon |
| Copy prompt | Click a prompt card (or the ⧉ icon) |
| Insert | Card → **↵** icon (always appends into Gemini) |
| Edit / favorite / delete | Hover a card → use the icons |
| New prompt | Panel → **+ New** |
| Copy chat | Round button above the prompts FAB (Markdown → clipboard) |
| Import / export | Panel footer → Options |

## Permissions

- `storage` — prompts and settings
- Host access to `gemini.google.com` / `bard.google.com` — in-page UI, insert, and chat export

## Structure

```
gemini-prompt-saver/
├── manifest.json
├── background.js
├── shared/storage.js
├── content/
│   ├── content.js
│   ├── panel.js
│   ├── panel.css
│   ├── host.css
│   └── adapters/gemini.js
├── options/
└── icons/
```
