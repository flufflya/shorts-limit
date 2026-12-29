# Shorts, Reels & TikTok Limit

[Русский](README.ru.md)

![The warning](docs/store/warning-en.png)

Your own daily limit for YouTube Shorts, Instagram Reels and TikTok: videos, minutes, or both, separately for each site.
When it is used up, a warning appears before every next video. Nothing is hidden, ordinary videos are not touched,
nothing leaves the browser.

At first only YouTube is on. Click the extension's icon to choose the sites and their limits.

## Install
**[Download shorts-limit.zip](https://github.com/flufflya/shorts-limit/releases/latest/download/shorts-limit.zip)**

1. Right-click the zip, "Extract all". Keep the folder where it will stay: the browser runs the extension from it.
2. Open `opera://extensions` (Chrome: `chrome://extensions`, Edge: `edge://extensions`) and turn on Developer mode.
3. Press "Load unpacked" and choose the `shorts-limit` folder, the one with `manifest.json` right inside.
4. Reload the tabs of YouTube, Instagram and TikTok that were already open.

"Manifest file is missing" means that a folder above or below the right one was chosen. In a clone of this repository the
right folder is `extension`.

It does not update itself: for a new version replace the folder and press the reload arrow on the extension's card.

## Develop
- `npm install`, then `npx playwright install chromium` for the browser tests.
- `npm test`: rules and package checks, under a second.
- `npm run pack`: the zip for GitHub and the stores, from the last commit, into `dist/`.
- `npm run screenshots`, `npm run icons`: redraw the pictures.
- `npm run test:e2e`: the extension in Chromium on stand-ins for the sites, about 15 s.

| Where | What |
|---|---|
| `extension/src/config.js` | defaults and every number of the rules |
| `extension/src/model/limits.js` | the rules, pure functions |
| `extension/src/worker.js` | the only writer of the stored state |
| `extension/src/content/` | what we know of each site's pages, the warning, the watcher |
| `extension/popup/` | today's numbers and settings |

## Known limits
- Each browser and profile counts separately. It does not work in the phone apps.
- Counted: YouTube `/shorts`, Instagram `/reels` and `/reel`, TikTok's feeds and opened videos. Not counted: previews,
  videos inside Instagram's main feed, stories, and a short opened as an ordinary `/watch` video.
- Anyone can switch an extension off: this is a brake, not a lock.

## Support
The extension is free and stays free. If it gave you some hours back: https://www.donationalerts.com/r/flufflya_fox

[Privacy](PRIVACY.md) · [MIT license](LICENSE)
