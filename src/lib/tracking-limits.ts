/**
 * Plan and Steps tracking (Dec 12): the shapes and limits the server and the browser both
 * use. No server-only code here.
 */

/** "each": every student does it and ticks it themselves. "event": a whole-group event (a workshop, the Celebration) */
export type TrackKind = "each" | "event";

/**
 * Who is looking, which decides what each item shows:
 *  - student: a student in the group: only their own tick and "Completed" (never a count or names)
 *  - staff: the group's facilitators and admins: counts, who's still working on it, and "Mark
 *    completed for the whole group"
 *  - mentor: the group's cleared mentors: counts and names, without marking
 *  - other: anyone else who can see the group (a parent): only "Completed"
 */
export type TrackView = "student" | "staff" | "mentor" | "other";

export type TrackedItem = {
  id: string;
  title: string;
  /** The phase it's in ("Getting Started"), or "" */
  phase: string;
  kind: TrackKind;
  /** The Saturday it's due or happens, YYYY-MM-DD, or null */
  dueOn: string | null;
  /** Completed for the whole group: every student ticked it, its event Saturday has passed, or it was marked */
  completed: boolean;
  /** A facilitator or admin marked it completed (so they can undo it) */
  marked: boolean;
  /** Their own tick (students only) */
  mine: boolean;
  /** Staff and mentors only: how many students ticked it, and who's still working on it */
  progress: { done: number; total: number; stillWorking: string[] } | null;
  /** Its Saturday has passed (for staff: "date passed" on an "each" item not yet completed) */
  pastDue: boolean;
  /** A project team's step for one role (Dec 17), or null for the whole team */
  role?: string | null;
  /** Students: this step is theirs to tick (the whole team's, or their role's) */
  forMe?: boolean;
};

export const PHASE_LIMIT = 80;
export const ITEM_LIMIT = 200;
export const MAX_ITEMS = 60;

/** The checklist as the edit form sends it */
export type ChecklistRow = { id: string | null; phase: string; title: string; kind: TrackKind; dueOn: string | null };

/** "Jan 9", for a Saturday written "2027-01-09" */
export function shortDay(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
