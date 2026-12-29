// The real extension in a real Chromium, on stand-ins for the sites: same addresses, no network, no surprises.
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
// TikTok's feed: one address, a column of numbered cards, the video on screen plays.
const FAKE_TIKTOK = `<!doctype html><title>fake</title><style>body { margin: 0 } article { height: 100vh } video { width: 100%; height: 100% }</style>
<main style="height:100vh;overflow:hidden"></main><script>
  const main = document.querySelector("main");
  const c = document.createElement("canvas").getContext("2d");
  setInterval(() => { c.fillStyle = "hsl(" + Date.now() / 20 % 360 + " 80% 50%)"; c.fillRect(0, 0, 300, 150); }, 40);
  for (let i = 0; i < 6; i++) {
    main.insertAdjacentHTML("beforeend", '<article data-e2e="recommend-list-item-container" data-scroll-index="' + i + '"><video muted></video></article>');
    main.lastChild.firstChild.srcObject = c.canvas.captureStream();
  }
  let n = 0;
  const videos = [...document.querySelectorAll("video")];
  window.swipe = () => { videos[n].pause(); main.children[++n].scrollIntoView(); videos[n].play().catch(() => {}); };
  videos[0].play();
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
  await context.route("https://www.instagram.com/**", (r) => r.fulfill({ contentType: "text/html", body: FAKE_YOUTUBE.replace("/shorts/next", "/reels/next") }));
  await context.route("https://www.tiktok.com/**", (r) => r.fulfill({ contentType: "text/html", body: FAKE_TIKTOK }));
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

/** Fill the popup and save. settings: { delaySeconds, youtube: { maxCount, maxMinutes } | "off", ... } */
async function save({ delaySeconds, ...sites }) {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup/popup.html`);
  await popup.waitForFunction(() => document.querySelector("#delaySeconds").value !== "");
  if (delaySeconds !== undefined) await popup.locator("#delaySeconds").fill(String(delaySeconds));
  for (const [site, limits] of Object.entries(sites)) {
    const block = popup.locator(`[data-site=${site}]`);
    await block.locator(".enabled").setChecked(limits !== "off");
    if (limits === "off") continue;
    for (const [key, value] of Object.entries(limits)) {
      await block.locator(`.${key}On`).setChecked(value !== null);
      if (value !== null) await block.locator(`.${key}`).fill(String(value));
    }
  }
  const before = await popup.locator("#note").textContent();
  await popup.locator("button").click();
  await popup.waitForFunction((old) => document.querySelector("#note").textContent !== old, before);
  const note = await popup.locator("#note").textContent();
  await popup.close();
  return note;
}

test("swiping past the limit brings the warning, stops the video, and blocks the feed keys", async () => {
  await save({ delaySeconds: 1, youtube: { maxCount: 2, maxMinutes: null } });
  await openShort("first");
  await until(async () => (await state())?.today.youtube.count === 1, "first short counted");
  await page.keyboard.press("ArrowDown");
  await until(async () => (await state()).today.youtube.count === 2, "second short counted");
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
  await until(async () => (await state()).today.youtube.count === 3, "watched anyway is counted");

  await page.keyboard.press("ArrowDown");
  await warning().waitFor(); // before every next one, not just once
});

test("a video that starts late is stopped too", async () => {
  await save({ delaySeconds: 0, youtube: { maxCount: 0, maxMinutes: null } });
  await openShort("late");
  await warning().waitFor();
  await page.evaluate(() => document.querySelector("video").play().catch(() => {}));
  await until(async () => !(await playing()), "video stopped");
});

test("leaving by button or Escape goes home and is remembered", async () => {
  await save({ delaySeconds: 3, youtube: { maxCount: 0, maxMinutes: null } });
  await openShort("a");
  await warning().locator(".leave").click();
  await page.waitForURL("https://www.youtube.com/");
  await openShort("b");
  await warning().waitFor();
  await page.keyboard.press("Escape");
  await page.waitForURL("https://www.youtube.com/");
  assert.equal((await state()).today.youtube.turnedBack, 2);
  assert.equal((await state()).today.youtube.count, 0);
});

