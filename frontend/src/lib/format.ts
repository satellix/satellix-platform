/*
 * Oblikovanje vrednosti za prikaz. API vraca case v UTC (RFC 3339), uporabniku pa jih
 * pokazemo v njegovem lokalnem casu, kot predvideva nacrt (docs/notification-service.md §2.1).
 */

const LOCALE = "en-GB";

const dateFormat = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", year: "numeric" });
const shortDateFormat = new Intl.DateTimeFormat(LOCALE, { weekday: "short", day: "numeric", month: "short" });
const timeFormat = new Intl.DateTimeFormat(LOCALE, { hour: "2-digit", minute: "2-digit" });
const preciseTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
const utcTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "UTC",
});
const integerFormat = new Intl.NumberFormat("en-US");

type DateInput = string | number | Date;

function toDate(value: DateInput): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "17 Dec 2026" */
export function formatDate(value: DateInput): string {
  const date = toDate(value);
  return date === null ? "—" : dateFormat.format(date);
}

/** "Thu, 17 Dec" */
export function formatShortDate(value: DateInput): string {
  const date = toDate(value);
  return date === null ? "—" : shortDateFormat.format(date);
}

/** "18:30" v lokalnem casu. */
export function formatTime(value: DateInput): string {
  const date = toDate(value);
  return date === null ? "—" : timeFormat.format(date);
}

/** "18:30:05" v lokalnem casu. */
export function formatPreciseTime(value: DateInput): string {
  const date = toDate(value);
  return date === null ? "—" : preciseTimeFormat.format(date);
}

/** "17:30:05 UTC" */
export function formatUtcTime(value: DateInput): string {
  const date = toDate(value);
  return date === null ? "—" : `${utcTimeFormat.format(date)} UTC`;
}

/** "17 Dec 2026, 18:30" */
export function formatDateTime(value: DateInput): string {
  const date = toDate(value);
  return date === null ? "—" : `${dateFormat.format(date)}, ${timeFormat.format(date)}`;
}

/** Trajanje med dvema casoma: "6 min" ali "1 min 30 s". */
export function formatDuration(start: DateInput, end: DateInput): string {
  const from = toDate(start);
  const to = toDate(end);
  if (from === null || to === null) {
    return "—";
  }
  return formatSeconds(Math.max(0, Math.round((to.getTime() - from.getTime()) / 1000)));
}

/** 95 -> "1 min 35 s", 40 -> "40 s", 360 -> "6 min". */
export function formatSeconds(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.round(totalSeconds % 60);
  if (minutes === 0) {
    return `${seconds} s`;
  }
  return seconds === 0 ? `${minutes} min` : `${minutes} min ${seconds} s`;
}

/** 9812 -> "9,812" */
export function formatInteger(value: number): string {
  return integerFormat.format(value);
}

/** 46.0569 -> "46.0569° N", -14.5 -> "14.5000° W" (axis doloca crke). */
export function formatCoordinate(value: number, axis: "latitude" | "longitude", digits = 4): string {
  const letter = axis === "latitude" ? (value >= 0 ? "N" : "S") : value >= 0 ? "E" : "W";
  return `${Math.abs(value).toFixed(digits)}° ${letter}`;
}

/** Trajanje zahtevka: "43 ms" ali "1.2 s". */
export function formatLatency(durationMs: number): string {
  return durationMs < 1000 ? `${Math.round(durationMs)} ms` : `${(durationMs / 1000).toFixed(1)} s`;
}

/** Kako dolgo nazaj: "just now", "3 min ago", "2 h ago", sicer datum. */
export function formatRelative(value: DateInput, now: number = Date.now()): string {
  const date = toDate(value);
  if (date === null) {
    return "—";
  }
  const seconds = Math.round((now - date.getTime()) / 1000);
  if (seconds < 45) {
    return "just now";
  }
  if (seconds < 3600) {
    return `${Math.round(seconds / 60)} min ago`;
  }
  if (seconds < 86_400) {
    return `${Math.round(seconds / 3600)} h ago`;
  }
  return formatDate(date);
}

/** Vrednost iz kataloga je lahko null ("Unknown catalog fields are represented as null"). */
export function orUnknown(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === "" ? "Unknown" : String(value);
}
