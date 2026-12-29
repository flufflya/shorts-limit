// The parts of the extension that no code imports: file references, texts, and page addresses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { DONATE_URL } from "../../extension/src/config.js";
import "../../extension/src/content/page.js";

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
  for (const m of used) {
    const key = m[1] ?? m[2] ?? m[3] ?? m[4];
    assert.ok(en[key], key);
  }
});

test("only /shorts/<id> is a short", () => {
  const id = ShortsLimit.page.shortId;
  assert.equal(id("/shorts/aB-_123"), "aB-_123");
  for (const path of ["/", "/shorts", "/shorts/", "/watch", "/@name/shorts", "/feed/shorts/x"]) assert.equal(id(path), null);
});

test("the donation link is the same everywhere it is written", () => {
  for (const file of ["README.md", "docs/store/listing.md"]) {
    assert.ok(readFileSync(new URL(`../${file}`, dir), "utf8").includes(DONATE_URL), file);
  }
});