test("time is counted while a short plays, and the time limit warns", async () => {
  await save({ delaySeconds: 0, youtube: { maxCount: null, maxMinutes: 1 } });
  await openShort("a");
  await until(playing, "video plays");
  await new Promise((r) => setTimeout(r, 2000));
  await page.evaluate(() => swipe());
  await until(async () => (await state()).today.youtube.seconds > 1, "time reported");
  assert.ok((await state()).today.youtube.seconds < 4);
  await worker.evaluate(async () => {
    const { state } = await chrome.storage.local.get("state");
    state.today.youtube.seconds = 60;
    await chrome.storage.local.set({ state });
  });
  await page.evaluate(() => swipe());
  await warning().waitFor();
  assert.match(await warning().locator(".text").textContent(), /Minutes/);
});

test("ordinary pages are left alone", async () => {
  await save({ delaySeconds: 0, youtube: { maxCount: 0, maxMinutes: 0 } });
  await page.goto("https://www.youtube.com/watch?v=abc");
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(await warning().count(), 0);
  assert.equal((await state()).today.youtube.seconds, 0);
});

test("in the popup a raise waits for tomorrow", async () => {
  await save({ delaySeconds: 3, youtube: { maxCount: 5, maxMinutes: 10 } });
  assert.match(await save({ youtube: { maxCount: 50 } }), /next day/);
  assert.equal((await state()).settings.sites.youtube.maxCount, 5);
  assert.equal((await state()).pending.settings.sites.youtube.maxCount, 50);
});

test("the popup links to the donation page in a new tab", async () => {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup/popup.html`);
  const link = popup.getByRole("link", { name: "Support the author" });
  assert.equal(await link.getAttribute("href"), DONATE_URL);
  assert.equal(await link.getAttribute("target"), "_blank");
  await popup.close();
});

test("the popup fits without scrolling with every site on", async () => {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup/popup.html`);
  await popup.waitForFunction(() => document.querySelector("#delaySeconds").value !== "");
  for (const box of await popup.locator(".enabled").all()) await box.check();
  const height = await popup.evaluate(() => document.body.getBoundingClientRect().height);
  assert.ok(height <= 600, `${height} px; browsers cut popups at 600`);
  await popup.close();
});

test("Instagram: its own limit, off until it is switched on", async () => {
  await save({ delaySeconds: 0, youtube: { maxCount: 0, maxMinutes: null } });
  await page.goto("https://www.instagram.com/reels/a/");
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(await warning().count(), 0);

  await save({ instagram: { maxCount: 1, maxMinutes: null } });
  await page.goto("https://www.instagram.com/reels/b/");
  await until(async () => (await state()).today.instagram.count === 1, "first reel counted");
  await page.keyboard.press("ArrowDown");
  await warning().waitFor();
  assert.match(await warning().locator("h1").textContent(), /Reels/);
  assert.equal((await state()).today.youtube.count, 0);
  await warning().locator(".leave").click();
  await page.waitForURL("https://www.instagram.com/");
});

test("TikTok: videos are told apart in a feed with one address, only the one on screen plays again", async () => {
  await save({ delaySeconds: 0, tiktok: { maxCount: 2, maxMinutes: null } });
  await page.goto("https://www.tiktok.com/foryou");
  await until(async () => (await state()).today.tiktok.count === 1, "first video counted");
  await page.keyboard.press("ArrowDown");
  await until(async () => (await state()).today.tiktok.count === 2, "second video counted");
  await page.keyboard.press("ArrowDown");
  await warning().waitFor();
  const playingCards = () => page.evaluate(() => [...document.querySelectorAll("video")].flatMap((v, i) => (v.paused ? [] : [i])));
  await until(async () => (await playingCards()).length === 0, "all videos stopped");
  await page.evaluate(() => document.querySelectorAll("video")[3].play().catch(() => {})); // the site warms up the next one
  await until(async () => (await playingCards()).length === 0, "the next one stopped too");

  await warning().locator(".stay").click();
  await until(async () => (await playingCards()).length > 0, "the video plays again");
  assert.deepEqual(await playingCards(), [2]);

  await page.keyboard.press("ArrowDown");
  await warning().waitFor();
  await warning().locator(".leave").click();
  await page.waitForURL("about:blank");
  assert.equal((await state()).today.tiktok.turnedBack, 1);
});

test("a state left by version 0.1 is taken over", async () => {
  await save({ youtube: { maxCount: 5 } });
  const today = (await state()).day;
  await worker.evaluate((day) => chrome.storage.local.set({ state: {
    settings: { maxCount: 3, maxMinutes: null, delaySeconds: 0 }, configured: true, pending: null,
    day, count: 3, seconds: 10, lastId: "x", turnedBack: 0,
  } }), today);
  await openShort("after-update");
  await warning().waitFor();
  assert.match(await warning().locator(".text").textContent(), /3.*3/);
});
