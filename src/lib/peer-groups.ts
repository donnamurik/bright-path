import { supabase as adminDb } from "@/lib/clients";
import { cards, type Person } from "@/lib/groups";
import type { Profile } from "@/lib/roles";
import { getSeasonDays } from "@/lib/program-days";
import { throwIfTimedOut } from "@/lib/time-limits";
import { isUuid } from "@/lib/text";

/*
 * Morning peer groups (Dec 15 and 16): about 10 to 12 students, mixed
 * grades and schools, the same all season, each led by a peer leader (a student with the Peer Leader
 * tag, who is also one of its students). A peer group is a classes row with kind = 'peer'
 * (supabase/add-peer-groups.sql): its students share a group chat and see each other's names, like a
 * career group, and it stays out of the Schedule, Projects and the rest (connectedClassIds).
 * Admins manage them (/admin/peer-groups). Each student sees their peer group as a card on My Groups
 * (Dec 16, not its own menu item), and its page under My Groups has its students, its chat and,
 * for its peer leader, their attendance follow-up. Server only.
 */

export type PeerGroup = {
  id: string;
  name: string;
  leader: Person | null;
  leaderId: string | null;
  students: Person[];
};

function failed(what: string, message: string): never {
  console.error(`Loading ${what} failed:`, message);
  throwIfTimedOut();
  throw new Error(`Loading ${what} failed`);
}

/** Peer groups with their leaders and students, by name. Only these ids, or all of them. Throws if the database fails. */
async function loadPeerGroups(viewer: Profile, onlyIds?: string[]): Promise<PeerGroup[]> {
  let q = adminDb.from("classes").select("id, name, leader_id").eq("kind", "peer").order("name");
  if (onlyIds) {
    if (onlyIds.length === 0) return [];
    q = q.in("id", onlyIds);
  }
  const { data: groups, error } = await q;
  if (error) failed("peer groups", error.message);
  const ids = (groups ?? []).map((g) => g.id as string);
  if (ids.length === 0) return [];
  const { data: members, error: membersError } = await adminDb.from("enrollments").select("class_id, student_id").in("class_id", ids);
  if (membersError) failed("peer group students", membersError.message);
  const names = await cards(viewer, [
    ...(members ?? []).map((m) => m.student_id as string),
    ...(groups ?? []).flatMap((g) => (g.leader_id ? [g.leader_id as string] : [])),
  ]);
  const byName = (a: Person, b: Person) => a.name.localeCompare(b.name);
  return (groups ?? []).map((g) => {
    const leaderId = (g.leader_id as string | null) ?? null;
    return {
      id: g.id as string,
      name: g.name as string,
      leaderId,
      leader: leaderId ? (names.get(leaderId) ?? null) : null,
      students: (members ?? [])
        .filter((m) => m.class_id === g.id)
        .flatMap((m) => (names.has(m.student_id as string) ? [names.get(m.student_id as string)!] : []))
        .sort(byName),
    };
  });
}

/** Every peer group, for the admin page. Throws if the database fails. */
export function getAllPeerGroups(admin: Profile): Promise<PeerGroup[]> {
  return loadPeerGroups(admin);
}

/** The peer group this student is in (one of its students, or its peer leader), or null. Throws if the database fails. */
export async function getMyPeerGroup(profile: Profile): Promise<PeerGroup | null> {
  if (profile.role !== "student") return null;
  const { data, error } = await adminDb
    .from("enrollments")
    .select("class_id, classes!inner(kind)")
    .eq("student_id", profile.id)
    .eq("classes.kind", "peer")
    .limit(1);
  if (error) failed("their peer group", error.message);
  const id = data?.[0]?.class_id as string | undefined;
  if (!id) return null;
  return (await loadPeerGroups(profile, [id]))[0] ?? null;
}

/**
 * A peer group's page, if this person may open it: one of its students, or an admin (null otherwise,
 * the same as "not found"). Throws if the database fails.
 */
export async function getPeerGroupPage(profile: Profile, id: string): Promise<PeerGroup | null> {
  if (!isUuid(id)) return null;
  if (profile.role === "admin") return (await loadPeerGroups(profile, [id]))[0] ?? null;
  const mine = await getMyPeerGroup(profile);
  return mine?.id === id ? mine : null;
}

/** Is this student the group's peer leader (and still has the tag)? */
export function leadsGroup(profile: Profile, group: PeerGroup): boolean {
  return profile.role === "student" && !!profile.is_peer_leader && group.leaderId === profile.id;
}

/**
 * The next Bright Path Saturday (today counts until it's over), for the attendance follow-up.
 * null if none is planned.
 */
export async function nextSaturday(today: string): Promise<{ day: string; title: string | null } | null> {
  const season = await getSeasonDays(today);
  const next = season.find((d) => d.day >= today);
  return next ? { day: next.day, title: next.theme } : null;
}

/** Which students they have checked in with for this Saturday. Throws if the database fails. */
export async function getCheckins(classId: string, saturday: string): Promise<Set<string>> {
  const { data, error } = await adminDb.from("peer_checkins").select("student_id").eq("class_id", classId).eq("saturday", saturday);
  if (error) failed("check-ins", error.message);
  return new Set((data ?? []).map((r) => r.student_id as string));
}
