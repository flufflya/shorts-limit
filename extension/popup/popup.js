import { DONATE_URL, SETTING_RANGES } from "../src/config.js";

const $ = (id) => document.getElementById(id);
const t = (key, ...args) => chrome.i18n.getMessage(key, args.map(String));
const LIMITS = ["maxCount", "maxMinutes"]; // these can be switched off; the delay cannot

async function ask(type, data = {}) {
  const answer = await chrome.runtime.sendMessage({ type, ...data });
  if (!answer?.ok) throw new Error(answer?.error ?? "no answer");
  return answer.state;
}

function showToday({ settings, count, seconds, turnedBack }) {
  const outOf = (used, max) => (max === null ? String(used) : t("popupOutOf", used, max));
  $("count").textContent = outOf(count, settings.maxCount);
  $("minutes").textContent = outOf(Math.floor(seconds / 60), settings.maxMinutes);
  $("turnedBack").textContent = turnedBack;
}

/** The form shows what was asked for last, including values that wait for tomorrow. */
function fillForm({ settings, pending }) {
  const wanted = { ...settings, ...pending?.changes };
  for (const [key, { min, max }] of Object.entries(SETTING_RANGES)) {
    Object.assign($(key), { min, max, value: wanted[key] ?? "" });
  }
  for (const key of LIMITS) {
    $(`${key}On`).checked = wanted[key] !== null;
    $(key).disabled = wanted[key] === null;
  }
}

function note({ configured, pending }, saved = false) {
  if (pending) return t("notePending");
  if (saved) return t("noteSaved");
  return t(configured ? "noteRule" : "noteFirst");
}

function show(state, saved) {
  showToday(state);
  fillForm(state);
  $("note").textContent = note(state, saved);
}

function readForm() {
  const settings = {};
  for (const key of Object.keys(SETTING_RANGES)) settings[key] = $(key).disabled ? null : $(key).valueAsNumber;
  return settings;
}

const showError = () => ($("note").textContent = t("noteError"));

document.documentElement.lang = chrome.i18n.getUILanguage();
document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
$("donate").href = DONATE_URL;
for (const key of LIMITS) {
  $(`${key}On`).addEventListener("change", (event) => {
    $(key).disabled = !event.target.checked;
    if (event.target.checked) $(key).focus();
  });
}
$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  ask("saveSettings", { settings: readForm() }).then((state) => show(state, true), showError);
});
ask("getState").then(show, showError);
