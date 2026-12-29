// Every number the limit rules use. Chosen by us, not taken from YouTube.

/** Settings of a fresh install, until the user saves their own. null = this limit is off. */
export const DEFAULT_SETTINGS = Object.freeze({
  maxCount: 10, // shorts a day
  maxMinutes: 15, // minutes a day
  delaySeconds: 3, // how long "watch anyway" stays locked; an instant button gets clicked by habit
});

/** What the settings form accepts. */
export const SETTING_RANGES = Object.freeze({
  maxCount: { min: 0, max: 999 },
  maxMinutes: { min: 0, max: 1440 },
  delaySeconds: { min: 0, max: 60 },
});

/** The day turns at 4:00 local time, so that scrolling past midnight does not bring a fresh limit. */
export const DAY_START_HOUR = 4;

/** The most one report from a page may add. Pages report every 5 s (REPORT_EVERY_S in content/main.js). */
export const MAX_REPORT_SECONDS = 15;

/** Voluntary donations; nothing in the extension depends on them. The README and store texts carry the same link. */
export const DONATE_URL = "https://www.donationalerts.com/r/flufflya_fox";
