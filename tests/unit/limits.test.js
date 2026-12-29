import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addTime, countVideo, createState, dayKey, openVideo, reachedLimit, refresh, saveSettings, turnBack, upgrade,
} from "../../extension/src/model/limits.js";

const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const NOON = at(29, 12);
const NEXT_NOON = at(30, 12);
const OFF = { enabled: false, maxCount: 10, maxMinutes: 15 };
const limits = (maxCount, maxMinutes) => ({ enabled: true, maxCount, maxMinutes });
const settings = (youtube, other = {}) => ({
  delaySeconds: 3, ...other, sites: { youtube, instagram: OFF, tiktok: OFF, ...other.sites },
});
const configured = (...args) => saveSettings(createState(NOON), settings(...args), NOON);
const watch = (state, n, site = "youtube") => {
  for (let i = 0; i < n; i++) state = openVideo(state, site, `v${i}`, NOON).state;
  return state;
};

test("the day turns at 4:00, not at midnight", () => {
  assert.equal(dayKey(at(30, 3, 59)), "2026-12-29");
  assert.equal(dayKey(at(30, 4)), "2026-12-30");
  assert.equal(dayKey(new Date(2027, 0, 1, 2).getTime()), "2026-12-31");
  assert.equal(dayKey(at(31, 12), 1), "2027-01-01");
});

test("videos up to the limit pass, the next one asks for a warning and is not counted", () => {
  const full = watch(configured(limits(3, null)), 3);
  assert.equal(full.today.youtube.count, 3);
  const { state, reason } = openVideo(full, "youtube", "next", NOON);
  assert.equal(reason, "count");
  assert.equal(state.today.youtube.count, 3);
});

test("after the limit every video warns, also after one was watched anyway", () => {
  const state = countVideo(watch(configured(limits(1, null)), 1), "youtube", "extra", NOON);
  assert.equal(state.today.youtube.count, 2);
  assert.equal(openVideo(state, "youtube", "another", NOON).reason, "count");
});

test("reloading the same video counts once", () => {
  let state = openVideo(configured(limits(5, null)), "youtube", "a", NOON).state;
  state = openVideo(state, "youtube", "a", NOON).state;
  assert.equal(state.today.youtube.count, 1);
});

test("the time limit works by itself and whichever limit comes first wins", () => {
  let state = configured(limits(100, 1));
  for (let i = 0; i < 11; i++) state = addTime(state, "youtube", 5, NOON);
  assert.equal(reachedLimit(state, "youtube"), null);
  assert.equal(reachedLimit(addTime(state, "youtube", 5, NOON), "youtube"), "time");
});

test("limit 0 warns before the very first video; no limits never warn", () => {
  assert.equal(openVideo(configured(limits(0, null)), "youtube", "a", NOON).reason, "count");
  assert.equal(openVideo(watch(configured(limits(null, null)), 500), "youtube", "z", NOON).reason, null);
});

test("every site has its own limits and counters", () => {
  let state = configured(limits(2, null), { sites: { tiktok: limits(1, null), instagram: limits(5, null) } });
  state = watch(watch(watch(state, 2), 1, "tiktok"), 1, "instagram");
  assert.deepEqual(["youtube", "tiktok", "instagram"].map((s) => state.today[s].count), [2, 1, 1]);
  assert.deepEqual(["youtube", "tiktok", "instagram"].map((s) => reachedLimit(state, s)), ["count", "count", null]);
});

test("a site that is off is neither limited nor counted", () => {
  let state = watch(configured(limits(1, 1)), 30, "tiktok");
  state = turnBack(addTime(state, "tiktok", 5, NOON), "tiktok", NOON);
  assert.deepEqual(state.today.tiktok, { count: 0, seconds: 0, lastId: null, turnedBack: 0 });
  assert.equal(reachedLimit(state, "tiktok"), null);
});

test("bad time reports add nothing, huge ones are capped", () => {
  const state = configured(limits(5, 5));
  for (const bad of [NaN, -5, undefined, Infinity]) {
    assert.equal(addTime(state, "youtube", bad, NOON).today.youtube.seconds, 0);
  }
  assert.equal(addTime(state, "youtube", 9999, NOON).today.youtube.seconds, 15);
});

