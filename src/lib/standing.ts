import { supabase as adminDb } from "@/lib/clients";
import { canBeSuspended } from "@/lib/consequences";
import type { Profile } from "@/lib/roles";

/**
 * A student's standing (part 2): whether their posting is paused (account_actions),
 * and, for admins, their history of flagged and reported posts and comments, so they can see a
 * pattern before deciding on a suspension. Read with the secret key on the server, after the
 * caller has checked who's asking. Only students can be suspended, so callers look up students
 * only.
 */

/** Active = a suspension that hasn't ended and wasn't lifted */
function activeSuspensions() {
  return adminDb
    .from("account_actions")
    .select("id, person_id, ends_at, created_at, admin_id")
    .eq("action", "suspend")
    .is("lifted_at", null)
    .gt("ends_at", new Date().toISOString());
}

/**
 * May this person post, comment or react right now? "paused" while suspended; "error" if it
 * couldn't be checked (then nothing is saved, and they're asked to try again).
 */
export async function postingState(profile: Profile): Promise<"ok" | "paused" | "error"> {
  if (!canBeSuspended(profile.role)) return "ok";
  const { data, error } = await activeSuspensions().eq("person_id", profile.id).limit(1);
  if (error) {
    console.error("Checking for a suspension failed:", error.message);
    return "error";
  }
  return data.length > 0 ? "paused" : "ok";
}

/** For the student themselves: when their posting pause ends, or null. */
export async function getPausedUntil(profile: Profile): Promise<string | null> {
  if (!canBeSuspended(profile.role)) return null;
  const { data, error } = await activeSuspensions().eq("person_id", profile.id).order("ends_at", { ascending: false }).limit(1);
  if (error) console.error("Loading a student's suspension failed:", error.message);
  return (data?.[0]?.ends_at as string | undefined) ?? null;
}

export type Standing = {
  /**
   * Their Community posts and comments that automatic checks held or blocked, ever. Not counted:
   * safety holds (sharing that they're struggling isn't breaking a rule), items staff allowed as
   * fine, and a photo's description (so one post counts once).
   */
  flagged: number;
  /** Their posts and comments that were reported, ever: each item once, not counting dismissed reports */
  reported: number;
  /** When their current posting pause ends, or null */
  pausedUntil: string | null;
};

/** How many of this student's posts, comments and chat messages automatic checks flagged (see Standing.flagged) */
async function countFlagged(personId: string): Promise<number> {
  const { count, error } = await adminDb
    .from("moderation_checks")
    .select("id", { count: "exact", head: true })
    .eq("author_id", personId)
    .in("kind", ["post", "comment", "message"])
    .in("outcome", ["held", "blocked"])
    // Not safety signals, and not students' photos waiting for a staff member (Dec 9): those aren't flags
    .not("category", "in", "(safety,photo)")
    .or("review_action.is.null,review_action.neq.allow")
    .not("location", "like", "%(photo description)");
  if (error) console.error("Counting flagged items failed:", error.message);
  return count ?? 0;
}

/** How many of this student's posts and comments were reported (see Standing.reported) */
async function countReported(personId: string): Promise<number> {
  const { data, error } = await adminDb
    .from("reports")
    .select("kind, post_id, comment_id")
    .eq("author_id", personId)
    .neq("status", "dismissed")
    .limit(1000);
  if (error) console.error("Counting reported items failed:", error.message);
  return new Set((data ?? []).map((r) => `${r.kind}:${r.kind === "post" ? r.post_id : r.comment_id}`)).size;
}

/**
 * For admins on Review: each student's history and current suspension (only those with any).
 * Pass students only: adults are handled by staff directly (decided Nov 19).
 */
export async function getStandings(studentIds: (string | null)[]): Promise<Map<string, Standing>> {
  const wanted = [...new Set(studentIds.filter((id): id is string => !!id))];
  if (wanted.length === 0) return new Map();
  const [counts, paused] = await Promise.all([
    Promise.all(wanted.map(async (id) => [id, await countFlagged(id), await countReported(id)] as const)),
    activeSuspensions().in("person_id", wanted),
  ]);
  if (paused.error) console.error("Loading suspensions failed:", paused.error.message);
  const result = new Map<string, Standing>();
  for (const [id, flagged, reported] of counts) {
    const ends = (paused.data ?? [])
      .filter((p) => p.person_id === id)
      .map((p) => p.ends_at as string)
      .sort()
      .at(-1);
    if (flagged > 0 || reported > 0 || ends) result.set(id, { flagged, reported, pausedUntil: ends ?? null });
  }
  return result;
}

export type ActiveSuspension = { id: string; personId: string; endsAt: string; createdAt: string };

/** Every suspension in effect right now, ending soonest first, for "Suspended now" on Review. null if it can't load. */
export async function getActiveSuspensions(): Promise<ActiveSuspension[] | null> {
  const { data, error } = await activeSuspensions().order("ends_at", { ascending: true });
  if (error) {
    console.error("Loading suspensions failed:", error.message);
    return null;
  }
  return data.map((s) => ({
    id: s.id as string,
    personId: s.person_id as string,
    endsAt: s.ends_at as string,
    createdAt: s.created_at as string,
  }));
}
