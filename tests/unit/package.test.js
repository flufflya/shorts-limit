// The parts of the extension that no code imports: file references, texts, and page addresses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { DONATE_URL, SITES } from "../../extension/src/config.js";
import "../../extension/src/content/sites.js";

const dir = new URL("../../extension/", import.meta.url);
const read = (path) => readFileSync(new URL(path, dir), "utf8");
const manifest = JSON.parse(read("manifest.json"));
const locale = (lang) => JSON.parse(read(`_locales/${lang}/messages.json`));

test("every file the manifest names exists", () => {
  const files = [
    manifest.background.service_worker, manifest.action.default_popup,
    ...Object.values(manifest.icons), ...manifest.content_scripts.flatMap((s) => s.js),
  ];
  for (const file of files) assert.ok(existsSync(new URL(file, dir)), file);
});

test("both languages have every text the code uses, with the same placeholders", () => {
  const [en, ru] = [locale("en"), locale("ru")];
  assert.deepEqual(Object.keys(ru), Object.keys(en));
  for (const key of Object.keys(en)) assert.deepEqual(ru[key].placeholders, en[key].placeholders, key);
  const code = read("popup/popup.html") + read("popup/popup.js") + read("src/content/main.js") + read("manifest.json");
  const used = [...code.matchAll(/\bt\("(\w+)"|data-i18n="(\w+)"|__MSG_(\w+)__|"(note\w+)"/g)];
  const perSite = ["site", "warnTitle", "warnLeave"].flatMap((key) => SITES.map((site) => `${key}_${site}`));
  for (const key of [...used.map((m) => m[1] ?? m[2] ?? m[3] ?? m[4]), ...perSite]) assert.ok(en[key], key);
});

test("the manifest, the page rules and the settings know the same sites", () => {
  const hosts = manifest.content_scripts[0].matches.map((m) => new URL(m.replace("*", "")).hostname);
  assert.deepEqual(Object.keys(ShortsLimit.sites).sort(), hosts.sort());
  assert.deepEqual([...new Set(Object.values(ShortsLimit.sites).map((s) => s.name))].sort(), [...SITES].sort());
});

test("only addresses of short videos count", () => {
  const cases = {
    "www.youtube.com": [
      { "/shorts/aB-_123": "aB-_123" },
      ["/", "/shorts", "/shorts/", "/watch", "/@name/shorts", "/feed/shorts/x"],
    ],
    "www.instagram.com": [
      { "/reels/DhdmVS0PJh_/": "DhdmVS0PJh_", "/reel/DhdmVS0PJh_/": "DhdmVS0PJh_", "/some.user/reel/Dh-1/": "Dh-1", "/reels/audioX1/": "audioX1" },
      ["/", "/reels/", "/some.user/", "/some.user/reels/", "/p/DhdmVS0/", "/direct/inbox/", "/reels/audio/123/"],
    ],
    "www.tiktok.com": [
      { "/@some.user/video/7722897031181651221": "7722897031181651221", "/@u/photo/77": "77" },
      ["/", "/foryou", "/@some.user", "/messages", "/@some.user/live"],
    ],
  };
  for (const [host, [videos, others]] of Object.entries(cases)) {
    const site = ShortsLimit.sites[host];
    for (const [path, id] of Object.entries(videos)) assert.equal(site.idFromPath(path), id, path);
    for (const path of others) assert.equal(site.idFromPath(path), null, path);
  }
});

test("the donation link is the same everywhere it is written", () => {
  for (const file of ["README.md", "README.ru.md", "docs/store/listing.md"]) {
    assert.ok(readFileSync(new URL(`../${file}`, dir), "utf8").includes(DONATE_URL), file);
  }
});
