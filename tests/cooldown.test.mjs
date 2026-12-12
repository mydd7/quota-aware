import { test } from "node:test";
import assert from "node:assert/strict";
import { cooldownUntil, isCoolingDown } from "../src/usage.mjs";

const NOW = Date.parse("2026-07-17T09:10:00Z");
const MINUTE = 60 * 1000;

test("retry-after above the floor wins", () => {
  assert.equal(cooldownUntil("231", NOW), NOW + 231 * 1000);
});

test("retry-after below the floor is raised", () => {
  assert.equal(cooldownUntil("5", NOW), NOW + 3 * MINUTE);
});

test("missing retry-after uses the floor", () => {
  for (const header of [null, undefined, "", "soon", "-4", "0"]) {
    assert.equal(cooldownUntil(header, NOW), NOW + 3 * MINUTE);
  }
});

test("cooldown blocks until deadline", () => {
  const cached = { at: NOW, cooldownUntil: NOW + 2 * MINUTE };
  assert.equal(isCoolingDown(cached, NOW), true);
  assert.equal(isCoolingDown(cached, NOW + MINUTE), true);
});

test("cooldown lapses after deadline", () => {
  const cached = { at: NOW, cooldownUntil: NOW + 2 * MINUTE };
  assert.equal(isCoolingDown(cached, NOW + 3 * MINUTE), false);
});

test("no marker means no cooldown", () => {
  for (const cached of [null, undefined, {}, { at: NOW }, { cooldownUntil: "nope" }]) {
    assert.equal(isCoolingDown(cached, NOW), false);
  }
});

test("cooldown counts without prior data", () => {
  assert.equal(isCoolingDown({ cooldownUntil: NOW + MINUTE }, NOW), true);
});

test("an HTTP-date is honored without accepting partially numeric delays", () => {
  assert.equal(cooldownUntil(new Date(NOW + 7 * MINUTE).toUTCString(), NOW), NOW + 7 * MINUTE);
  for (const value of ["600ms", "600 seconds", "200.5", "1e9", "9".repeat(400)]) {
    assert.equal(cooldownUntil(value, NOW), NOW + 3 * MINUTE);
  }
});
