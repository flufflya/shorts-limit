// The only writer of the stored state. Pages and the popup send messages; they are handled one at a time,
// so two open tabs cannot overwrite each other's counts.
import { SITES } from "./config.js";
import {
  addTime, countVideo, createState, openVideo, refresh, saveSettings, turnBack, upgrade,
} from "./model/limits.js";

const STATE_KEY = "state";

/** Message type -> (state, message, now) => { state, reply? }. The reply always carries the new state. */
const HANDLERS = {
  getState: (state, _msg, now) => ({ state: refresh(state, now) }),
  saveSettings: (state, msg, now) => ({ state: saveSettings(state, msg.settings, now) }),
};

/** The same for messages about one site, from its pages. */
const SITE_HANDLERS = {
  openVideo: (state, { site, id }, now) => {
    const { state: next, reason } = openVideo(state, site, id, now);
    return { state: next, reply: { reason } };
  },
  watchAnyway: (state, { site, id }, now) => ({ state: countVideo(state, site, id, now) }),
  turnBack: (state, { site }, now) => ({ state: turnBack(state, site, now) }),
  addTime: (state, { site, seconds }, now) => ({ state: addTime(state, site, seconds, now) }),
};

function handlerFor(msg) {
  if (Object.hasOwn(HANDLERS, msg?.type)) return HANDLERS[msg.type];
  if (Object.hasOwn(SITE_HANDLERS, msg?.type) && SITES.includes(msg.site)) return SITE_HANDLERS[msg.type];
  return null;
}

async function handle(handler, msg) {
  const now = Date.now();
  const stored = (await chrome.storage.local.get(STATE_KEY))[STATE_KEY];
  const { state, reply } = handler(stored ? upgrade(stored, now) : createState(now), msg, now);
  await chrome.storage.local.set({ [STATE_KEY]: state });
  return { ok: true, state, ...reply };
}

let queue = Promise.resolve();

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  const handler = handlerFor(msg);
  if (!handler) return false;
  queue = queue
    .then(() => handle(handler, msg))
    .catch((error) => ({ ok: false, error: error.message }))
    .then(sendResponse);
  return true; // the answer comes later
});
