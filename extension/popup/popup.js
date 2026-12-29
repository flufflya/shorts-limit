import { DONATE_URL, SETTING_RANGES, SITES } from "../src/config.js";

const $ = (id) => document.getElementById(id);
const t = (key, ...args) => chrome.i18n.getMessage(key, args.map(String));
const LIMITS = ["maxCount", "maxMinutes"];

function translate(root) {
  root.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
}

/** One site's block: its switch, today's numbers and its limits. */
class SiteBlock {
  constructor(site) {
    this.root = $("site").content.firstElementChild.cloneNode(true);
    this.root.dataset.site = site;
    translate(this.root);
    this.find(".name").textContent = t(`site_${site}`);
    this.find(".enabled").addEventListener("change", () => this.#sync());
    for (const key of LIMITS) {
      Object.assign(this.find(`.${key}`), SETTING_RANGES[key]);
      this.find(`.${key}On`).addEventListener("change", () => this.#sync());
    }
  }

  find(selector) {
    return this.root.querySelector(selector);
  }

  /** wanted: what the form shows; active: what works today (they differ while a change waits for tomorrow). */
  show(wanted, active, { count, seconds }) {
    this.find(".enabled").checked = wanted.enabled;
    for (const key of LIMITS) {
      this.find(`.${key}On`).checked = wanted[key] !== null;
      this.find(`.${key}`).value = wanted[key] ?? "";
    }
    const outOf = (used, max) => (max === null ? used : t("popupOutOf", used, max));
    this.find(".today").textContent = active.enabled
      ? t("popupToday", outOf(count, active.maxCount), outOf(Math.floor(seconds / 60), active.maxMinutes))
      : "";
    this.#sync();
  }

  read() {
    const value = (key) => (this.find(`.${key}On`).checked ? this.find(`.${key}`).valueAsNumber : null);
    const enabled = this.find(".enabled").checked;
    return { enabled, ...Object.fromEntries(LIMITS.map((key) => [key, value(key)])) };
  }

  /** Hide the limits of a site that is off; a field that is not used must not stop the form with its value. */
  #sync() {
    const enabled = this.find(".enabled").checked;
    this.find(".limits").hidden = !enabled;
    for (const key of LIMITS) {
      const field = this.find(`.${key}`);
      field.disabled = !enabled || !this.find(`.${key}On`).checked;
      if (!enabled && !field.checkValidity()) field.value = field.defaultValue;
    }
  }
}

const blocks = Object.fromEntries(SITES.map((site) => [site, new SiteBlock(site)]));

async function ask(type, data = {}) {
  const answer = await chrome.runtime.sendMessage({ type, ...data });
  if (!answer?.ok) throw new Error(answer?.error ?? "no answer");
  return answer.state;
}

function note({ configured, pending }, saved) {
  if (pending) return t("notePending");
  if (saved) return t("noteSaved");
  return t(configured ? "noteRule" : "noteFirst");
}

function show(state, saved = false) {
  const wanted = state.pending?.settings ?? state.settings;
  for (const site of SITES) blocks[site].show(wanted.sites[site], state.settings.sites[site], state.today[site]);
  $("delaySeconds").value = wanted.delaySeconds;
  $("note").textContent = note(state, saved);
}

function readForm() {
  return {
    delaySeconds: $("delaySeconds").valueAsNumber,
    sites: Object.fromEntries(SITES.map((site) => [site, blocks[site].read()])),
  };
}

const showError = () => ($("note").textContent = t("noteError"));

document.documentElement.lang = chrome.i18n.getUILanguage();
translate(document);
$("donate").href = DONATE_URL;
$("sites").append(...SITES.map((site) => blocks[site].root));
Object.assign($("delaySeconds"), SETTING_RANGES.delaySeconds);
$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  ask("saveSettings", { settings: readForm() }).then((state) => show(state, true), showError);
});
ask("getState").then((state) => show(state), showError);
