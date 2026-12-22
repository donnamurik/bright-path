import { supabase as adminDb } from "@/lib/clients";
import { cards } from "@/lib/groups";
import { localDay } from "@/lib/local-time";
import { mentorCleared, type Profile } from "@/lib/roles";
import type { TrackKind, TrackView, TrackedItem } from "@/lib/tracking-limits";

/**
 * Plan and Steps tracking (Dec 12), on the server. A group's plan checklist (plan_items)
 * and its project's steps (project_steps) work the same way:
 *  - each student ticks only their own items (plan_item_ticks, project_step_ticks)
 *  - an item is completed once every student in the group has ticked it, or a facilitator or admin
 *    marked it completed (done_at); a whole-group event is completed once its Saturday has passed
 *  - a student sees only their own tick and "Completed", never a count or names, so nobody feels
 *    singled out; facilitators, the group's cleared mentors and admins see who's still working on it
 * Read with the secret key after the page's own checks (the group page or project page).
 */

/** Supabase returns at most 1000 rows per request: read every page (from the code review) */
const PAGE = 1000;
async function allTicks(table: "plan_item_ticks" | "project_step_ticks", key: "item_id" | "step_id", ids: string[]) {
  const out: { id: string; student: string }[] = [];
  if (ids.length === 0) return out;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await adminDb
      .from(table)
      .select(`${key}, student_id`)
      .in(key, ids)
      .order(key).order("student_id").range(from, from + PAGE - 1);
    if (error) failed(table, error.message);
    const rows = (data ?? []) as unknown as Record<string, string>[];
    out.push(...rows.map((r) => ({ id: r[key], student: r.student_id })));
    if (rows.length < PAGE) return out;
  }
}

/** The students in a group (its enrollments). Throws if the database fails. */
export async function groupStudents(classId: string): Promise<string[]> {
  const { data, error } = await adminDb.from("enrollments").select("student_id").eq("class_id", classId);
  if (error) failed("the group's students", error.message);
  return [...new Set((data ?? []).map((r) => r.student_id as string))];
}

/** What this person sees on a group's checklist (see TrackView) */
export async function trackView(profile: Profile, classId: string, students: string[]): Promise<TrackView> {
  if (profile.role === "student") return students.includes(profile.id) ? "student" : "other";
  if (profile.role === "admin") return "staff";
  if (profile.role === "instructor") {
    const { data } = await adminDb.from("class_instructors").select("class_id").eq("class_id", classId).eq("instructor_id", profile.id).limit(1);
    return (data ?? []).length > 0 ? "staff" : "other";
  }
  if (profile.role === "mentor" && mentorCleared(profile)) {
    const { data } = await adminDb.from("class_mentors").select("class_id").eq("class_id", classId).eq("mentor_id", profile.id).limit(1);
    return (data ?? []).length > 0 ? "mentor" : "other";
  }
  return "other";
}

type Row = { id: string; title: string; phase: string; kind: TrackKind; dueOn: string | null; doneAt: string | null; role?: string | null };

/**
 * Who a step is for (team roles, Dec 17): the students with its role, or everyone when it has no
 * role or nobody has that role yet
 */
export function stepStudents(role: string | null | undefined, students: string[], roleOf: Map<string, string>): string[] {
  if (!role) return students;
  const theirs = students.filter((g) => roleOf.get(g) === role);
  return theirs.length > 0 ? theirs : students;
}

/** Each student's role on a project team (enrollments.team_role). Throws if the database fails. */
export async function teamRoles(classIds: string[]): Promise<Map<string, string>> {
  if (classIds.length === 0) return new Map();
  const { data, error } = await adminDb.from("enrollments").select("class_id, student_id, team_role").in("class_id", classIds).not("team_role", "is", null);
  if (error) failed("team roles", error.message);
  return new Map((data ?? []).map((r) => [`${r.class_id as string}:${r.student_id as string}`, r.team_role as string]));
}

/** Works out each item's status for this viewer, from the rows and the students' ticks */
async function track(
  profile: Profile,
  view: TrackView,
  rows: Row[],
  ticks: { id: string; student: string }[],
  students: string[],
  roleOf: Map<string, string> = new Map(),
): Promise<TrackedItem[]> {
  // (ticks: every student's, so "every student has ticked it" can be worked out; only staff and mentors
  // ever see whose, see TrackedItem.progress)
  const today = localDay(new Date());
  const ticked = new Map<string, Set<string>>();
  for (const t of ticks) {
    if (!students.includes(t.student)) continue; // a student who has left the group no longer counts
    ticked.set(t.id, (ticked.get(t.id) ?? new Set()).add(t.student));
  }
  const seesWho = view === "staff" || view === "mentor";
  const names = seesWho ? await cards(profile, students).catch(() => null) : null;
  return rows.map((r) => {
    const who = ticked.get(r.id) ?? new Set<string>();
    // An event is completed from the day after its Saturday (nothing to make up, Dec 12)
    const pastDue = !!r.dueOn && r.dueOn < today;
    const theirs = stepStudents(r.role, students, roleOf);
    const everyone = theirs.length > 0 && theirs.every((g) => who.has(g));
    const completed = !!r.doneAt || (r.kind === "event" ? pastDue : everyone);
    return {
      id: r.id,
      title: r.title,
      phase: r.phase,
      kind: r.kind,
      dueOn: r.dueOn,
      completed,
      marked: !!r.doneAt,
      mine: view === "student" && who.has(profile.id),
      pastDue,
      role: r.role ?? null,
      forMe: view === "student" && theirs.includes(profile.id),
      progress:
        seesWho && r.kind === "each"
          ? {
              done: theirs.filter((g) => who.has(g)).length,
              total: theirs.length,
              stillWorking: theirs.filter((g) => !who.has(g)).map((g) => names?.get(g)?.name ?? "A student in the group"),
            }
          : null,
    };
  });
}

