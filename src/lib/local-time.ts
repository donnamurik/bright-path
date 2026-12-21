/**
 * Dates and times in Eastern time (project rule: times are shown in Eastern time), shared
 * by the group pages and the Schedule. No server-only code here.
 */
const LOCAL_TZ = "America/New_York";

/** "Saturday, Nov 28" */
export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: LOCAL_TZ, weekday: "long", month: "short", day: "numeric" }).format(new Date(iso));
}

/** "10:00 AM" */
export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: LOCAL_TZ, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

/** "2026-11-23": the day in local time, for comparing days */
export function localDay(iso: string | Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: LOCAL_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}
