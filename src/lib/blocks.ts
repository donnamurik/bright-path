import { supabase as adminDb } from "@/lib/clients";
import type { Profile, Role } from "@/lib/roles";

/**
 * Blocks. A student can block another student only as part of a report (who can
 * block whom is in community-rules.ts). Read with the secret key on the server, like the
 * Community feed, so admin "View as" shows what that person really sees. Nobody is ever
 * shown who blocked THEM.
 *
 * A block only counts while BOTH people are students: if one later becomes a mentor or
 * facilitator, adults' posts must reach every student again. Parents, mentors, facilitators and
 * admins are never in a block, so nothing is looked up for them.
 */

/** The people this person blocked, newest first, or null if the list couldn't be loaded. */
export async function getMyBlocks(profileId: string): Promise<string[] | null> {
  const { data, error } = await adminDb
    .from("blocks")
    .select("blocked_id")
    .eq("blocker_id", profileId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Loading a block list failed:", error.message);
    return null;
  }
  return data.map((r) => r.blocked_id as string);
}

/**
 * The students whose posts and comments this person doesn't see in Community: everyone they
 * blocked, and everyone who blocked them (a block works both ways). Empty for anyone who
 * isn't a student. null if it couldn't be loaded: then the feed shows nothing rather than
 * risk showing blocked students' posts (the safer answer).
 */
export async function hiddenPeople(profile: Profile): Promise<string[] | null> {
  if (profile.role !== "student") return [];
  const { data, error } = await adminDb
    .from("blocks")
    .select("blocker_id, blocked_id")
    .or(`blocker_id.eq.${profile.id},blocked_id.eq.${profile.id}`);
  if (error) {
    console.error("Loading block lists failed:", error.message);
    return null;
  }
  const others = [...new Set(data.map((r) => (r.blocker_id === profile.id ? r.blocked_id : r.blocker_id) as string))];
  if (others.length === 0) return [];

  // Only people who are still students
  const { data: students, error: roleError } = await adminDb
    .from("profiles")
    .select("id")
    .in("id", others)
    .eq("role", "student");
  if (roleError) {
    console.error("Loading block lists failed:", roleError.message);
    return null;
  }
  return students.map((s) => s.id as string);
}

/**
 * Is there a block between these two people, either way? Then neither can comment on,
 * react to or report the other's posts and comments. Only students can be in a block, so for
 * anyone else the answer is no without a lookup. If the check fails, the answer is yes (safer).
 */
export async function blockedEitherWay(one: { id: string; role: Role }, other: { id: string; role: Role }): Promise<boolean> {
  if (one.id === other.id || one.role !== "student" || other.role !== "student") return false;
  const { data, error } = await adminDb
    .from("blocks")
    .select("id")
    .or(`and(blocker_id.eq.${one.id},blocked_id.eq.${other.id}),and(blocker_id.eq.${other.id},blocked_id.eq.${one.id})`)
    .limit(1);
  if (error) {
    console.error("Checking for a block failed:", error.message);
    return true;
  }
  return data.length > 0;
}

/** Saves a block that comes with a report. Returns false if it couldn't be saved. */
export async function saveBlock(blockerId: string, blockedId: string, reportId: string): Promise<boolean> {
  const { error } = await adminDb
    .from("blocks")
    .upsert({ blocker_id: blockerId, blocked_id: blockedId, report_id: reportId }, { onConflict: "blocker_id,blocked_id" });
  if (error) console.error("Saving a block failed:", error.message);
  return !error;
}
