import { isUsageWindow } from "./windows.mjs";

const SESSION_WARNING = 80;

function resetClock(timeZone) {
  const options = { hour: "2-digit", minute: "2-digit" };
  try {
    return new Intl.DateTimeFormat(undefined, { ...options, timeZone });
  } catch {
    return new Intl.DateTimeFormat(undefined, options);
  }
}

const clock = resetClock(process.env.QUOTA_AWARE_TZ || undefined);

function duration(minutes) {
  if (minutes < 60) return `${minutes}min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h${String(rest).padStart(2, "0")}` : `${hours}h`;
}

function renderWindow(label, window, now) {
  if (!isUsageWindow(window)) return null;
  const used = `${label}: ${window.utilization}% used`;
  const reset = Date.parse(window.resets_at);
  if (!Number.isFinite(reset)) return `${used}, reset time unknown`;
  const minutes = Math.max(0, Math.ceil((reset - now) / 60000));
  return `${used}, resets in ${duration(minutes)} (${clock.format(reset)})`;
}

export function nearSessionLimit(data) {
  if (!isUsageWindow(data?.five_hour)) return false;
  const limits = Array.isArray(data.limits) ? data.limits : [];
  const severity = limits.find((limit) => limit?.kind === "session")?.severity;
  if (data.five_hour.utilization >= SESSION_WARNING) return true;
  return typeof severity === "string" && severity !== "" && severity !== "normal";
}

export function formatUsage(data, { now = Date.now(), stale = false } = {}) {
  const windows = [
    renderWindow("session (5h)", data?.five_hour, now),
    renderWindow("week (7d)", data?.seven_day, now),
  ].filter(Boolean);
  if (!windows.length) return null;

  const lines = [windows.join(" | ")];
  if (stale) lines.push("These figures are cached and may be out of date.");
  if (nearSessionLimit(data)) {
    if (data.extra_usage?.is_enabled === true) {
      lines.push("Extra usage is enabled. Continuing past the limit may incur charges.");
    } else if (data.extra_usage?.is_enabled === false) {
      lines.push("Extra usage is disabled. The session may stop at 100%.");
    }
    lines.push("Finish the current step and note where to resume if the session stops.");
  }
  return lines.join("\n");
}
