// What we know about YouTube's page. When YouTube changes, this is the file to fix.
// Content scripts cannot be ES modules, so the parts share one object in the extension's isolated world.
globalThis.ShortsLimit = globalThis.ShortsLimit ?? {};

ShortsLimit.page = {
  HOME: "/",

  /** The id of the short in a path like /shorts/abc123, or null. */
  shortId(pathname) {
    return /^\/shorts\/([\w-]+)/.exec(pathname)?.[1] ?? null;
  },

  isPlaying() {
    return [...document.querySelectorAll("video")].some((v) => !v.paused && !v.ended);
  },

  goHome() {
    location.assign(ShortsLimit.page.HOME);
  },
};
