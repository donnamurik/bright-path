/**
 * Date filters in Eastern time (project rule: times are shown in Eastern time), shared by the
 * admin pages with "From" and "To" dates: the audit log and the message log.
 * No server-only code here, so it's quick to test.
 */

/** A real calendar date written YYYY-MM-DD (so "2026-13-01" or "2026-02-30" is turned away) */
export function isRealDay(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Midnight at the start of a local date, as a time the database understands.
 * Eastern time is 5 hours behind UTC in winter and 4 in summer. Each is tried, and the one that is
 * really midnight in local time on that date wins, so the two days the clocks change (in March
 * and November, at 2 AM) are right too.
 */
export function localMidnight(day: string): string {
  const local = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  });
  for (const offsetHours of [5, 4]) {
    const candidate = new Date(Date.parse(`${day}T00:00:00Z`) + offsetHours * 3600_000);
    const parts = Object.fromEntries(local.formatToParts(candidate).map((p) => [p.type, p.value]));
    if (`${parts.year}-${parts.month}-${parts.day}` === day && parts.hour === "00") return candidate.toISOString();
  }
  return new Date(Date.parse(`${day}T05:00:00Z`)).toISOString(); // not reached: days are checked first
}

/**
 * A date and time typed in Eastern time ("2027-01-09" and "10:00") as a time the database
 * understands, for the admin Sessions page. The same approach as localMidnight: each possible
 * offset (5 hours in winter, 4 in summer) is tried, and the one that really shows that time in
 * local time wins. null if the date isn't real or is before 2000 ("0027" would otherwise be read as
 * 1927), or if the time doesn't exist that day (2:30 a.m. when the clocks go forward).
 */
export function localToUtc(day: string, time: string): string | null {
  if (!isRealDay(day) || Number(day.slice(0, 4)) < 2000) return null;
  const t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!t) return null;
  const local = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  for (const offsetHours of [5, 4]) {
    const candidate = new Date(Date.parse(`${day}T${time}:00Z`) + offsetHours * 3600_000);
    const parts = Object.fromEntries(local.formatToParts(candidate).map((p) => [p.type, p.value]));
    if (`${parts.year}-${parts.month}-${parts.day}` === day && `${parts.hour}:${parts.minute}` === time) {
      return candidate.toISOString();
    }
  }
  return null;
}

/** A moment as the date and time a local clock shows ("2027-01-09", "10:00"), for date and time boxes */
export function utcToLocal(iso: string): { date: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** The day after a YYYY-MM-DD date */
export function nextDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** A page number from the address (?page=2), or 1 if it's missing or invalid */
export function readPage(value: string | undefined): number {
  const page = Number.parseInt(value ?? "1", 10);
  return Number.isFinite(page) && page > 0 && page < 1000 ? page : 1;
}