/** A group's plan checklist, in order, for this viewer. Throws if the database fails. */
export async function getChecklist(profile: Profile, classId: string): Promise<{ view: TrackView; items: TrackedItem[] }> {
  const [items, students] = await Promise.all([
    adminDb.from("plan_items").select("id, title, phase, kind, due_on, done_at").eq("class_id", classId).order("position"),
    groupStudents(classId),
  ]);
  if (items.error) failed("the plan checklist", items.error.message);
  const rows = (items.data ?? []).map((i) => ({
    id: i.id as string,
    title: i.title as string,
    phase: (i.phase as string) ?? "",
    kind: i.kind as TrackKind,
    dueOn: (i.due_on as string | null) ?? null,
    doneAt: (i.done_at as string | null) ?? null,
  }));
  const view = await trackView(profile, classId, students);
  const ticks = await allTicks("plan_item_ticks", "item_id", rows.map((r) => r.id));
  return { view, items: await track(profile, view, rows, ticks, students) };
}

/** A project's steps, in order, for this viewer. Throws if the database fails. */
export async function getTrackedSteps(profile: Profile, projectId: string, classId: string): Promise<{ view: TrackView; items: TrackedItem[] }> {
  const [steps, students] = await Promise.all([
    adminDb.from("project_steps").select("id, title, done_at, role").eq("project_id", projectId).order("position"),
    groupStudents(classId),
  ]);
  const roles = await teamRoles([classId]);
  const roleOf = new Map([...roles].map(([k, v]) => [k.split(":")[1], v]));
  if (steps.error) failed("project steps", steps.error.message);
  const rows = (steps.data ?? []).map((s) => ({
    id: s.id as string,
    title: s.title as string,
    phase: "",
    kind: "each" as const,
    dueOn: null,
    doneAt: (s.done_at as string | null) ?? null,
    role: (s.role as string | null) ?? null,
  }));
  const view = await trackView(profile, classId, students);
  const ticks = await allTicks("project_step_ticks", "step_id", rows.map((r) => r.id));
  return { view, items: await track(profile, view, rows, ticks, students, roleOf) };
}

/**
 * The steps completed for their whole group (marked, or every student in the group ticked it), for
 * these projects: the project cards' progress bars and the edit page's preview use the same rule
 * as the Steps tab. classOf: each project's group.
 */
export async function completedStepIds(projectIds: string[], classOf: Map<string, string>): Promise<Set<string>> {
  const done = new Set<string>();
  if (projectIds.length === 0) return done;
  const { data: steps, error } = await adminDb.from("project_steps").select("id, project_id, done_at, role").in("project_id", projectIds);
  if (error) failed("project steps", error.message);
  const classIds = [...new Set(classOf.values())];
  const [ticks, enrolled] = await Promise.all([
    allTicks("project_step_ticks", "step_id", (steps ?? []).map((s) => s.id as string)),
    classIds.length ? adminDb.from("enrollments").select("class_id, student_id").in("class_id", classIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (enrolled.error) failed("the groups' students", enrolled.error.message);
  const roles = await teamRoles(classIds);
  const studentsOf = new Map<string, string[]>();
  for (const e of enrolled.data ?? []) studentsOf.set(e.class_id as string, [...(studentsOf.get(e.class_id as string) ?? []), e.student_id as string]);
  const tickedBy = new Map<string, Set<string>>();
  for (const t of ticks) tickedBy.set(t.id, (tickedBy.get(t.id) ?? new Set()).add(t.student));
  for (const s of steps ?? []) {
    const classId = classOf.get(s.project_id as string) ?? "";
    const students = studentsOf.get(classId) ?? [];
    const roleOf = new Map(students.flatMap((g) => (roles.has(`${classId}:${g}`) ? [[g, roles.get(`${classId}:${g}`)!] as [string, string]] : [])));
    const theirs = stepStudents(s.role as string | null, students, roleOf);
    const who = tickedBy.get(s.id as string) ?? new Set();
    if (s.done_at || (theirs.length > 0 && theirs.every((g) => who.has(g)))) done.add(s.id as string);
  }
  return done;
}

function failed(what: string, message: string): never {
  console.error(`Loading ${what} failed:`, message);
  throw new Error(`Loading ${what} failed`);
}
