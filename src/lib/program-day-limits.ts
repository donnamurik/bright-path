/**
 * Bright Path Saturdays: what each program day is about, the same for every group
 * (skills from the skill badges). Each group's session on
 * that local day shows it. Program information, not personal information.
 * No server-only code here, so the admin form in the browser can use it too.
 */
export type ProgramDay = {
  /** The local day, "2027-01-09" */
  day: string;
  theme: string | null;
  /** The session's own name, "Find Your Voice" */
  sessionName: string | null;
  skill: string | null;
  /** A career field value ("tech"), or null for every field / each team's own */
  spotlight: string | null;
  goodToKnow: string | null;
  /** The Saturday's Capstone Challenge milestone (Dec 17, from the Bright Path prototype), or null */
  challenge?: string | null;
  /** The huddle's local day, the week before (Dec 15), or null */
  huddleDay?: string | null;
};

/** Limits, the same as the database's */
export const PROGRAM_DAY_LIMITS = { theme: 60, sessionName: 60, skill: 60, goodToKnow: 300, challenge: 200 } as const;

/** Does this day say anything worth showing? */
export function hasDetails(d: ProgramDay | null | undefined): d is ProgramDay {
  return !!d && !!(d.theme || d.sessionName || d.skill || d.spotlight || d.goodToKnow || d.challenge);
}
