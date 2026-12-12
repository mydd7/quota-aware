import { test } from "node:test";
import assert from "node:assert/strict";
import { formatUsage, nearSessionLimit } from "../src/format.mjs";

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

test("warns about the session limit when extra usage is disabled", () => {
  const output = formatUsage(response(), { now: NOW });
  assert.match(output, /may stop at 100%/);
});

test("mentions possible charges only when extra usage is enabled", () => {
  const output = formatUsage(response({ extra_usage: { is_enabled: true } }), { now: NOW });
  assert.match(output, /may incur charges/);
  assert.doesNotMatch(output, /may stop/);
});

test("a short reminder appears near the limit", () => {
  const output = formatUsage(response(), { now: NOW });
  assert.match(output, /where to resume/);
  assert.equal(output.split("\n").length, 3);
});

test("normal usage fits on one line", () => {
  const data = response({
    five_hour: { utilization: 18, resets_at: "2026-07-17T13:20:00Z" },
    limits: [{ kind: "session", severity: "normal", percent: 18 }],
  });
  const output = formatUsage(data, { now: NOW });
  assert.equal(output.split("\n").length, 1);
  assert.match(output, /session \(5h\): 18% used/);
});

test("the session warning starts at 80% even if severity is missing", () => {
  const data = response({ five_hour: { utilization: 80 }, limits: [] });
  assert.equal(nearSessionLimit(data), true);
});

test("a server warning can arrive before the numeric threshold", () => {
  assert.equal(nearSessionLimit(response({ five_hour: { utilization: 78 } })), true);
  assert.equal(nearSessionLimit(response({ five_hour: null })), false);
});

test("below threshold stays quiet", () => {
  const data = response({ five_hour: { utilization: 79, resets_at: "2026-07-17T09:00:00Z" }, limits: [] });
  assert.equal(nearSessionLimit(data), false);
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

test("missing and malformed optional data never hides a usable window", () => {
  const data = response({ limits: {}, extra_usage: null, five_hour: { utilization: 81 } });
  const message = formatUsage(data, { now: NOW });
  assert.match(message, /81% used/);
  assert.doesNotMatch(message, /disabled|enabled|paid/);
  for (const utilization of [NaN, Infinity, -1, "44"]) {
    const output = formatUsage(response({ five_hour: { utilization } }), { now: NOW });
    assert.doesNotMatch(output, /session \(5h\)/);
    assert.match(output, /week \(7d\)/);
  }
});

test("a reset a few seconds away has not happened yet", () => {
  const data = response({ five_hour: { utilization: 54, resets_at: new Date(NOW + 1000).toISOString() } });
  assert.match(formatUsage(data, { now: NOW }), /resets in 1min/);
});

test("an invalid time zone falls back to the local clock", async () => {
  const before = process.env.QUOTA_AWARE_TZ;
  process.env.QUOTA_AWARE_TZ = "Bad/Zone";
  try {
    const { formatUsage } = await import("../src/format.mjs?bad-zone");
    assert.match(formatUsage(response(), { now: NOW }), /resets in 19min/);
  } finally {
    if (before === undefined) delete process.env.QUOTA_AWARE_TZ;
    else process.env.QUOTA_AWARE_TZ = before;
  }
});
