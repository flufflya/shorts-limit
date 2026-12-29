// Store screenshots of the real extension over a drawn background: nobody's videos end up in our pictures.
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const EXTENSION = fileURLToPath(new URL("../extension", import.meta.url));
const SIZE = { width: 1280, height: 800 }; // the size the stores take
const BACKDROP = "background:linear-gradient(160deg,#e5383b,#5b1a6b);";
const PAGE = `<body style="margin:0;background:#fff"><div style="${BACKDROP}width:400px;height:720px;margin:40px auto;border-radius:16px">`;
const out = (name) => fileURLToPath(new URL(`../docs/store/${name}.png`, import.meta.url));

async function shoot(lang) {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    viewport: SIZE,
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, `--lang=${lang}`],
  });
  await context.route("https://www.youtube.com/**", (r) => r.fulfill({ contentType: "text/html", body: PAGE }));
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup/popup.html`);
  await popup.waitForFunction(() => document.querySelector("#delaySeconds").value !== "");
  await popup.locator("[data-site=tiktok] .enabled").check();
  await popup.locator("button").click(); // stores the state, which the next lines then fill in
  await popup.waitForTimeout(300);
  await worker.evaluate(async () => {
    const { state } = await chrome.storage.local.get("state");
    state.today.youtube = { ...state.today.youtube, count: 10, seconds: 500 };
    state.today.tiktok = { ...state.today.tiktok, count: 4, seconds: 190 };
    await chrome.storage.local.set({ state });
  });
  await popup.reload();
  await popup.waitForFunction(() => document.querySelector("#delaySeconds").value !== "");
  const shot = (await popup.locator("body").screenshot({ scale: "css" })).toString("base64");

  const page = await context.newPage();
  await page.setContent(`<body style="margin:0;height:100vh;display:grid;place-items:center;${BACKDROP}">
    <img src="data:image/png;base64,${shot}" style="zoom:1.35;border-radius:12px">`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: out(`popup-${lang}`) });

  await page.goto("https://www.youtube.com/shorts/example");
  await page.locator("shorts-limit-warning .stay:enabled").waitFor();
  await page.screenshot({ path: out(`warning-${lang}`) });
  await context.close();
}

await Promise.all(["en", "ru"].map(shoot));
