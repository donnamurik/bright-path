import { supabase as adminDb } from "@/lib/clients";
import type { Profile } from "@/lib/roles";
import { mentorCleared } from "@/lib/roles";

/*
 * Huddles (Dec 15): a short virtual meeting the week before a
 * Saturday. Peer leaders meet 6:00 to 6:30 p.m., then mentors (industry and college together)
 * 6:30 to 7:00 p.m., the same evening. Admins set each Saturday's huddle date on the Schedule
 * (program_days.huddle_day); the times are the program's fixed times. Mentors who miss one must
 * watch the recording; peer leaders are asked to. The join link comes by email (not decided yet).
 * Server only.
 */

export type HuddleWho = "peer leaders" | "mentors";

const TIMES: Record<HuddleWho, string> = {
  "peer leaders": "6:00 to 6:30 PM",
  mentors: "6:30 to 7:00 PM",
};

export type Huddle = {
  /** The huddle's local day, "2027-01-06" */
  day: string;
  /** The Saturday it prepares for */
  saturday: string;
  /** That Saturday's theme or session name, if it has one */
  title: string | null;
  /** Who meets when, only the parts this person attends */
  times: { who: HuddleWho; time: string }[];
};

/**
 * Which huddles this person attends: cleared mentors theirs, peer leaders theirs, facilitators
 * and admins both (to know what's planned). Everyone else none.
 */
export function huddleWho(profile: Profile): HuddleWho[] {
  if (profile.role === "admin" || profile.role === "instructor") return ["peer leaders", "mentors"];
  if (profile.role === "mentor") return mentorCleared(profile) ? ["mentors"] : [];
  if (profile.role === "student" && profile.is_peer_leader) return ["peer leaders"];
  return [];
}

/** The huddles from today on, for this person (empty if they attend none). Throws if the database fails. */
export async function getUpcomingHuddles(profile: Profile, today: string): Promise<Huddle[]> {
  const who = huddleWho(profile);
  if (who.length === 0) return [];
  const { data, error } = await adminDb
    .from("program_days")
    .select("day, theme, session_name, skill, spotlight, good_to_know, challenge, huddle_day")
    .gte("huddle_day", today)
    .order("huddle_day");
  if (error) {
    console.error("Loading huddles failed:", error.message);
    throw new Error("Loading huddles failed");
  }
  // Only Saturdays on the timeline: a day whose details were all cleared drops its huddle too (code review)
  const onTimeline = (data ?? []).filter(
    (d) =>
      new Date(`${d.day as string}T12:00:00Z`).getUTCDay() === 6 &&
      (d.theme || d.session_name || d.skill || d.spotlight || d.good_to_know || d.challenge),
  );
  return onTimeline.map((d) => ({
    day: d.huddle_day as string,
    saturday: d.day as string,
    title: ((d.session_name as string | null) || (d.theme as string | null)) ?? null,
    times: who.map((w) => ({ who: w, time: TIMES[w] })),
  }));
}

/** "Mon, Nov 16", for a local day written "2026-11-16" */
export function huddleDate(day: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(
    new Date(`${day}T12:00:00Z`),
  );
}
