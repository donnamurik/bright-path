import { supabase as adminDb } from "@/lib/clients";
import { getAuthors } from "@/lib/community";
import { connectedClassIds } from "@/lib/connections";
import { mentorCleared, type MentorKind, type Profile, type Role, type Tier } from "@/lib/roles";
import { isSessionKind, type SessionKind } from "@/lib/group-limits";
import { isUuid } from "@/lib/text";

/**
 * Bright Path groups: the career field project groups. Each student
 * spends the Saturdays on their group's project with the field's mentor and the other students;
 * some Saturdays are workshops or site visits.
 *  - Who sees a group: its students, facilitators and assigned mentors, and admins (the same
 * as the database's can_see_class, without parents: parents get My Child).
 *  - Who edits a group's summary, plan and Saturday details: its facilitators, its mentors
 *    and admins (canEditGroup). Every edit goes through the automatic check.
 * Names follow the profile_cards rule (full names for everyone, Dec 11), worked out
 * from the profile, like the Community feed (a documented exception).
 */

export { isSessionKind, LOCATION_LIMIT, NOTE_LIMIT, PLAN_LIMIT, SESSION_KINDS, SUMMARY_LIMIT } from "@/lib/group-limits";
export type { SessionKind } from "@/lib/group-limits";

export type Person = {
  id: string;
  name: string;
  role: Role;
  avatar: unknown;
  first_name: string;
  last_name: string;
  nickname: string | null;
  /** Mentors: industry or college mentor (Nov 24) */
  mentor_kind?: MentorKind | null;
  /** Students: a peer leader */
  is_peer_leader?: boolean;
};

export type GroupKind = "career" | "team";

export type GroupSummary = {
  id: string;
  name: string;
  /** A career group, or a project team (Dec 17) */
  kind: GroupKind;
  /** "9-10" or "11-12" */
  tier: Tier | null;
  /** 11th-12th groups: the cluster (career field) they work in for the year */
  cluster: string | null;
  summary: string | null;
  facilitators: Person[];
  mentors: Person[];
};

export type GroupSession = {
  id: string;
  startsAt: string;
  endsAt: string;
  kind: SessionKind;
  location: string | null;
  notes: string | null;
  /** It has already ended (worked out when the page loads) */
  past: boolean;
};

export type GroupPage = GroupSummary & {
  location: string | null;
  plan: string | null;
  /** When the summary or plan was last saved: the edit form sends it back, so a save can tell
   *  if someone else saved in the meantime */
  planUpdatedAt: string | null;
  planUpdatedBy: Person | null;
  sessions: GroupSession[];
  students: Person[];
  /** Is this person allowed to edit the summary, plan and Saturday details? */
  canEdit: boolean;
};

/** The groups this person can open: theirs (students), the ones they facilitate or mentor, or all (admins). */
export async function myGroupIds(profile: Profile): Promise<string[] | null> {
  // Mentors: only the groups they're assigned to, not every group their mentees are in.
  // Parents: their child's groups. Parents don't open the group pages (they get My Child),
  // but their home page's "Coming Up" shows their child's next sessions (schedule.ts).
  return connectedClassIds(profile, { includeMentees: false });
}

/**
 * Names and pictures, as this person may see them: the same rule as the profile_cards view
 * (full names for everyone, Dec 11), worked out from the profile so admin "View as" shows what
 * that role really sees. Uses the
 * Community feed's getAuthors (names, role and avatar only; a documented exception).
 */
export async function cards(viewer: Profile, ids: string[]): Promise<Map<string, Person>> {
  const authors = await getAuthors(viewer, [...new Set(ids)]);
  return new Map(
    [...authors.values()].map((a) => [
      a.id,
      {
        id: a.id,
        first_name: a.first_name,
        last_name: a.last_name,
        nickname: a.nickname,
        name: `${a.nickname?.trim() || a.first_name} ${a.last_name}`.trim(),
        role: a.role,
        avatar: a.avatar,
        mentor_kind: a.mentor_kind ?? null,
        is_peer_leader: a.is_peer_leader ?? false,
      },
    ]),
  );
}

