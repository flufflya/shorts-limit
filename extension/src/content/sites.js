// What we know about the pages of each site. When a site changes, this is the file to fix.
// Content scripts cannot be ES modules, so the parts share one object in the extension's isolated world.
globalThis.ShortsLimit = globalThis.ShortsLimit ?? {};

(() => {
  /** A site whose address names the video on screen, also while the feed is swiped. */
  class Site {
    /** name: as in SITES of config.js; pattern: its first group is the video's id; exit: where "leave" goes. */
    constructor({ name, pattern, exit }) {
      Object.assign(this, { name, pattern, exit });
    }

    idFromPath(pathname) {
      return this.pattern.exec(pathname)?.[1] ?? null;
    }

    /** The id of the video on screen, or null when the page is not showing the feed. */
    currentVideo() {
      return this.idFromPath(location.pathname);
    }

    leave() {
      location.assign(this.exit);
    }
  }

  /** TikTok's feed keeps one address for all videos, so there the card in the middle of the screen counts. */
  class TikTok extends Site {
    static CARD = 'article[data-e2e="recommend-list-item-container"]';

    currentVideo() {
      return super.currentVideo() ?? this.#cardInTheMiddle();
    }

    #cardInTheMiddle() {
      const middle = innerHeight / 2;
      for (const card of document.querySelectorAll(TikTok.CARD)) {
        const { top, bottom } = card.getBoundingClientRect();
        // Cards are numbered from 0 on every load; the time of the load keeps the numbers of two loads apart.
        if (top <= middle && middle < bottom) {
          return `${location.pathname}#${card.dataset.scrollIndex}@${Math.round(performance.timeOrigin)}`;
        }
      }
      return null;
    }
  }

  const youtube = new Site({ name: "youtube", pattern: /^\/shorts\/([\w-]+)/, exit: "/" });
  // /reels/<id>/ in the feed, /reel/<id>/ by link, /<user>/reel/<id>/ from a profile; /reels/audio/ is a list.
  const instagram = new Site({
    name: "instagram",
    pattern: /^\/(?:[^/]+\/)?reels?\/(?!audio(?:\/|$))([\w-]+)/,
    exit: "/",
  });
  // TikTok's home page is the feed itself, so leaving it means an empty page.
  const tiktok = new TikTok({ name: "tiktok", pattern: /^\/@[^/]*\/(?:video|photo)\/(\d+)/, exit: "about:blank" });

  ShortsLimit.sites = {
    "www.youtube.com": youtube,
    "m.youtube.com": youtube,
    "www.instagram.com": instagram,
    "www.tiktok.com": tiktok,
  };
})();
