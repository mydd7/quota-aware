const TIMEZONE = process.env.QUOTA_AWARE_TZ || undefined;

function isWindow(window) {
  return window && typeof window === "object" && typeof window.utilization === "number";
}

function minutesUntil(isoString, now) {
  if (!isoString) return null;
  const target = new Date(isoString).getTime();
  if (Number.isNaN(target)) return null;
  return Math.max(0, Math.round((target - now) / 60000));
}

function humanDuration(minutes) {
  if (minutes === null) return null;
  if (minutes < 60) return `${minutes}min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}h` : `${hours}h${String(rest).padStart(2, "0")}`;
}

function clockAt(isoString) {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: TIMEZONE });
}

function renderWindow(label, window, now) {
  if (!isWindow(window)) return null;
  const left = humanDuration(minutesUntil(window.resets_at, now));
  const clock = clockAt(window.resets_at);
  const reset = left && clock ? `resets in ${left} (${clock})` : "reset time unknown";
  return `${label} ${window.utilization}% used, ${reset}`;
}

function severityOf(data, kind) {
  const entry = data?.limits?.find((limit) => limit?.kind === kind);
  return typeof entry?.severity === "string" ? entry.severity : null;
}

const DOCTRINE_UTILIZATION = 80;

export function needsDoctrine(data, now = Date.now()) {
  const session = data?.five_hour;
  if (!isWindow(session)) return false;
  const severity = severityOf(data, "session");
  if (severity && severity !== "normal") return true;
  return session.utilization >= DOCTRINE_UTILIZATION;
}

const DOCTRINE = [
  "How to work in this stretch:",
  "- Do not ration, do not cut corners, do not shorten work to save quota. Spend it to 100%. Quality is unchanged.",
  "- Sequence instead. Front-load work that survives a cut: research, reading code, design, writing the plan to a file.",
  "- Do not start edits that cannot land before the reset. Prepare them fully and say the implementation starts after the reset.",
  "- Before the window closes, leave a resumable state: commit, or write the plan and next steps to a file.",
  "- Being cut off is expected and is not a failure. After the reset, pick the task back up and carry on without re-litigating it.",
].join("\n");

export function formatUsage(data, { now = Date.now(), stale = false } = {}) {
  if (!data || typeof data !== "object") return null;

  const parts = [
    renderWindow("session (5h):", data.five_hour, now),
    renderWindow("week (7d):", data.seven_day, now),
  ].filter(Boolean);

  if (parts.length === 0) return null;

  const notes = [];

  if (needsDoctrine(data, now)) {
    const overflow = data?.extra_usage?.is_enabled === true;
    notes.push(
      overflow
        ? "extra usage credits are enabled, so work continues as paid overflow past 100%"
        : "extra usage credits are disabled, so the session hard-stops at 100%"
    );
  }

  if (stale) notes.push("figures are cached and may be out of date");

  const header = `Quota (source: Anthropic usage endpoint, refreshed every 10 min)`;
  const body = parts.join(" | ");
  const tail = notes.length > 0 ? `\n${notes.join(". ")}.` : "";
  const doctrine = needsDoctrine(data, now) ? `\n\n${DOCTRINE}` : "";

  return `${header}\n${body}${tail}${doctrine}`;
}