/** Facilitators and mentors of these groups, by group */
export async function groupAdults(classIds: string[]) {
  if (classIds.length === 0) return { facilitators: new Map<string, string[]>(), mentors: new Map<string, string[]>() };
  const [instructors, mentors] = await Promise.all([
    adminDb.from("class_instructors").select("class_id, instructor_id").in("class_id", classIds),
    // Only mentors whose training is complete: students don't see a mentor before then (Nov 24)
    adminDb
      .from("class_mentors")
      .select("class_id, mentor_id, profiles!inner(training_complete)")
      .in("class_id", classIds)
      .eq("profiles.training_complete", true),
  ]);
  const byGroup = (rows: { class_id: string; id: string }[]) => {
    const map = new Map<string, string[]>();
    for (const r of rows) map.set(r.class_id, [...(map.get(r.class_id) ?? []), r.id]);
    return map;
  };
  return {
    facilitators: byGroup((instructors.data ?? []).map((r) => ({ class_id: r.class_id as string, id: r.instructor_id as string }))),
    mentors: byGroup((mentors.data ?? []).map((r) => ({ class_id: r.class_id as string, id: r.mentor_id as string }))),
  };
}

/**
 * Each group's career field, for its color (color pass 3): its own cluster
 * (11th-12th groups), else its project's field (9th-10th groups explore, so their project sets
 * the color). Group information only, nothing about people. The colors are extra (the names
 * always show), so if the projects can't be read the groups just stay grey.
 */
export async function groupFields(groups: { id: string; cluster: string | null }[]): Promise<Map<string, string | null>> {
  const fields = new Map<string, string | null>(groups.map((g) => [g.id, g.cluster]));
  const missing = groups.filter((g) => !g.cluster).map((g) => g.id);
  if (missing.length > 0) {
    const { data, error } = await adminDb.from("projects").select("class_id, field").in("class_id", missing);
    if (error) console.error("Loading project fields failed:", error.message);
    for (const p of data ?? []) {
      if (!fields.get(p.class_id as string)) fields.set(p.class_id as string, p.field as string);
    }
  }
  return fields;
}

/**
 * Each group's next session that hasn't ended yet, for My Groups' "Next" line (extra: left out
 * if it can't load). One small look-up per group, so every group gets its own, however many
 * sessions the others have planned (from the code review of color pass 3).
 */
async function nextSessions(classIds: string[]): Promise<Map<string, string>> {
  const now = new Date().toISOString();
  const found = await Promise.all(
    classIds.map(async (id) => {
      const { data, error } = await adminDb
        .from("sessions")
        .select("starts_at")
        .eq("class_id", id)
        .gt("ends_at", now)
        .order("starts_at")
        .limit(1);
      if (error) console.error("Loading a group's next session failed:", error.message);
      return [id, (data?.[0]?.starts_at as string | undefined) ?? null] as const;
    }),
  );
  return new Map(found.flatMap(([id, at]) => (at ? [[id, at] as [string, string]] : [])));
}

/** One group on My Groups: its color and its next session too */
export type MyGroup = GroupSummary & {
  /** The career field for its color (see groupFields), or null for grey */
  field: string | null;
  /** When its next session starts, or null if none is planned */
  nextStartsAt: string | null;
};

/** My Groups: the groups this person can open, by name. null if they couldn't be loaded. */
export async function getMyGroups(profile: Profile): Promise<MyGroup[] | null> {
  let ids: string[] | null;
  try {
    ids = await myGroupIds(profile);
  } catch {
    return null; // "Your groups couldn't load right now" (or "taking longer than usual")
  }
  if (ids !== null && ids.length === 0) return [];
  // Career groups and project teams (Dec 17); morning peer groups have their own card (Dec 16)
  let query = adminDb.from("classes").select("id, name, description, tier, cluster, kind").in("kind", ["career", "team"]).order("name");
  if (ids !== null) query = query.in("id", ids);
  const { data, error } = await query;
  if (error) {
    console.error("Loading groups failed:", error.message);
    return null;
  }
  const classIds = data.map((c) => c.id as string);
  const [adults, fields, next] = await Promise.all([
    groupAdults(classIds),
    groupFields(data.map((c) => ({ id: c.id as string, cluster: (c.cluster as string | null) ?? null }))),
    nextSessions(classIds),
  ]);
  const names = await cards(profile, [...[...adults.facilitators.values()].flat(), ...[...adults.mentors.values()].flat()]);
  const pick = (list: string[] | undefined) => (list ?? []).flatMap((id) => (names.has(id) ? [names.get(id)!] : []));
  // Career groups first, then project teams
  const order = (k: unknown) => (k === "team" ? 1 : 0);
  return [...data].sort((a, b) => order(a.kind) - order(b.kind)).map((c) => ({
    id: c.id as string,
    name: c.name as string,
    kind: (c.kind === "team" ? "team" : "career") as GroupKind,
    tier: (c.tier as Tier | null) ?? null,
    cluster: (c.cluster as string | null) ?? null,
    summary: (c.description as string | null) ?? null,
    facilitators: pick(adults.facilitators.get(c.id as string)),
    mentors: pick(adults.mentors.get(c.id as string)),
    field: fields.get(c.id as string) ?? null,
    nextStartsAt: next.get(c.id as string) ?? null,
  }));
}

