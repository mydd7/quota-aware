import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { hasCurrentUsage } from "./windows.mjs";

const ENDPOINT = "https://api.anthropic.com/api/oauth/usage";
const CACHE_FILE = path.join(os.tmpdir(), "quota-aware-cache.json");
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_STALE_MS = 30 * 60 * 1000;
const MIN_COOLDOWN_MS = 3 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;

function readTokenFromFile() {
  const file = path.join(os.homedir(), ".claude", ".credentials.json");
  if (!fs.existsSync(file)) return null;
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  return parsed?.claudeAiOauth?.accessToken ?? null;
}

function readTokenFromKeychain() {
  if (process.platform !== "darwin") return null;
  try {
    const raw = execFileSync(
      "security",
      ["find-generic-password", "-s", "Claude Code-credentials", "-w"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
    );
    return JSON.parse(raw)?.claudeAiOauth?.accessToken ?? null;
  } catch {
    return null;
  }
}

export function readToken() {
  if (process.env.QUOTA_AWARE_TOKEN) return process.env.QUOTA_AWARE_TOKEN;
  try {
    return readTokenFromFile() ?? readTokenFromKeychain();
  } catch {
    return null;
  }
}

function readCache() {
  try {
    const cached = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"));
    return cached && typeof cached === "object" ? cached : null;
  } catch {
    return null;
  }
}

function usableCache(cached, now, maxAge) {
  if (!Number.isFinite(cached?.at)) return false;
  const age = now - cached.at;
  return age >= 0 && age < maxAge && hasCurrentUsage(cached.data, now);
}

export function isCacheFresh(cached, now = Date.now()) {
  return usableCache(cached, now, CACHE_TTL_MS);
}

export function isCacheServable(cached, now = Date.now()) {
  return usableCache(cached, now, MAX_STALE_MS);
}

function writeCache(entry) {
  try {
    fs.writeFileSync(CACHE_FILE, JSON.stringify(entry));
  } catch {}
}

export function cooldownUntil(retryAfterHeader, now = Date.now()) {
  const value = String(retryAfterHeader ?? "").trim();
  const earliest = now + MIN_COOLDOWN_MS;
  let until;
  if (/^\d+$/.test(value)) until = now + Number(value) * 1000;
  else if (/^[A-Za-z]{3}, /.test(value)) until = Date.parse(value);
  return Number.isSafeInteger(until) ? Math.max(earliest, until) : earliest;
}

export function isCoolingDown(cached, now = Date.now()) {
  return typeof cached?.cooldownUntil === "number" && now < cached.cooldownUntil;
}

async function fetchUsage(token) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(ENDPOINT, {
      headers: {
        Authorization: `Bearer ${token}`,
        "anthropic-beta": "oauth-2025-04-20",
        "anthropic-version": "2023-06-01",
      },
      signal: controller.signal,
    });
    if (res.status === 429) {
      return { data: null, retryAfter: res.headers.get("retry-after") ?? "" };
    }
    if (!res.ok) return { data: null, retryAfter: null };
    return { data: await res.json(), retryAfter: null };
  } catch {
    return { data: null, retryAfter: null };
  } finally {
    clearTimeout(timer);
  }
}

export async function getUsage({ force = false, now = Date.now() } = {}) {
  const cached = readCache();
  if (!force && isCacheFresh(cached, now)) return { data: cached.data, stale: false };

  const token = readToken();
  const blocked = !force && isCoolingDown(cached, now);

  if (token && !blocked) {
    const { data, retryAfter } = await fetchUsage(token);
    if (hasCurrentUsage(data, now)) {
      writeCache({ at: now, data });
      return { data, stale: false };
    }
    if (retryAfter !== null) {
      writeCache({ ...cached, cooldownUntil: cooldownUntil(retryAfter, now) });
    }
  }

  if (isCacheServable(cached, now)) return { data: cached.data, stale: true };
  return null;
}
