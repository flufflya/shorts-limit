// Watches which short is on screen, reports it and the time spent, and shows the warning when told to.
(() => {
  const CHECK_EVERY_MS = 200; // YouTube changes the address without loading a page; reading it is almost free
  const REPORT_EVERY_S = 5; // at most this much time is lost when a tab is closed
  const LONGEST_STEP_S = 2; // a longer gap between checks means the computer slept or the tab was frozen

  const { page, Overlay } = ShortsLimit;
  const overlay = new Overlay();
  const t = (key, ...args) => chrome.i18n.getMessage(key, args.map(String));

  let current = null;
  let unreported = 0;
  let lastCheck = performance.now();

  async function send(type, data = {}) {
    // After the extension is updated or removed, the old script in an open tab has nobody to talk to.
    if (!chrome.runtime?.id) return stop();
    try {
      return await chrome.runtime.sendMessage({ type, ...data });
    } catch (error) {
      console.warn("Shorts Limit:", error);
    }
  }

  function reportTime() {
    if (unreported > 0) send("addTime", { seconds: unreported });
    unreported = 0;
  }

  async function opened(id) {
    const answer = await send("openShort", { id });
    if (!answer?.ok || !answer.reason || id !== current) return;
    const { settings, count, seconds } = answer.state;
    overlay.show({
      title: t("warnTitle"),
      text:
        answer.reason === "count"
          ? t("warnCount", count, settings.maxCount)
          : t("warnTime", Math.floor(seconds / 60), settings.maxMinutes),
      leaveLabel: t("warnLeave"),
      stayLabel: t("warnStay"),
      delaySeconds: settings.delaySeconds,
      onLeave: async () => {
        await send("turnBack");
        page.goHome();
      },
      onStay: () => send("watchAnyway", { id }),
    });
  }

  function check() {
    const now = performance.now();
    const step = Math.min((now - lastCheck) / 1000, LONGEST_STEP_S);
    lastCheck = now;

    const id = page.shortId(location.pathname);
    if (id !== current) {
      reportTime();
      current = id;
      overlay.close();
      if (id) opened(id);
      return;
    }
    if (!id || overlay.isOpen || document.hidden || !page.isPlaying()) return;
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
