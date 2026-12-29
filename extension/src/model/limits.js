// The rules of the daily limits. Pure functions: state in, new state out; no browser, no clock of their own.
//
// state = {
//   version, day, configured,
//   settings: { delaySeconds, sites: { youtube: { enabled, maxCount, maxMinutes }, ... } },
//   pending: { settings, fromDay } | null,      what was asked for, while a part of it waits for its day
//   today: { youtube: { count, seconds, lastId, turnedBack }, ... },
// }
import {
  DAY_START_HOUR, DEFAULT_DELAY_SECONDS, DEFAULT_SITE, ENABLED_AT_FIRST, MAX_REPORT_SECONDS, SETTING_RANGES, SITES,
} from "../config.js";

const VERSION = 2;

const forEachSite = (make) => Object.fromEntries(SITES.map((site) => [site, make(site)]));
const freshCounters = () => forEachSite(() => ({ count: 0, seconds: 0, lastId: null, turnedBack: 0 }));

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
    version: VERSION,
    day: dayKey(now),
    configured: false, // the first save applies at once: there is nothing to protect yet
    settings: {
      delaySeconds: DEFAULT_DELAY_SECONDS,
      sites: forEachSite((site) => ({ enabled: ENABLED_AT_FIRST.includes(site), ...DEFAULT_SITE })),
    },
    pending: null,
    today: freshCounters(),
  };
}

/** Version 0.1 knew only YouTube and kept its numbers at the top level. Nothing the user set or used up is lost. */
export function upgrade(stored, now) {
  if (stored.version === VERSION) return stored;
  const fresh = createState(now);
  const convert = ({ delaySeconds, maxCount, maxMinutes }) => ({
    delaySeconds,
    sites: { ...fresh.settings.sites, youtube: { enabled: true, maxCount, maxMinutes } },
  });
  const { day, configured, settings, pending, count, seconds, lastId, turnedBack } = stored;
  return {
    ...fresh,
    day,
    configured,
    settings: convert(settings),
    pending: pending && { settings: convert({ ...settings, ...pending.changes }), fromDay: pending.fromDay },
    today: { ...fresh.today, youtube: { count, seconds, lastId, turnedBack } },
  };
}

/** Bring a stored state to today: a new day clears the counters, waiting settings come into force. */
export function refresh(state, now) {
  const day = dayKey(now);
  let next = state;
  if (next.pending && day >= next.pending.fromDay) next = { ...next, settings: next.pending.settings, pending: null };
  if (next.day !== day) next = { ...next, day, today: freshCounters() };
  return next;
}

/** Which limit of the site is used up: "count", "time" or null. */
export function reachedLimit(state, site) {
  const { enabled, maxCount, maxMinutes } = state.settings.sites[site];
  const { count, seconds } = state.today[site];
  if (!enabled) return null;
  if (maxCount !== null && count >= maxCount) return "count";
  if (maxMinutes !== null && seconds >= maxMinutes * 60) return "time";
  return null;
}

/** Change the site's counters of today. A site that is switched off is not watched at all. */
function updateToday(state, site, now, change) {
  const next = refresh(state, now);
  if (!next.settings.sites[site].enabled) return next;
  const counters = next.today[site];
  return { ...next, today: { ...next.today, [site]: { ...counters, ...change(counters) } } };
}

/** Count a video as watched. Reloading the same one does not count twice. */
export function countVideo(state, site, id, now) {
  return updateToday(state, site, now, ({ count, lastId }) => (id === lastId ? {} : { count: count + 1, lastId: id }));
}

/** A video was opened: count it, or, when a limit is used up, ask for a warning and count nothing yet. */
export function openVideo(state, site, id, now) {
  const current = refresh(state, now);
  const reason = reachedLimit(current, site);
  return { state: reason ? current : countVideo(current, site, id, now), reason };
}

export function addTime(state, site, seconds, now) {
  const valid = Number.isFinite(seconds) && seconds > 0;
  return updateToday(state, site, now, (today) =>
    valid ? { seconds: today.seconds + Math.min(seconds, MAX_REPORT_SECONDS) } : {},
  );
}

export function turnBack(state, site, now) {
  return updateToday(state, site, now, ({ turnedBack }) => ({ turnedBack: turnedBack + 1 }));
}

/** A clean copy of the settings; throws a RangeError naming the field when a value is not acceptable. */
export function validateSettings(input) {
  const number = (key, value, canBeOff) => {
    const { min, max } = SETTING_RANGES[key];
    const fine = (canBeOff && value === null) || (Number.isInteger(value) && value >= min && value <= max);
    if (!fine) throw new RangeError(key);
    return value;
  };
  return {
    delaySeconds: number("delaySeconds", input.delaySeconds, false),
    sites: forEachSite((site) => {
      const { enabled, maxCount, maxMinutes } = input.sites[site];
      if (typeof enabled !== "boolean") throw new RangeError("enabled");
      return {
        enabled,
        maxCount: number("maxCount", maxCount, true),
        maxMinutes: number("maxMinutes", maxMinutes, true),
      };
    }),
  };
}

/** What of the wanted settings may work right now: each value the stricter of the two. */
function strictest(current, wanted) {
  const lower = (a, b) => (a === null ? b : b === null ? a : Math.min(a, b));
  return {
    delaySeconds: Math.max(current.delaySeconds, wanted.delaySeconds),
    sites: forEachSite((site) => {
      const [now, next] = [current.sites[site], wanted.sites[site]];
      if (!now.enabled) return next; // any limit is stricter than none
      return {
        enabled: true,
        maxCount: lower(now.maxCount, next.maxCount),
        maxMinutes: lower(now.maxMinutes, next.maxMinutes),
      };
    }),
  };
}

function sameSettings(a, b) {
  const list = ({ delaySeconds, sites }) => [
    delaySeconds, ...SITES.flatMap((site) => [sites[site].enabled, sites[site].maxCount, sites[site].maxMinutes]),
  ];
  const other = list(b);
  return list(a).every((value, i) => value === other[i]);
}

/** Stricter values work at once, looser ones from the next day. A new save replaces what was waiting. */
export function saveSettings(state, input, now) {
  const current = refresh(state, now);
  const wanted = validateSettings(input);
  if (!current.configured) return { ...current, settings: wanted, configured: true, pending: null };
  const settings = strictest(current.settings, wanted);
  const pending = sameSettings(settings, wanted) ? null : { settings: wanted, fromDay: dayKey(now, 1) };
  return { ...current, settings, pending };
}
