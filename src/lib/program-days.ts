import { supabase as adminDb } from "@/lib/clients";
import type { ProgramDay } from "@/lib/program-day-limits";
import { inSessionHours, isQuietHours, localDate, type QuietFor } from "@/lib/quiet-hours";

export type { ProgramDay } from "@/lib/program-day-limits";

/*
 * Bright Path Saturdays, loaded on the server only. The type, limits and helpers the
 * browser also uses are in program-day-limits.ts.
 */

/** The program days for these local days (only the ones that have details). Throws if the database fails. */
export async function getProgramDays(days: string[]): Promise<Map<string, ProgramDay>> {
  const wanted = [...new Set(days)];
  if (wanted.length === 0) return new Map();
  const { data, error } = await adminDb
    .from("program_days")
    .select("day, theme, session_name, skill, spotlight, good_to_know, huddle_day, challenge")
    .in("day", wanted);
  if (error) {
    console.error("Loading program days failed:", error.message);
    throw new Error("Loading program days failed");
  }
  return new Map(
    (data ?? []).map((d) => [
      d.day as string,
      {
        day: d.day as string,
        theme: (d.theme as string | null) || null,
        sessionName: (d.session_name as string | null) || null,
        skill: (d.skill as string | null) || null,
        spotlight: (d.spotlight as string | null) || null,
        goodToKnow: (d.good_to_know as string | null) || null,
        huddleDay: (d.huddle_day as string | null) || null,
        challenge: (d.challenge as string | null) || null,
      },
    ]),
  );
}

/**
 * Is it quiet hours right now, including Bright Path sessions? The database is asked
 * only when it matters: a Saturday between 10:00 and 2:30. It's a Bright Path day if any session on
 * the Schedule starts that local day (so a moved session counts even without details), or the
 * day has program day details. If the check fails, it counts as a session day: quieter is safer.
 */
export async function isQuietHoursNow(at: Date = new Date(), who: QuietFor = "student"): Promise<boolean> {
  // Adults: only nights, so no need to look up the day
  if (who === "adult") return isQuietHours(at, false, "adult");
  if (isQuietHours(at)) return true;
  if (!inSessionHours(at)) return false;
  const today = localDate(at);
  const hours = (h: number) => new Date(at.getTime() + h * 3_600_000).toISOString();
  const [details, sessions] = await Promise.all([
    adminDb.from("program_days").select("day").eq("day", today).maybeSingle(),
    // Sessions starting within a day either side, then kept only if they start on this local day
    adminDb.from("sessions").select("starts_at").gte("starts_at", hours(-24)).lte("starts_at", hours(24)),
  ]);
  if (details.error || sessions.error) {
    console.error("Quiet hours: loading the day's sessions failed, so it counts as a session:", (details.error ?? sessions.error)!.message);
    return true;
  }
  const sessionToday = (sessions.data ?? []).some((s) => localDate(new Date(s.starts_at as string)) === today);
  return isQuietHours(at, sessionToday || details.data !== null);
}

/**
 * This season's Bright Path Saturdays (the Schedule's timeline), in order. A season is the
 * program year, August 1 to July 31, so last year's days drop off. Only Saturdays that have
 * details count: a weekday opened in "Day Details", or a day whose details were all cleared, gets no
 * dot (from the code review). today is a local day, YYYY-MM-DD. Throws if the database fails.
 */
export async function getSeasonDays(today: string): Promise<{ day: string; theme: string | null }[]> {
  const year = Number(today.slice(0, 4));
  const startYear = Number(today.slice(5, 7)) >= 8 ? year : year - 1;
  const { data, error } = await adminDb
    .from("program_days")
    .select("day, theme, session_name, skill, spotlight, good_to_know, challenge")
    .gte("day", `${startYear}-08-01`)
    .lte("day", `${startYear + 1}-07-31`)
    .order("day");
  if (error) {
    console.error("Loading the season failed:", error.message);
    throw new Error("Loading the season failed");
  }
  return (data ?? [])
    .filter((d) => new Date(`${d.day as string}T12:00:00Z`).getUTCDay() === 6)
    .filter((d) => d.theme || d.session_name || d.skill || d.spotlight || d.good_to_know || d.challenge)
    .map((d) => ({ day: d.day as string, theme: (d.theme as string | null) || null }));
}

/**
 * This season's Capstone Challenge milestones (Dec 17), for a project team's page: each Saturday
 * that has one, in order. Throws if the database fails.
 */
export async function getChallengeMilestones(today: string): Promise<{ day: string; challenge: string }[]> {
  const year = Number(today.slice(0, 4));
  const startYear = Number(today.slice(5, 7)) >= 8 ? year : year - 1;
  const { data, error } = await adminDb
    .from("program_days")
    .select("day, challenge")
    .gte("day", `${startYear}-08-01`)
    .lte("day", `${startYear + 1}-07-31`)
    .not("challenge", "is", null)
    .order("day");
  if (error) {
    console.error("Loading the Capstone Challenge milestones failed:", error.message);
    throw new Error("Loading the Capstone Challenge milestones failed");
  }
  return (data ?? []).map((d) => ({ day: d.day as string, challenge: d.challenge as string }));
}
