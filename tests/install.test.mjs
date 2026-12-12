import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "hook-install-"));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const script = join(root, "install.mjs");
  copyFileSync(new URL("../install.mjs", import.meta.url), script);
  const dir = join(root, ".claude");
  mkdirSync(dir);
  const file = join(dir, "settings.json");
  const run = () => spawnSync(process.execPath, [script], {
    cwd: root,
    env: { ...process.env, HOME: root, USERPROFILE: root },
    encoding: "utf8",
  });
  return { file, run };
}

test("installing twice from a renamed checkout adds a single hook", (t) => {
  const { file, run } = fixture(t);
  assert.equal(run().status, 0);
  assert.equal(run().status, 0);
  assert.equal(JSON.parse(readFileSync(file, "utf8")).hooks.UserPromptSubmit.length, 1);
});

test("unrelated commands with a similar name are left alone", (t) => {
  const { file, run } = fixture(t);
  const other = { hooks: [{ type: "command", command: "node quota-aware-notes.mjs" }] };
  const original = JSON.stringify({ theme: "light", hooks: { UserPromptSubmit: [other] } });
  writeFileSync(file, original);
  assert.equal(run().status, 0);
  const result = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(result.theme, "light");
  assert.equal(result.hooks.UserPromptSubmit.length, 2);
  assert.deepEqual(result.hooks.UserPromptSubmit[0], other);
  assert.equal(readFileSync(file + ".bak", "utf8"), original);
});

test("invalid settings are never replaced", (t) => {
  const { file, run } = fixture(t);
  for (const original of ["{", "[]", "null", '{"hooks":null}', '{"hooks":[]}', '{"hooks":{"UserPromptSubmit":{}}}']) {
    writeFileSync(file, original);
    assert.notEqual(run().status, 0);
    assert.equal(readFileSync(file, "utf8"), original);
  }
});
