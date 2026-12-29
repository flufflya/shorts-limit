// The warning over a video. A modal <dialog> sits above everything, even a site's full screen, and makes the
// page behind it unreachable; the shadow root keeps the site's styles out.
globalThis.ShortsLimit = globalThis.ShortsLimit ?? {};

ShortsLimit.Overlay = class {
  static CSS = `
    dialog { border: 0; padding: 32px; border-radius: 20px; width: min(420px, 86vw); box-sizing: border-box;
      background: #17181c; color: #f4f4f5; font: 16px/1.5 system-ui, sans-serif; text-align: center; }
    dialog::backdrop { background: rgb(8 8 10 / .94); }
    h1 { margin: 0 0 8px; font-size: 24px; line-height: 1.25; }
    p { margin: 0 0 24px; color: #b6b8c0; }
    button { display: block; width: 100%; padding: 13px; border: 0; border-radius: 12px; font: inherit; cursor: pointer; }
    button:focus-visible { outline: 3px solid #8ab4ff; outline-offset: 2px; }
    .leave { background: #f4f4f5; color: #17181c; font-weight: 600; }
    .stay { margin-top: 10px; background: none; color: #b6b8c0; }
    .stay:disabled { opacity: .55; cursor: default; }`;

  /** Keys that would scroll the feed behind the warning. Tab, Enter, Space and Escape keep working in it. */
  static FEED_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"]);

  /** Feeds also load the next videos; only the one on screen, the nearest to its middle, may play again. */
  static onScreen(videos) {
    const distance = (video) => {
      const { top, bottom } = video.getBoundingClientRect();
      return Math.abs((top + bottom - innerHeight) / 2);
    };
    return [...videos].filter((v) => v.isConnected).sort((a, b) => distance(a) - distance(b))[0];
  }

  #host = null;
  #timer = null;
  #paused = new Set();

  constructor() {
    // The page script sees none of these while the warning is up.
    for (const type of ["keydown", "keyup", "keypress", "wheel", "touchmove"]) {
      window.addEventListener(type, (event) => this.#guard(event), { capture: true, passive: false });
    }
    // Sites start the video when they get round to it, often after the warning appears.
    document.addEventListener("play", (event) => this.isOpen && this.#pause(event.target), true);
  }

  get isOpen() {
    return this.#host !== null;
  }

  show({ title, text, leaveLabel, stayLabel, delaySeconds, onLeave, onStay }) {
    this.close();
    this.#host = document.createElement("shorts-limit-warning");
    const root = this.#host.attachShadow({ mode: "open" });
    const style = new CSSStyleSheet(); // a <style> element could be refused by a site's security policy
    style.replaceSync(ShortsLimit.Overlay.CSS);
    root.adoptedStyleSheets = [style];
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-labelledby", "title");
    const add = (tag, className, content) => {
      const el = document.createElement(tag);
      el.className = className;
      el.textContent = content;
      dialog.append(el);
      return el;
    };
    add("h1", "title", title).id = "title";
    add("p", "text", text);
    const leave = add("button", "leave", leaveLabel);
    const stay = add("button", "stay", stayLabel);
    root.append(dialog);
    document.documentElement.append(this.#host);

    leave.addEventListener("click", onLeave);
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      onLeave();
    });
    stay.addEventListener("click", () => {
      const video = ShortsLimit.Overlay.onScreen(this.#paused);
      this.close();
      video?.play().catch(() => {});
      onStay();
    });
    this.#lock(stay, stayLabel, delaySeconds);
    dialog.showModal();
    leave.focus();
    document.querySelectorAll("video").forEach((video) => !video.paused && this.#pause(video));
  }

  close() {
    clearInterval(this.#timer);
    this.#host?.remove();
    this.#host = null;
    this.#paused.clear();
  }

  #lock(button, label, seconds) {
    let left = seconds;
    const draw = () => {
      button.disabled = left > 0;
      button.textContent = left > 0 ? `${label} (${left})` : label;
      if (left <= 0) clearInterval(this.#timer);
      left -= 1;
    };
    this.#timer = setInterval(draw, 1000);
    draw();
  }

  #pause(video) {
    if (!(video instanceof HTMLMediaElement)) return;
    this.#paused.add(video);
    video.pause();
  }

  #guard(event) {
    if (!this.isOpen) return;
    event.stopImmediatePropagation();
    const scrolls = event.type === "wheel" || event.type === "touchmove";
    if ((scrolls || ShortsLimit.Overlay.FEED_KEYS.has(event.key)) && event.cancelable) event.preventDefault();
  }
};
