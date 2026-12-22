import { cache } from "react";
import { supabase as adminDb } from "@/lib/clients";
import { mentorCleared, type Profile } from "@/lib/roles";
import { throwIfTimedOut } from "@/lib/time-limits";

/**
 * Which groups (classes) a person is connected to, the same as the database's rules in
 * supabase/policies.sql. Used by News (can_see_class) and Community (can_see_community,
 * which adds mentors). One copy here, so a change only has to be made once.
 *
 * Works from the profile (not the login) so admin "View as" shows what that
 * role really sees. Returns null for admins, meaning every group.
 *  - facilitators: the groups they facilitate
 *  - students: the groups they're in
 *  - parents: their children's groups
 *  - mentors: the groups they're assigned to (class_mentors), plus their mentees'
 *    groups when includeMentees is true (Community)
 *
 * If the database fails, it throws, so pages show "couldn't load" instead of wrongly saying
 * "you're not in a group yet".
 *
 * kinds: "groups" (the default) is career groups and project teams (Dec 17); "career" is career
 * groups only; "all" adds the morning peer groups, which only the group chats use (Dec 16).
 * Admins' null still means every group, so admin paths that read classes directly filter the
 * kind themselves.
 */
export async function connectedClassIds(
  profile: Profile,
  { includeMentees, kinds = "groups" }: { includeMentees: boolean; kinds?: "career" | "groups" | "all" },
): Promise<string[] | null> {
  const ids = await allConnectedClassIds(profile, includeMentees);
  if (ids === null || ids.length === 0 || kinds === "all") return ids;
  const kindOf = await groupKinds();
  const keep = kinds === "career" ? ["career"] : ["career", "team"];
  return ids.filter((id) => keep.includes(kindOf.get(id) ?? "career"));
}

/** Every group that isn't a career group, with its kind ("peer" or "team"), once per page visit. Throws if the database fails. */
const groupKinds = cache(async (): Promise<Map<string, string>> => {
  const { data, error } = await adminDb.from("classes").select("id, kind").neq("kind", "career");
  if (error) {
    console.error("Loading group kinds failed:", error.message);
    throwIfTimedOut();
    throw new Error("Loading group kinds failed");
  }
  return new Map((data ?? []).map((r) => [r.id as string, r.kind as string]));
});

async function allConnectedClassIds(profile: Profile, includeMentees: boolean): Promise<string[] | null> {
  switch (profile.role) {
    case "admin":
      return null;
    case "instructor":
      return column("class_instructors", "class_id", "instructor_id", [profile.id]);
    case "student":
      return column("enrollments", "class_id", "student_id", [profile.id]);
    case "parent":
      return classIdsOfStudents(await column("guardian_links", "student_id", "parent_id", [profile.id]));
    case "mentor": {
      // No groups until their training is complete
      if (!mentorCleared(profile)) return [];
      if (!includeMentees) return column("class_mentors", "class_id", "mentor_id", [profile.id]);
      const [assigned, mentees] = await Promise.all([
        column("class_mentors", "class_id", "mentor_id", [profile.id]),
        column("mentor_links", "student_id", "mentor_id", [profile.id]),
      ]);
      return [...new Set([...assigned, ...(await classIdsOfStudents(mentees))])];
    }
    default:
      return [];
  }
}

/** One column of the rows whose `match` is one of these ids, without repeats. Throws if the database fails. */
async function column(table: string, pick: string, match: string, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const { data, error } = await adminDb.from(table).select(pick).in(match, ids);
  if (error) {
    console.error(`Loading ${table} failed:`, error.message);
    throwIfTimedOut(); // slow, not broken: "This is taking longer than usual"
    throw new Error(`Loading ${table} failed`);
  }
  return [...new Set((data as unknown as Record<string, string>[]).map((r) => r[pick]))];
}

function classIdsOfStudents(studentIds: string[]): Promise<string[]> {
  return column("enrollments", "class_id", "student_id", studentIds);
}

/**
 * A parent's children (their profile ids), for which posts are their child's. If the lookup fails
 * it returns none, rather than breaking the page.
 */
export const myChildren = cache(async (parentId: string): Promise<string[]> => {
  // Looked up once per page visit, however many times it's asked for (from the code review, Nov 28)
  return column("guardian_links", "student_id", "parent_id", [parentId]).catch(() => []);
});
