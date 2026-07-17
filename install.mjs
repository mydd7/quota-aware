#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const hookPath = path.join(here, "bin", "hook.mjs");
const command = `node "${hookPath}"`;

const settingsPath = path.join(os.homedir(), ".claude", "settings.json");

const settings = fs.existsSync(settingsPath)
  ? JSON.parse(fs.readFileSync(settingsPath, "utf8"))
  : {};

const hooks = settings.hooks ?? {};
const existing = hooks.UserPromptSubmit ?? [];

const alreadyInstalled = existing.some((entry) =>
  (entry.hooks ?? []).some((hook) => typeof hook.command === "string" && hook.command.includes("quota-aware"))
);

if (alreadyInstalled) {
  console.log("already installed, nothing to do");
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
  console.log(`backup written to ${settingsPath}.bak`);
} else {
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
}

fs.writeFileSync(settingsPath, `${JSON.stringify(updated, null, 2)}\n`);

console.log(`installed into ${settingsPath}`);
console.log("restart Claude Code for the hook to take effect");
