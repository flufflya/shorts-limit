// The real extension in a real Chromium, on a stand-in for YouTube: same addresses, no network, no surprises.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { DONATE_URL } from "../../extension/src/config.js";

const EXTENSION = fileURLToPath(new URL("../../extension", import.meta.url));
const FAKE_YOUTUBE = `<!doctype html><title>fake</title><canvas></canvas><video muted autoplay></video><script>
  const c = document.querySelector("canvas").getContext("2d");
  setInterval(() => { c.fillStyle = "hsl(" + Date.now() / 20 % 360 + " 80% 50%)"; c.fillRect(0, 0, 300, 150); }, 40);
  document.querySelector("video").srcObject = c.canvas.captureStream();
  let n = 0;
  window.swipe = () => { history.pushState({}, "", "/shorts/next" + ++n); document.querySelector("video").play(); };
  addEventListener("keydown", (e) => e.key === "ArrowDown" && swipe());
</script>`;

let context, worker, page;

before(async () => {
  context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    locale: "en-US",
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, "--lang=en-US"],
  });
  await context.route("https://www.youtube.com/**", (r) => r.fulfill({ contentType: "text/html", body: FAKE_YOUTUBE }));
  worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
});
after(() => context?.close());
beforeEach(async () => {
  await page?.close();
  await worker.evaluate(() => chrome.storage.local.clear());
  page = await context.newPage();
});

const warning = () => page.locator("shorts-limit-warning dialog");
const playing = () => page.evaluate(() => !document.querySelector("video").paused);
const state = () => worker.evaluate(async () => (await chrome.storage.local.get("state")).state);
const openShort = (id) => page.goto(`https://www.youtube.com/shorts/${id}`);

async function until(check, what) {
  const deadline = Date.now() + 5000;
  while (!(await check())) {
    if (Date.now() > deadline) assert.fail(`waited 5 s for: ${what}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

async function save(settings) {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup/popup.html`);
  await popup.waitForFunction(() => document.querySelector("#delaySeconds").value !== "");
  for (const [key, value] of Object.entries(settings)) {
    if (key !== "delaySeconds") await popup.locator(`#${key}On`).setChecked(value !== null);
    if (value !== null) await popup.locator(`#${key}`).fill(String(value));
  }
  const before = await popup.locator("#note").textContent();
  await popup.locator("button").click();
  await popup.waitForFunction((old) => document.querySelector("#note").textContent !== old, before);
  const note = await popup.locator("#note").textContent();
  await popup.close();
  return note;
}

test("swiping past the limit brings the warning, stops the video, and blocks the feed keys", async () => {
  await save({ maxCount: 2, maxMinutes: null, delaySeconds: 1 });
  await openShort("first");
  await until(async () => (await state())?.count === 1, "first short counted");
  await page.keyboard.press("ArrowDown");
  await until(async () => (await state()).count === 2, "second short counted");
  assert.equal(await warning().count(), 0);

  await page.keyboard.press("ArrowDown");
  await warning().waitFor();
  await until(async () => !(await playing()), "video stopped");
  const address = page.url();
  await page.keyboard.press("ArrowDown");
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(page.url(), address);
  assert.equal(await warning().count(), 1);

  const stay = warning().locator(".stay");
  assert.equal(await stay.isDisabled(), true);
  await stay.click(); // Playwright waits until the delay is over
  await until(playing, "video plays again");
  assert.equal(await warning().count(), 0);
  await until(async () => (await state()).count === 3, "watched anyway is counted");

  await page.keyboard.press("ArrowDown");
  await warning().waitFor(); // before every next one, not just once
});

test("a video that starts late is stopped too", async () => {
  await save({ maxCount: 0, maxMinutes: null, delaySeconds: 0 });
  await openShort("late");
  await warning().waitFor();
  await page.evaluate(() => document.querySelector("video").play().catch(() => {}));
  await until(async () => !(await playing()), "video stopped");
});

test("leaving by button or Escape goes home and is remembered", async () => {
  await save({ maxCount: 0, maxMinutes: null, delaySeconds: 3 });
  await openShort("a");
  await warning().locator(".leave").click();
  await page.waitForURL("https://www.youtube.com/");
  await openShort("b");
  await warning().waitFor();
  await page.keyboard.press("Escape");
  await page.waitForURL("https://www.youtube.com/");
  assert.equal((await state()).turnedBack, 2);
  assert.equal((await state()).count, 0);
});

test("time is counted while a short plays, and the time limit warns", async () => {
  await save({ maxCount: null, maxMinutes: 1, delaySeconds: 0 });
  await openShort("a");
  await until(playing, "video plays");
  await new Promise((r) => setTimeout(r, 2000));
  await page.evaluate(() => swipe());
  await until(async () => (await state()).seconds > 1, "time reported");
  assert.ok((await state()).seconds < 4);
  await worker.evaluate(async () => {
    const { state } = await chrome.storage.local.get("state");
    await chrome.storage.local.set({ state: { ...state, seconds: 60 } });
  });
  await page.evaluate(() => swipe());
  await warning().waitFor();
  assert.match(await warning().locator(".text").textContent(), /Minutes/);
});

test("ordinary pages are left alone", async () => {
  await save({ maxCount: 0, maxMinutes: 0, delaySeconds: 0 });
  await page.goto("https://www.youtube.com/watch?v=abc");
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(await warning().count(), 0);
  assert.equal((await state()).seconds, 0);
});

test("in the popup a raise waits for tomorrow", async () => {
  await save({ maxCount: 5, maxMinutes: 10, delaySeconds: 3 });
  assert.match(await save({ maxCount: 50 }), /next day/);
  assert.equal((await state()).settings.maxCount, 5);
  assert.equal((await state()).pending.changes.maxCount, 50);
});

test("the popup links to the donation page in a new tab", async () => {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup/popup.html`);
  const link = popup.getByRole("link", { name: "Support the author" });
  assert.equal(await link.getAttribute("href"), DONATE_URL);
  assert.equal(await link.getAttribute("target"), "_blank");
  await popup.close();
});
