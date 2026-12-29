# Shorts Limit

[Русский](README.ru.md)

![The warning](docs/store/warning-en.png)

A daily limit for YouTube Shorts. When it is used up, a warning appears before every next short.
Shorts are not hidden, ordinary videos are not touched, nothing leaves the browser.

## Install by hand
0. Download `shorts-limit-<version>.zip` from the Releases page and unpack it, or clone this repository.
1. Open `opera://extensions` (Chrome: `chrome://extensions`, Edge: `edge://extensions`).
2. Turn on Developer mode.
3. Press "Load unpacked" and choose the unpacked folder (in a clone: `extension`).
4. Reload YouTube tabs that were already open.

It does not update itself: for a new version replace the folder and press the reload arrow on the extension's card.

## Develop
- `npm install`, then `npx playwright install chromium` for the browser tests.
- `npm test`: rules and package checks, under a second.
- `npm run pack`: the zip for GitHub and the stores, from the last commit, into `dist/`.
- `npm run screenshots`, `npm run icons`: redraw the pictures.
- `npm run test:e2e`: the extension in Chromium on a stand-in for YouTube, about 10 s.

| Where | What |
|---|---|
| `extension/src/config.js` | defaults and every number of the rules |
| `extension/src/model/limits.js` | the rules, pure functions |
| `extension/src/worker.js` | the only writer of the stored state |
| `extension/src/content/` | YouTube's page, the warning, the watcher |
| `extension/popup/` | today's numbers and settings |

## Known limits
- Each browser and profile counts separately. It does not work in the phone's YouTube app.
- Previews that play on the home page, and a short opened as an ordinary `/watch` video, are not counted.
- Anyone can switch an extension off: this is a brake, not a lock.

## Support
The extension is free and stays free. If it gave you some hours back: https://www.donationalerts.com/r/flufflya_fox

[Privacy](PRIVACY.md) · [MIT license](LICENSE)
