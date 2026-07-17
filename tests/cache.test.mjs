import { test } from "node:test";
import assert from "node:assert/strict";
import { isCacheFresh, isCacheServable } from "../src/usage.mjs";

const NOW = Date.parse("2026-07-17T09:10:00Z");
const MINUTE = 60 * 1000;

function cache({ ageMinutes = 1, sessionResetOffsetMinutes = 60 } = {}) {
  return {
    at: NOW - ageMinutes * MINUTE,
    data: {
      five_hour: {
        utilization: 96,
        resets_at: new Date(NOW + sessionResetOffsetMinutes * MINUTE).toISOString(),
      },
      seven_day: { utilization: 47, resets_at: new Date(NOW + 600 * MINUTE).toISOString() },
    },
  };
}

test("fresh cache within ttl", () => {
  assert.equal(isCacheFresh(cache({ ageMinutes: 5 }), NOW), true);
});

test("cache past the ttl is not fresh", () => {
  assert.equal(isCacheFresh(cache({ ageMinutes: 11 }), NOW), false);
});

test("expired window is not fresh inside ttl", () => {
  const stale = cache({ ageMinutes: 5, sessionResetOffsetMinutes: -3 });
  assert.equal(isCacheFresh(stale, NOW), false);
});

test("expired window is not servable", () => {
  const stale = cache({ ageMinutes: 5, sessionResetOffsetMinutes: -3 });
  assert.equal(isCacheServable(stale, NOW), false);
});

test("expired weekly window is not fresh", () => {
  const stale = cache({ ageMinutes: 1 });
  stale.data.seven_day.resets_at = new Date(NOW - MINUTE).toISOString();
  assert.equal(isCacheFresh(stale, NOW), false);
});

test("stale cache servable under the bound", () => {
  assert.equal(isCacheServable(cache({ ageMinutes: 20 }), NOW), true);
});

test("stale cache past the bound is dropped", () => {
  assert.equal(isCacheServable(cache({ ageMinutes: 31 }), NOW), false);
});

test("malformed cache is neither fresh nor servable", () => {
  for (const bad of [null, undefined, {}, { at: "nope" }, { data: {} }]) {
    assert.equal(isCacheFresh(bad, NOW), false);
    assert.equal(isCacheServable(bad, NOW), false);
  }
});

test("unparseable reset falls back to age", () => {
  const weird = cache({ ageMinutes: 2 });
  weird.data.five_hour.resets_at = "not-a-date";
  assert.equal(isCacheFresh(weird, NOW), true);
});
