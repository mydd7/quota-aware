export function isUsageWindow(value) {
  return Number.isFinite(value?.utilization) && value.utilization >= 0;
}

export function hasCurrentUsage(data, now) {
  const windows = [data?.five_hour, data?.seven_day].filter(isUsageWindow);
  return windows.length > 0 && !windows.some((window) => Date.parse(window.resets_at) <= now);
}
