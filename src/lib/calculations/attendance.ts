/**
 * Attendance duration, midnight-crossing, overlap, and Europe/Skopje timezone utilities.
 */

export const APP_TIMEZONE = "Europe/Skopje";

export interface TimeInterval {
  id?: string;
  clockInAt: Date | string;
  clockOutAt: Date | string | null;
}

export function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

/**
 * Compute worked minutes between clockInAt and clockOutAt minus breakMinutes.
 * Handles midnight-crossing shifts and DST transitions accurately because timestamps are UTC instants.
 */
export function calculateWorkedMinutes(
  clockInAt: Date | string,
  clockOutAt: Date | string,
  breakMinutes = 0,
): { totalMinutes: number; breakMinutes: number; workedMinutes: number } {
  const start = toDate(clockInAt).getTime();
  const end = toDate(clockOutAt).getTime();

  if (Number.isNaN(start) || Number.isNaN(end)) {
    throw new Error("Invalid clock-in or clock-out timestamp");
  }
  if (end < start) {
    throw new Error("Clock-out time cannot be earlier than clock-in time");
  }

  const safeBreak = Math.max(0, Math.floor(breakMinutes));
  const totalMinutes = Math.floor((end - start) / 60000);
  const workedMinutes = Math.max(0, totalMinutes - safeBreak);

  return {
    totalMinutes,
    breakMinutes: safeBreak,
    workedMinutes,
  };
}

/**
 * Split total worked minutes into regular and overtime minutes given a daily threshold (default 8h = 480m).
 */
export function splitOvertimeMinutes(
  workedMinutes: number,
  thresholdHours = 8,
): { regularMinutes: number; overtimeMinutes: number } {
  const safeWorked = Math.max(0, Math.floor(workedMinutes));
  const thresholdMins = Math.max(0, Math.round(thresholdHours * 60));
  return {
    regularMinutes: Math.min(safeWorked, thresholdMins),
    overtimeMinutes: Math.max(0, safeWorked - thresholdMins),
  };
}

/**
 * Check if a candidate attendance interval overlaps any existing intervals for the same employee.
 */
export function hasAttendanceOverlap(
  candidate: TimeInterval,
  existing: TimeInterval[],
): boolean {
  const candStart = toDate(candidate.clockInAt).getTime();
  const candEnd = candidate.clockOutAt
    ? toDate(candidate.clockOutAt).getTime()
    : Number.POSITIVE_INFINITY;

  for (const item of existing) {
    if (candidate.id && item.id && candidate.id === item.id) continue;
    const start = toDate(item.clockInAt).getTime();
    const end = item.clockOutAt
      ? toDate(item.clockOutAt).getTime()
      : Number.POSITIVE_INFINITY;

    if (start < candEnd && end > candStart) {
      return true;
    }
  }
  return false;
}

/**
 * Check whether an open attendance session should be flagged as missing clock-out.
 */
export function isMissingClockOut(
  clockInAt: Date | string,
  clockOutAt: Date | string | null,
  now: Date = new Date(),
  maxHours = 14,
): boolean {
  if (clockOutAt) return false;
  const elapsedMs = now.getTime() - toDate(clockInAt).getTime();
  return elapsedMs > maxHours * 3600 * 1000;
}

/**
 * Format a UTC Date/ISO string as YYYY-MM-DD in Europe/Skopje timezone.
 */
export function getSkopjeDateString(value: Date | string = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(toDate(value));

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Format a UTC Date/ISO string for display in Europe/Skopje timezone.
 */
function getSkopjeParts(value: Date | string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(toDate(value));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    day: get("day"),
    month: get("month"),
    year: get("year"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

export function formatSkopjeDateTime(
  value: Date | string | null | undefined,
  locale: "mk" | "en" = "mk",
): string {
  if (!value) return "—";
  const { day, month, year, hour, minute } = getSkopjeParts(value);
  return locale === "mk"
    ? `${day}.${month}.${year} г., во ${hour}:${minute}`
    : `${day}/${month}/${year}, ${hour}:${minute}`;
}

export function formatSkopjeTime(
  value: Date | string | null | undefined,
  locale: "mk" | "en" = "mk",
): string {
  if (!value) return "—";
  const { hour, minute } = getSkopjeParts(value);
  void locale;
  return `${hour}:${minute}`;
}

export function formatMinutesAsHours(minutes: number): string {
  const safe = Math.max(0, Math.floor(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}
