// Draws the icons from one SVG: a phone-shaped short with a pause sign. Run: npm run icons
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="100%" height="100%">
  <rect x="24" y="6" width="80" height="116" rx="22" fill="#e5383b"/>
  <rect x="46" y="42" width="13" height="44" rx="5" fill="#fff"/><rect x="69" y="42" width="13" height="44" rx="5" fill="#fff"/>
</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();
// 300 is the logo Microsoft's store asks for; it is not part of the extension.
for (const [size, folder] of [[16, "extension/icons"], [48, "extension/icons"], [128, "extension/icons"], [300, "docs/store"]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;height:100vh">${SVG}`);
  const path = fileURLToPath(new URL(`../${folder}/${size}.png`, import.meta.url));
  await page.screenshot({ path, omitBackground: true });
}
await browser.close();