test("a new day clears the counters and keeps the settings", () => {
  const used = turnBack(addTime(watch(configured(limits(3, 7)), 3), "youtube", 5, NOON), "youtube", NOON);
  const next = refresh(used, NEXT_NOON);
  assert.deepEqual(next.today.youtube, { count: 0, seconds: 0, lastId: null, turnedBack: 0 });
  assert.deepEqual(next.settings, settings(limits(3, 7)));
});

test("the first save applies at once, even when looser than the defaults", () => {
  const state = configured(limits(50, null));
  assert.deepEqual(state.settings, settings(limits(50, null)));
  assert.equal(state.pending, null);
});

test("raising a limit waits for the next day, lowering works at once", () => {
  const wanted = settings(limits(20, 5));
  const state = saveSettings(configured(limits(10, 15)), wanted, NOON);
  assert.deepEqual(state.settings.sites.youtube, limits(10, 5));
  assert.deepEqual(state.pending, { settings: wanted, fromDay: "2026-12-30" });
  assert.equal(refresh(state, at(30, 3)).settings.sites.youtube.maxCount, 10);
  const next = refresh(state, NEXT_NOON);
  assert.deepEqual(next.settings, wanted);
  assert.equal(next.pending, null);
});

test("removing a limit or shortening the delay is looser, adding or lengthening is not", () => {
  const start = configured(limits(10, null));
  const looser = saveSettings(start, settings(limits(null, 5), { delaySeconds: 0 }), NOON);
  assert.deepEqual(looser.settings, settings(limits(10, 5)));
  assert.ok(looser.pending);
  const stricter = saveSettings(start, settings(limits(9, 5), { delaySeconds: 9 }), NOON);
  assert.deepEqual(stricter.settings, settings(limits(9, 5), { delaySeconds: 9 }));
  assert.equal(stricter.pending, null);
});

test("switching a site on works at once with any limits, switching it off waits for the next day", () => {
  const on = saveSettings(configured(limits(10, 15)), settings(limits(10, 15), { sites: { tiktok: limits(99, null) } }), NOON);
  assert.deepEqual(on.settings.sites.tiktok, limits(99, null));
  assert.equal(on.pending, null);
  const off = saveSettings(on, settings(limits(10, 15)), NOON);
  assert.equal(off.settings.sites.tiktok.enabled, true);
  assert.equal(refresh(off, NEXT_NOON).settings.sites.tiktok.enabled, false);
});

test("changing one's mind drops the waiting raise", () => {
  const raised = saveSettings(configured(limits(10, 15)), settings(limits(20, 15)), NOON);
  assert.equal(saveSettings(raised, settings(limits(10, 15)), NOON).pending, null);
});

test("the state of version 0.1 moves to YouTube with its limits, counters and waiting raise", () => {
  const old = {
    settings: { maxCount: 7, maxMinutes: null, delaySeconds: 5 }, configured: true,
    pending: { changes: { maxCount: 20 }, fromDay: "2026-12-30" },
    day: "2026-12-29", count: 6, seconds: 90, lastId: "x", turnedBack: 2,
  };
  const state = upgrade(old, NOON);
  assert.deepEqual(state.settings, settings(limits(7, null), { delaySeconds: 5 }));
  assert.deepEqual(state.today.youtube, { count: 6, seconds: 90, lastId: "x", turnedBack: 2 });
  assert.deepEqual(refresh(state, NEXT_NOON).settings, settings(limits(20, null), { delaySeconds: 5 }));
  assert.equal(upgrade(state, NOON), state);
  assert.equal(upgrade({ ...old, pending: null }, NOON).pending, null);
});

test("bad settings are refused by name", () => {
  for (const [bad, field] of [
    [settings(limits(-1, 5)), "maxCount"], [settings(limits(1.5, 5)), "maxCount"], [settings(limits(5, NaN)), "maxMinutes"],
    [settings(limits(5, 5), { delaySeconds: null }), "delaySeconds"], [settings(limits(5, 5), { delaySeconds: 61 }), "delaySeconds"],
    [settings({ ...OFF, enabled: "yes" }), "enabled"],
  ]) assert.throws(() => saveSettings(configured(limits(1, 1)), bad, NOON), { name: "RangeError", message: field });
});
