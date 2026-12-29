// The only writer of the stored state. Pages and the popup send messages; they are handled one at a time,
// so two YouTube tabs cannot overwrite each other's counts.
import { addTime, countShort, createState, openShort, refresh, saveSettings, turnBack } from "./model/limits.js";

const STATE_KEY = "state";

/** Message type -> (state, message, now) => { state, reply? }. The reply always carries the new state. */
const HANDLERS = {
  getState: (state, _msg, now) => ({ state: refresh(state, now) }),
  openShort: (state, msg, now) => {
    const { state: next, reason } = openShort(state, msg.id, now);
    return { state: next, reply: { reason } };
  },
  watchAnyway: (state, msg, now) => ({ state: countShort(state, msg.id, now) }),
  turnBack: (state, _msg, now) => ({ state: turnBack(state, now) }),
  addTime: (state, msg, now) => ({ state: addTime(state, msg.seconds, now) }),
  saveSettings: (state, msg, now) => ({ state: saveSettings(state, msg.settings, now) }),
};

async function handle(msg) {
  const now = Date.now();
  const stored = (await chrome.storage.local.get(STATE_KEY))[STATE_KEY];
  const { state, reply } = HANDLERS[msg.type](stored ?? createState(now), msg, now);
  await chrome.storage.local.set({ [STATE_KEY]: state });
  return { ok: true, state, ...reply };
}

let queue = Promise.resolve();

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!Object.hasOwn(HANDLERS, msg?.type)) return false;
  queue = queue
    .then(() => handle(msg))
    .catch((error) => ({ ok: false, error: error.message }))
    .then(sendResponse);
  return true; // the answer comes later
});
