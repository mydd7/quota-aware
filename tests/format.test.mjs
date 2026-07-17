import { test } from "node:test";
import assert from "node:assert/strict";
import { formatUsage, needsDoctrine } from "../src/format.mjs";

const NOW = Date.parse("2026-07-17T08:41:00Z");

function response(overrides = {}) {
  return {
    five_hour: { utilization: 91, resets_at: "2026-07-17T09:00:00Z" },
    seven_day: { utilization: 47, resets_at: "2026-07-17T20:00:00Z" },
    limits: [
      { kind: "session", severity: "critical", percent: 91 },
      { kind: "weekly_all", severity: "normal", percent: 47 },
    ],
    extra_usage: { is_enabled: false },
    ...overrides,
  };
}

test("renders both windows", () => {
  const output = formatUsage(response(), { now: NOW });
  assert.match(output, /session \(5h\): 91% used, resets in 19min/);
  assert.match(output, /week \(7d\): 47% used, resets in 11h19/);
});

test("warns on hard stop when credits disabled", () => {
  const output = formatUsage(response(), { now: NOW });
  assert.match(output, /hard-stops at 100%/);
});

test("reports overflow when credits enabled", () => {
  const output = formatUsage(response({ extra_usage: { is_enabled: true } }), { now: NOW });
  assert.match(output, /paid overflow/);
  assert.doesNotMatch(output, /hard-stops/);
});

test("doctrine sent near the limit", () => {
  const output = formatUsage(response(), { now: NOW });
  assert.match(output, /Do not ration/);
  assert.match(output, /Spend it to 100%/);
  assert.match(output, /survives a cut/);
  assert.match(output, /not a failure/);
});

test("no doctrine during normal usage", () => {
  const data = response({
    five_hour: { utilization: 18, resets_at: "2026-07-17T13:20:00Z" },
    limits: [{ kind: "session", severity: "normal", percent: 18 }],
  });
  const output = formatUsage(data, { now: NOW });
  assert.doesNotMatch(output, /Do not ration/);
  assert.doesNotMatch(output, /hard-stops/);
  assert.match(output, /session \(5h\): 18% used/);
});

test("utilization triggers doctrine without severity", () => {
  const data = response({ five_hour: { utilization: 84, resets_at: "2026-07-17T09:00:00Z" }, limits: [] });
  assert.equal(needsDoctrine(data, NOW), true);
});

test("below threshold stays quiet", () => {
  const data = response({ five_hour: { utilization: 79, resets_at: "2026-07-17T09:00:00Z" }, limits: [] });
  assert.equal(needsDoctrine(data, NOW), false);
});

test("flags stale figures", () => {
  const output = formatUsage(response(), { now: NOW, stale: true });
  assert.match(output, /cached and may be out of date/);
});

test("null on unusable response", () => {
  assert.equal(formatUsage({ five_hour: null, seven_day: null }, { now: NOW }), null);
  assert.equal(formatUsage(null, { now: NOW }), null);
  assert.equal(formatUsage("nonsense", { now: NOW }), null);
});

test("window without reset timestamp", () => {
  const output = formatUsage(response({ five_hour: { utilization: 91 } }), { now: NOW });
  assert.match(output, /session \(5h\): 91% used, reset time unknown/);
});

test("past reset clamps to zero", () => {
  const data = response({ five_hour: { utilization: 3, resets_at: "2026-07-17T08:00:00Z" } });
  assert.match(formatUsage(data, { now: NOW }), /resets in 0min/);
});
