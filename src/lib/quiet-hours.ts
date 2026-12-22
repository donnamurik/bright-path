/**
 * Quiet hours: no new-message alerts and no texts at these times. On
 * from the start for everyone (Settled Plan, Nov 15: at night and during school hours).
 *
 * Chosen on Nov 30, and split by who it's for on Dec 8:
 *  - nights, 7 pm to 7 am, every day: for EVERYONE (the Bright Path site's rule for texts). Friday
 *    and Saturday nights start at 9 pm instead (Dec 11)
 *  - school hours, 7 am to 3 pm, Monday to Friday: STUDENTS only
 *  - Bright Path sessions, 10:00 am to 2:30 pm, on the season's Saturdays only (a Saturday with a
 *    session on the Schedule, or with program day details): STUDENTS only
 * So students get alerts only 3 pm to 7 pm on weekdays and 7 am to 7 pm on weekends (except during a
 * session); adults (parents, facilitators, mentors, admins) from 7 am to 7 pm every day. Safety
 * alerts to staff aren't alerts in this sense: they always go out, even at night. Times are in
 * Eastern time. School holidays aren't known to the app, so weekdays count as school days.
 *
 * A message that arrives during quiet hours waits in the app: no catch-up alert is sent later,
 * so nothing is designed to pull them back (Settled Plan).
 * No server-only code here, so it's quick to test (tests/quiet-hours.unit.spec.ts). The server
 * check that looks up the session days is isQuietHoursNow in src/lib/program-days.ts.
 */

export const QUIET_HOURS = {
  /** Nights: from 19:00 to 07:00, every day */
  nightStart: 19,
  nightEnd: 7,
  /** Friday and Saturday nights start later, at 21:00 (Dec 11) */
  weekendNightStart: 21,
  /** School hours: from 07:00 to 15:00, Monday to Friday */
  schoolStart: 7,
  schoolEnd: 15,
  /** Bright Path sessions: from 10:00 to 14:30 (minutes after midnight), on program days */
  sessionStart: 10 * 60,
  sessionEnd: 14 * 60 + 30,
} as const;

/** Who the quiet hours are for: students have school hours and Bright Path Saturdays too; adults only nights */
export type QuietFor = "student" | "adult";

export function quietFor(role: string): QuietFor {
  return role === "student" ? "student" : "adult";
}

/** How quiet hours are described on the Notification Settings page, for students, adults and parents */
export const QUIET_HOURS_TEXT: Record<QuietFor | "parent", string> = {
  student: "No alerts at night (7 pm to 7 am, or 9 pm to 7 am on Friday and Saturday nights), from 7 am to 3 pm on weekdays (school hours), or from 10 am to 2:30 pm on Bright Path Saturdays. Anything that arrives then waits for you in the app.",
  adult: "No alerts at night (7 pm to 7 am, or 9 pm to 7 am on Friday and Saturday nights). Anything that arrives then waits for you in the app. (Students also get none during school hours or Bright Path Saturdays.)",
  // Parents get no new-message alerts (they aren't in chats); emails from the Bright Path team can come any time
  parent: "Parents don't get new-message alerts. Your child gets none at night, during school hours or during Bright Path Saturdays.",
};

/** The students' quiet hours, short, for error messages (texts go to students) */
export const QUIET_HOURS_SHORT = "7 pm to 7 am (9 pm on Fridays and Saturdays), 7 am to 3 pm on weekdays, and 10 am to 2:30 pm on Bright Path Saturdays";

/** The local date (YYYY-MM-DD), weekday (0 Sunday to 6 Saturday) and minutes after midnight */
function localTime(at: Date): { date: string; day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const hour = Number(get("hour") || 0) % 24;
  const minute = Number(get("minute") || 0);
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday") || "Sun");
  return { date: `${get("year")}-${get("month")}-${get("day")}`, day, minutes: hour * 60 + minute };
}

/** The local date (YYYY-MM-DD) at this time, to look up whether it's a program day */
export function localDate(at: Date = new Date()): string {
  return localTime(at).date;
}

/** Is this a Saturday during a session's hours (10:00 to 2:30)? Only matters on a Bright Path day. */
export function inSessionHours(at: Date = new Date()): boolean {
  const { day, minutes } = localTime(at);
  return day === 6 && minutes >= QUIET_HOURS.sessionStart && minutes < QUIET_HOURS.sessionEnd;
}

/**
 * Is it quiet hours at this time, for a student or an adult? programDay: whether this local day is a
 * Bright Path day (the server looks it up, see isQuietHoursNow).
 */
export function isQuietHours(at: Date = new Date(), programDay = false, who: QuietFor = "student"): boolean {
  const { day, minutes } = localTime(at);
  const hour = Math.floor(minutes / 60);
  const start = day === 5 || day === 6 ? QUIET_HOURS.weekendNightStart : QUIET_HOURS.nightStart;
  const night = hour >= start || hour < QUIET_HOURS.nightEnd;
  const weekday = day >= 1 && day <= 5;
  const school = weekday && hour >= QUIET_HOURS.schoolStart && hour < QUIET_HOURS.schoolEnd;
  if (night) return true;
  if (who === "adult") return false;
  const session = programDay && inSessionHours(at);
  return school || session;
}
