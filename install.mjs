#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const hookPath = path.join(here, "bin", "hook.mjs");
const command = `node "${hookPath}"`;

const settingsPath = path.join(os.homedir(), ".claude", "settings.json");

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readSettings() {
  if (!fs.existsSync(settingsPath)) return {};
  const contents = fs.readFileSync(settingsPath, "utf8");
  try {
    return JSON.parse(contents);
  } catch {
    throw new Error(`Invalid JSON in ${settingsPath}. No settings were changed.`);
  }
}

const settings = readSettings();
const { hooks = {} } = settings ?? {};
const { UserPromptSubmit: existing = [] } = hooks ?? {};

if (!isObject(settings) || !isObject(hooks) || !Array.isArray(existing)) {
  throw new Error("Unexpected settings or hook format. No settings were changed.");
}

const alreadyInstalled = existing.some((entry) =>
  Array.isArray(entry?.hooks) && entry.hooks.some((hook) => hook?.command === command)
);

if (alreadyInstalled) {
  console.log("This hook is already installed.");
  process.exit(0);
}

const updated = {
  ...settings,
  hooks: {
    ...hooks,
    UserPromptSubmit: [
      ...existing,
      { hooks: [{ type: "command", command, timeout: 10 }] },
    ],
  },
};

if (fs.existsSync(settingsPath)) {
  fs.copyFileSync(settingsPath, `${settingsPath}.bak`);
  console.log(`Saved a backup to ${settingsPath}.bak`);
} else {
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
}

fs.writeFileSync(settingsPath, `${JSON.stringify(updated, null, 2)}\n`);

console.log(`Added the hook to ${settingsPath}. Restart Claude Code to use it.`);
