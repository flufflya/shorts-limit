# Shorts Limit

A daily limit for YouTube Shorts. When it is used up, a warning appears before every next short.
Shorts are not hidden, ordinary videos are not touched, nothing leaves the browser.

## Install by hand
1. Open `opera://extensions` (Chrome: `chrome://extensions`, Edge: `edge://extensions`).
2. Turn on Developer mode.
3. Press "Load unpacked" and choose the `extension` folder.
4. Reload YouTube tabs that were already open.

After the code changes, press the reload arrow on the extension's card.

## Develop
- `npm install`, then `npx playwright install chromium` for the browser tests.
- `npm test`: rules and package checks, under a second.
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
