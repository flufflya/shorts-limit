import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addTime, countShort, createState, dayKey, isLooser, openShort, reachedLimit, refresh, saveSettings, turnBack,
} from "../../extension/src/model/limits.js";

const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const NOON = at(29, 12);
const NEXT_NOON = at(30, 12);
const limits = (maxCount, maxMinutes, delaySeconds = 3) => ({ maxCount, maxMinutes, delaySeconds });
const configured = (...args) => saveSettings(createState(NOON), limits(...args), NOON);
const watch = (state, n) => {
  for (let i = 0; i < n; i++) state = openShort(state, `s${i}`, NOON).state;
  return state;
};

test("the day turns at 4:00, not at midnight", () => {
  assert.equal(dayKey(at(30, 3, 59)), "2026-12-29");
  assert.equal(dayKey(at(30, 4)), "2026-12-30");
  assert.equal(dayKey(new Date(2027, 0, 1, 2).getTime()), "2026-12-31");
  assert.equal(dayKey(at(31, 12), 1), "2027-01-01");
});

test("shorts up to the limit pass, the next one asks for a warning and is not counted", () => {
  const full = watch(configured(3, null), 3);
  assert.equal(full.count, 3);
  const { state, reason } = openShort(full, "next", NOON);
  assert.equal(reason, "count");
  assert.equal(state.count, 3);
});

test("after the limit every short warns, also after one was watched anyway", () => {
  let state = countShort(watch(configured(1, null), 1), "extra", NOON);
  assert.equal(state.count, 2);
  assert.equal(openShort(state, "another", NOON).reason, "count");
});

test("reloading the same short counts once", () => {
  let state = openShort(configured(5, null), "a", NOON).state;
  state = openShort(state, "a", NOON).state;
  assert.equal(state.count, 1);
});

test("the time limit works by itself and whichever limit comes first wins", () => {
  let state = configured(100, 1);
  for (let i = 0; i < 12; i++) state = addTime(state, 5, NOON);
  assert.equal(reachedLimit(state), "time");
  assert.equal(reachedLimit({ ...state, seconds: 59 }), null);
});

test("limit 0 warns before the very first short; no limits never warn", () => {
  assert.equal(openShort(configured(0, null), "a", NOON).reason, "count");
  assert.equal(openShort(watch(configured(null, null), 500), "z", NOON).reason, null);
});

test("bad time reports add nothing, huge ones are capped", () => {
  const state = configured(5, 5);
  for (const bad of [NaN, -5, undefined, Infinity]) assert.equal(addTime(state, bad, NOON).seconds, 0);
  assert.equal(addTime(state, 9999, NOON).seconds, 15);
});

test("a new day clears the counters and keeps the settings", () => {
  const next = refresh(turnBack(addTime(watch(configured(3, 7), 3), 5, NOON), NOON), NEXT_NOON);
  assert.deepEqual([next.count, next.seconds, next.turnedBack, next.lastId], [0, 0, 0, null]);
  assert.deepEqual(next.settings, limits(3, 7));
});

test("the first save applies at once, even when looser than the defaults", () => {
  const state = configured(50, null);
  assert.deepEqual(state.settings, limits(50, null));
  assert.equal(state.pending, null);
});

test("raising a limit waits for the next day, lowering works at once", () => {
  const state = saveSettings(configured(10, 15), limits(20, 5), NOON);
  assert.deepEqual(state.settings, limits(10, 5));
  assert.deepEqual(state.pending, { changes: { maxCount: 20 }, fromDay: "2026-12-30" });
  assert.equal(refresh(state, at(30, 3)).settings.maxCount, 10);
  const next = refresh(state, NEXT_NOON);
  assert.deepEqual(next.settings, limits(20, 5));
  assert.equal(next.pending, null);
});

test("changing one's mind drops the waiting raise", () => {
  const raised = saveSettings(configured(10, 15), limits(20, 15), NOON);
  assert.equal(saveSettings(raised, limits(10, 15), NOON).pending, null);
});

test("what counts as looser", () => {
  assert.equal(isLooser("maxCount", 10, null), true);
  assert.equal(isLooser("maxCount", null, 10), false);
  assert.equal(isLooser("maxMinutes", 0, 1), true);
  assert.equal(isLooser("delaySeconds", 3, 0), true);
  assert.equal(isLooser("delaySeconds", 3, 9), false);
});

test("bad settings are refused by name", () => {
  for (const [bad, field] of [
    [limits(-1, 5), "maxCount"], [limits(1.5, 5), "maxCount"], [limits(5, NaN), "maxMinutes"],
    [limits(5, 5, null), "delaySeconds"], [limits(5, 5, 61), "delaySeconds"],
  ]) assert.throws(() => saveSettings(configured(1, 1), bad, NOON), { name: "RangeError", message: field });
});
