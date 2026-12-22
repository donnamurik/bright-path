import { supabase as adminDb } from "@/lib/clients";
import { PROFILE_FIELDS, type Profile } from "@/lib/roles";
import { getNextSession } from "@/lib/student-home";
import { getMyGroups, type MyGroup } from "@/lib/groups";
import { getProfileBadges } from "@/lib/badges";
import type { Badge } from "@/lib/badge-art";
import type { ScheduleItem } from "@/lib/schedule";

/**
 * My Children (option B): a parent's linked children, and for the one
 * chosen, their next session, their badges (only what they show on their profile, the same rule as
 * elsewhere) and their groups with their facilitators and cleared mentors. Never their projects, group
 * chats, My Path or anyone's contact details. Only ever loads a child linked to this parent.
 */
export type ChildTab = { id: string; name: string };

export type ChildDetails = {
  child: ChildTab;
  next: ScheduleItem | null | undefined;
  groups: MyGroup[] | null;
  badges: Badge[];
};

/** The parent's children, by first name. null if they couldn't be loaded. */
export async function getChildTabs(parentId: string): Promise<{ tabs: ChildTab[]; profiles: Map<string, Profile> } | null> {
  // Read the links directly: myChildren() turns a failure into "no children", which would tell a
  // linked parent to email the Program Office during an outage (from the code review)
  const links = await adminDb.from("guardian_links").select("student_id").eq("parent_id", parentId);
  if (links.error) {
    console.error("Loading a parent's children failed:", links.error.message);
    return null;
  }
  const ids = links.data.map((l) => l.student_id as string);
  if (ids.length === 0) return { tabs: [], profiles: new Map() };
  const { data, error } = await adminDb.from("profiles").select(PROFILE_FIELDS).in("id", ids).eq("role", "student").order("first_name");
  if (error) {
    console.error("Loading a parent's children failed:", error.message);
    return null;
  }
  const rows = (data ?? []) as unknown as Profile[];
  return {
    tabs: rows.map((p) => ({ id: p.id, name: p.nickname || p.first_name })),
    profiles: new Map(rows.map((p) => [p.id, p])),
  };
}

/** One child's page. `child` must come from getChildTabs for this parent. */
export async function getChildDetails(child: Profile, viewingAs: boolean): Promise<ChildDetails> {
  const [next, groups, badges] = await Promise.all([
    getNextSession(child),
    getMyGroups(child),
    getProfileBadges(child.id, viewingAs),
  ]);
  return {
    child: { id: child.id, name: child.nickname || child.first_name },
    next,
    groups,
    badges: [...badges].sort((a, b) => b.day.localeCompare(a.day)),
  };
}
