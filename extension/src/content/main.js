// Watches which video of the feed is on screen, reports it and the time spent, and shows the warning when told to.
(() => {
  const CHECK_EVERY_MS = 200; // the sites swipe without loading a page; looking is almost free
  const REPORT_EVERY_S = 5; // at most this much time is lost when a tab is closed
  const LONGEST_STEP_S = 2; // a longer gap between checks means the computer slept or the tab was frozen

  const site = ShortsLimit.sites[location.hostname];
  if (!site) return;
  const overlay = new ShortsLimit.Overlay();
  const t = (key, ...args) => chrome.i18n.getMessage(key, args.map(String));

  let current = null;
  let unreported = 0;
  let lastCheck = performance.now();

  async function send(type, data = {}) {
    // After the extension is updated or removed, the old script in an open tab has nobody to talk to.
    if (!chrome.runtime?.id) return stop();
    try {
      return await chrome.runtime.sendMessage({ type, site: site.name, ...data });
    } catch (error) {
      console.warn("Shorts Limit:", error);
    }
  }

  function reportTime() {
    if (unreported > 0) send("addTime", { seconds: unreported });
    unreported = 0;
  }

  async function opened(id) {
    const answer = await send("openVideo", { id });
    if (!answer?.ok || !answer.reason || id !== current) return;
    const { settings, today } = answer.state;
    const { maxCount, maxMinutes } = settings.sites[site.name];
    const { count, seconds } = today[site.name];
    overlay.show({
      title: t(`warnTitle_${site.name}`),
      text:
        answer.reason === "count"
          ? t("warnCount", count, maxCount)
          : t("warnTime", Math.floor(seconds / 60), maxMinutes),
      leaveLabel: t(`warnLeave_${site.name}`),
      stayLabel: t("warnStay"),
      delaySeconds: settings.delaySeconds,
      onLeave: async () => {
        await send("turnBack");
        site.leave();
      },
      onStay: () => send("watchAnyway", { id }),
    });
  }

  const isPlaying = () => [...document.querySelectorAll("video")].some((v) => !v.paused && !v.ended);

  function check() {
    const now = performance.now();
    const step = Math.min((now - lastCheck) / 1000, LONGEST_STEP_S);
    lastCheck = now;

    const id = site.currentVideo();
    if (id !== current) {
      reportTime();
      current = id;
      overlay.close();
      if (id) opened(id);
      return;
    }
    if (!id || overlay.isOpen || document.hidden || !isPlaying()) return;
    unreported += step;
    if (unreported >= REPORT_EVERY_S) reportTime();
  }

  const timer = setInterval(check, CHECK_EVERY_MS);
  function stop() {
    clearInterval(timer);
    overlay.close();
  }
  window.addEventListener("pagehide", reportTime);
  check();
})();
