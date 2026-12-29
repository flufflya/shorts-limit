// Every number the limit rules use. Chosen by us, not taken from the sites.

/** The sites with a limit of their own, in the order the popup shows them. content/sites.js knows their pages. */
export const SITES = Object.freeze(["youtube", "instagram", "tiktok"]);

/** Settings of a fresh install, until the user saves their own. A limit of null is off. */
export const DEFAULT_DELAY_SECONDS = 3; // how long "watch anyway" stays locked; an instant button gets clicked by habit
export const DEFAULT_SITE = Object.freeze({
  maxCount: 10, // videos a day
  maxMinutes: 15, // minutes a day
});
export const ENABLED_AT_FIRST = Object.freeze(["youtube"]);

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
