// The rules of the daily limit. Pure functions: state in, new state out; no browser, no clock of their own.
import { DAY_START_HOUR, DEFAULT_SETTINGS, MAX_REPORT_SECONDS, SETTING_RANGES } from "../config.js";

function formatDay(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The day (YYYY-MM-DD, local time) that a moment counts towards, plus `offset` days. */
export function dayKey(now, offset = 0) {
  const d = new Date(now);
  const beforeStart = d.getHours() < DAY_START_HOUR ? 1 : 0;
  return formatDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - beforeStart + offset));
}

export function createState(now) {
  return {
    settings: { ...DEFAULT_SETTINGS },
    configured: false, // the first save applies at once: there is nothing to protect yet
    pending: null, // { changes, fromDay }: looser settings waiting for their day
    day: dayKey(now),
    count: 0,
    seconds: 0,
    lastId: null, // reloading the same short does not count twice
    turnedBack: 0,
  };
}

/** Bring a stored state to today: a new day clears the counters, waiting settings come into force. */
export function refresh(state, now) {
  const day = dayKey(now);
  let next = state;
  if (next.pending && day >= next.pending.fromDay) {
    next = { ...next, settings: { ...next.settings, ...next.pending.changes }, pending: null };
  }
  if (next.day !== day) next = { ...next, day, count: 0, seconds: 0, lastId: null, turnedBack: 0 };
  return next;
}

/** Which limit is used up: "count", "time" or null. */
export function reachedLimit({ settings, count, seconds }) {
  if (settings.maxCount !== null && count >= settings.maxCount) return "count";
  if (settings.maxMinutes !== null && seconds >= settings.maxMinutes * 60) return "time";
  return null;
}

/** Count a short as watched. */
export function countShort(state, id, now) {
  const today = refresh(state, now);
  return id === today.lastId ? today : { ...today, count: today.count + 1, lastId: id };
}

/** A short was opened: count it, or, when a limit is used up, ask for a warning and count nothing yet. */
export function openShort(state, id, now) {
  const today = refresh(state, now);
  const reason = reachedLimit(today);
  return reason ? { state: today, reason } : { state: countShort(today, id, now), reason: null };
}

export function addTime(state, seconds, now) {
  const today = refresh(state, now);
  if (!Number.isFinite(seconds) || seconds <= 0) return today;
  return { ...today, seconds: today.seconds + Math.min(seconds, MAX_REPORT_SECONDS) };
}

export function turnBack(state, now) {
  const today = refresh(state, now);
  return { ...today, turnedBack: today.turnedBack + 1 };
}

/** Is `to` an easier life than `from`? null (no limit) is the loosest limit; a shorter delay is looser. */
export function isLooser(key, from, to) {
  if (key === "delaySeconds") return to < from;
  return (to ?? Infinity) > (from ?? Infinity);
}

/** Throws a RangeError naming the field when a value is not acceptable. */
export function validateSettings(input) {
  const clean = {};
  for (const [key, { min, max }] of Object.entries(SETTING_RANGES)) {
    const value = input[key];
    const off = value === null && key !== "delaySeconds";
    if (!off && !(Number.isInteger(value) && value >= min && value <= max)) throw new RangeError(key);
    clean[key] = value;
  }
  return clean;
}

/** Stricter values work at once, looser ones from the next day. A new save replaces what was waiting. */
export function saveSettings(state, input, now) {
  const today = refresh(state, now);
  const wanted = validateSettings(input);
  if (!today.configured) return { ...today, settings: wanted, configured: true, pending: null };
  const settings = { ...today.settings };
  const changes = {};
  for (const key of Object.keys(wanted)) {
    if (isLooser(key, settings[key], wanted[key])) changes[key] = wanted[key];
    else settings[key] = wanted[key];
  }
  const pending = Object.keys(changes).length ? { changes, fromDay: dayKey(now, 1) } : null;
  return { ...today, settings, pending };
}