/**
 * May this person edit this group's summary, plan and Saturday details? Its facilitators, its
 * assigned mentors and admins (the program director may limit mentors).
 */
export async function canEditGroup(profile: Profile, classId: string, { teamProject = false } = {}): Promise<boolean> {
  if (!isUuid(classId)) return false;
  // Career groups; a project team only for its project (its brief, Dec 17: teamProject), never a
  // plan, summary or checklist; a peer group has nothing to edit (Dec 16)
  const { data: kind } = await adminDb.from("classes").select("kind").eq("id", classId).maybeSingle();
  if (kind?.kind !== "career" && !(kind?.kind === "team" && teamProject)) return false;
  if (profile.role === "admin") return true;
  if (profile.role === "instructor") {
    const { data } = await adminDb.from("class_instructors").select("class_id").eq("class_id", classId).eq("instructor_id", profile.id).limit(1);
    return (data ?? []).length > 0;
  }
  if (profile.role === "mentor") {
    if (!mentorCleared(profile)) return false; // training first
    const { data } = await adminDb.from("class_mentors").select("class_id").eq("class_id", classId).eq("mentor_id", profile.id).limit(1);
    return (data ?? []).length > 0;
  }
  return false;
}

/**
 * A group's page, if this person can open it (otherwise null, the same as "not found", so the
 * page doesn't reveal which groups exist). readOnly: admin "View as" can't edit.
 */
export async function getGroupPage(profile: Profile, classId: string, { readOnly = false } = {}): Promise<GroupPage | null> {
  if (!isUuid(classId)) return null;
  const ids = await myGroupIds(profile);
  if (ids !== null && !ids.includes(classId)) return null;

  const [group, sessions, students, adults, canEdit] = await Promise.all([
    adminDb
      .from("classes")
      .select("id, name, description, location, curriculum, plan_updated_at, plan_updated_by, tier, cluster, kind")
      .eq("id", classId)
      .in("kind", ["career", "team"]) // a peer group has its own view (Dec 16)
      .maybeSingle(),
    adminDb.from("sessions").select("id, starts_at, ends_at, kind, location, notes").eq("class_id", classId).order("starts_at"),
    adminDb.from("enrollments").select("student_id").eq("class_id", classId),
    groupAdults([classId]),
    readOnly ? Promise.resolve(false) : canEditGroup(profile, classId, { teamProject: true }),
  ]);
  if (group.error) console.error("Loading a group failed:", group.error.message);
  if (!group.data) return null;

  const facilitatorIds = adults.facilitators.get(classId) ?? [];
  const mentorIds = adults.mentors.get(classId) ?? [];
  const studentIds = (students.data ?? []).map((s) => s.student_id as string);
  const updatedBy = group.data.plan_updated_by as string | null;
  const names = await cards(profile, [...facilitatorIds, ...mentorIds, ...studentIds, ...(updatedBy ? [updatedBy] : [])]);
  const pick = (list: string[]) => list.flatMap((id) => (names.has(id) ? [names.get(id)!] : []));
  const byName = (a: Person, b: Person) => a.name.localeCompare(b.name);

  return {
    id: group.data.id as string,
    name: group.data.name as string,
    kind: (group.data.kind === "team" ? "team" : "career") as GroupKind,
    tier: (group.data.tier as Tier | null) ?? null,
    cluster: (group.data.cluster as string | null) ?? null,
    summary: (group.data.description as string | null) ?? null,
    location: (group.data.location as string | null) ?? null,
    plan: (group.data.curriculum as string | null) ?? null,
    planUpdatedAt: (group.data.plan_updated_at as string | null) ?? null,
    planUpdatedBy: updatedBy ? (names.get(updatedBy) ?? null) : null,
    facilitators: pick(facilitatorIds).sort(byName),
    mentors: pick(mentorIds).sort(byName),
    students: pick(studentIds).sort(byName),
    sessions: (sessions.data ?? []).map((s) => ({
      id: s.id as string,
      startsAt: s.starts_at as string,
      endsAt: s.ends_at as string,
      kind: (isSessionKind(s.kind) ? s.kind : "project") as SessionKind,
      location: (s.location as string | null) ?? null,
      notes: (s.notes as string | null) ?? null,
      past: Date.parse(s.ends_at as string) < Date.now(),
    })),
    canEdit,
  };
}

