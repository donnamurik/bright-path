import { supabase as adminDb } from "@/lib/clients";
import { connectedClassIds } from "@/lib/connections";
import { canEditGroup, cards, type Person } from "@/lib/groups";
import type { Profile } from "@/lib/roles";
import { postingState } from "@/lib/standing";
import { isUuid } from "@/lib/text";
import { completedStepIds } from "@/lib/tracking";
import { isDeliverable, isTeamRole, type Deliverable, type TeamRole } from "@/lib/project-limits";

/**
 * Bright Path projects: each group has its project, shown on the
 * group's page and the Projects tab. Students don't choose separately: they pick their field in
 * the sign-up system and work on their group's project. One project per group for now (the database
 * allows more later by dropping one index, decided Nov 7).
 *  - Who sees a project: anyone who can open the group (its students, facilitators and mentors,
 *    and admins), the same as the group pages. Others get "not found".
 *  - Who changes it, ticks steps and writes feedback: the group's facilitators, its mentors
 *    and admins (canEditGroup). Every text goes through the automatic check.
 * Names follow the profile_cards rule, like the group pages (a documented exception).
 *
 * If the database fails, these throw, so the page shows "couldn't load" with Try again
 * (error.tsx), never an empty project: an empty edit form would delete the steps when saved
 * (code review).
 */

export type ProjectStep = { id: string; title: string; done: boolean; role: TeamRole | null };

export type ProjectFeedback = { id: string; author: Person | null; body: string; createdAt: string };

export type ProjectSummary = {
  id: string;
  classId: string;
  groupName: string;
  /** A career group's project, or a project team's (Dec 17) */
  groupKind: "career" | "team";
  title: string;
  field: string;
  description: string | null;
  /** A team's brief (Dec 17): the client, and Build, Pitch or Present (null: the team chooses) */
  client: string | null;
  deliverable: Deliverable | null;
  done: number;
  total: number;
};

export type Project = ProjectSummary & {
  steps: ProjectStep[];
  feedback: ProjectFeedback[];
  /** When it was last saved: the edit form sends it back, so a save can tell if someone else
   *  saved in the meantime */
  updatedAt: string;
  /** May this person edit it, tick steps and write feedback? */
  canEdit: boolean;
  /** The group's shared notes */
  notes: string | null;
  /** When the notes were last saved ("" if never): the notes form sends it back */
  notesUpdatedAt: string;
  notesUpdatedBy: Person | null;
  /**
   * May this person edit the shared notes? Everyone in the group (decided Nov 23): its students,
   * mentors, facilitators and admins. Not a suspended student, not in "View as".
   */
  canEditNotes: boolean;
  /** A student's suspension check failed just now, so editing the notes is briefly unavailable */
  notesUnavailable: boolean;
};

type StepRow = { id: string; project_id: string; title: string; position: number; done_at: string | null; role: string | null };

const PROJECT_COLUMNS =
  "id, class_id, title, field, description, client, deliverable, updated_at, notes, notes_updated_at, notes_updated_by, classes!inner(name, kind)";

function loadFailed(what: string, message: string): never {
  console.error(`Loading ${what} failed:`, message);
  throw new Error(`Loading ${what} failed`);
}

async function stepsFor(projectIds: string[]): Promise<StepRow[]> {
  if (projectIds.length === 0) return [];
  const { data, error } = await adminDb
    .from("project_steps")
    .select("id, project_id, title, position, done_at, role")
    .in("project_id", projectIds)
    .order("position")
    .order("created_at");
  if (error) loadFailed("project steps", error.message);
  return data as StepRow[];
}

/**
 * Steps completed for the whole group (Dec 12: every student ticked it, or a facilitator or admin
 * marked it), for each of these projects
 */
async function completedFor(projects: Record<string, unknown>[]): Promise<Set<string>> {
  return completedStepIds(
    projects.map((p) => p.id as string),
    new Map(projects.map((p) => [p.id as string, p.class_id as string])),
  );
}

function summary(p: Record<string, unknown>, steps: StepRow[], completed: Set<string>): ProjectSummary {
  const mine = steps.filter((s) => s.project_id === p.id);
  const group = p.classes as { name: string; kind?: string } | null;
  return {
    id: p.id as string,
    classId: p.class_id as string,
    groupName: group?.name ?? "",
    groupKind: group?.kind === "team" ? "team" : "career",
    title: p.title as string,
    field: p.field as string,
    description: (p.description as string | null) ?? null,
    client: (p.client as string | null) ?? null,
    deliverable: isDeliverable(p.deliverable) ? p.deliverable : null,
    done: mine.filter((s) => completed.has(s.id)).length,
    total: mine.length,
  };
}

/** The Projects tab: the projects of this person's groups (admins: all). null if they couldn't load. */
export async function getProjects(profile: Profile): Promise<ProjectSummary[] | null> {
  try {
    const ids = await connectedClassIds(profile, { includeMentees: false });
    if (ids !== null && ids.length === 0) return [];
    // Projects belong to project teams (Dec 17); a leftover career-group project isn't shown
    let query = adminDb.from("projects").select(PROJECT_COLUMNS).eq("classes.kind", "team").order("title");
    if (ids !== null) query = query.in("class_id", ids);
    const { data, error } = await query;
    if (error) loadFailed("projects", error.message);
    const [steps, completed] = await Promise.all([stepsFor(data.map((p) => p.id as string)), completedFor(data)]);
    return data.map((p) => summary(p, steps, completed));
  } catch {
    return null;
  }
}

/**
 * A group's project, as a short summary for the group's page; null if it has none yet. The
 * caller has already checked this person can open the group.
 */
export async function getGroupProjectSummary(classId: string): Promise<ProjectSummary | null> {
  if (!isUuid(classId)) return null;
  const { data, error } = await adminDb.from("projects").select(PROJECT_COLUMNS).eq("class_id", classId).eq("classes.kind", "team").limit(1);
  if (error) loadFailed("a group's project", error.message);
  if (!data.length) return null;
  const [steps, completed] = await Promise.all([stepsFor([data[0].id as string]), completedFor([data[0]])]);
  return summary(data[0], steps, completed);
}

/**
 * One project, if this person can open its group (otherwise null, the same as "not found", so
 * the page doesn't reveal which projects exist). readOnly: admin "View as" can't edit.
 */
export async function getProject(profile: Profile, projectId: string, { readOnly = false } = {}): Promise<Project | null> {
  if (!isUuid(projectId)) return null;
  const { data, error } = await adminDb.from("projects").select(PROJECT_COLUMNS).eq("id", projectId).eq("classes.kind", "team").limit(1);
  if (error) loadFailed("a project", error.message);
  if (!data.length) return null;
  return fullProject(profile, data[0], readOnly);
}

/** A group's project, for the edit form; null if it has none yet or this person can't open the group. */
export async function getGroupProject(profile: Profile, classId: string, { readOnly = false } = {}): Promise<Project | null> {
  if (!isUuid(classId)) return null;
  const { data, error } = await adminDb.from("projects").select(PROJECT_COLUMNS).eq("class_id", classId).eq("classes.kind", "team").limit(1);
  if (error) loadFailed("a group's project", error.message);
  if (!data.length) return null;
  return fullProject(profile, data[0], readOnly);
}

async function fullProject(profile: Profile, p: Record<string, unknown>, readOnly: boolean): Promise<Project | null> {
  const classId = p.class_id as string;
  const ids = await connectedClassIds(profile, { includeMentees: false });
  if (ids !== null && !ids.includes(classId)) return null;

  const [steps, completed, feedback, canEdit, standing] = await Promise.all([
    stepsFor([p.id as string]),
    completedFor([p]),
    adminDb
      .from("project_feedback")
      .select("id, author_id, body, created_at")
      .eq("project_id", p.id as string)
      .order("created_at", { ascending: false }),
    readOnly ? Promise.resolve(false) : canEditGroup(profile, classId, { teamProject: true }),
    !readOnly && profile.role === "student" ? postingState(profile) : Promise.resolve("ok" as const),
  ]);
  if (feedback.error) loadFailed("project feedback", feedback.error.message);
  const notesBy = p.notes_updated_by as string | null;
  const names = await cards(profile, [...feedback.data.map((f) => f.author_id as string), ...(notesBy ? [notesBy] : [])]);
  // A student in the group (they got this far, so the group is theirs) who isn't suspended
  const studentCanEdit = !readOnly && profile.role === "student" && standing === "ok";

  return {
    ...summary(p, steps, completed),
    updatedAt: p.updated_at as string,
    steps: steps.map((s) => ({ id: s.id, title: s.title, done: completed.has(s.id), role: isTeamRole(s.role) ? s.role : null })),
    feedback: feedback.data.map((f) => ({
      id: f.id as string,
      author: names.get(f.author_id as string) ?? null,
      body: f.body as string,
      createdAt: f.created_at as string,
    })),
    canEdit,
    notes: (p.notes as string | null) ?? null,
    notesUpdatedAt: (p.notes_updated_at as string | null) ?? "",
    notesUpdatedBy: notesBy ? (names.get(notesBy) ?? null) : null,
    canEditNotes: canEdit || studentCanEdit,
    notesUnavailable: !readOnly && profile.role === "student" && standing === "error",
  };
}

/** Each team's brief (its project's title and client), for the team cards on My Groups. Throws if the database fails. */
export async function teamBriefs(teamIds: string[]): Promise<Map<string, { title: string; client: string | null; field: string }>> {
  if (teamIds.length === 0) return new Map();
  const { data, error } = await adminDb.from("projects").select("class_id, title, client, field").in("class_id", teamIds);
  if (error) loadFailed("team briefs", error.message);
  return new Map(
    data.map((p) => [p.class_id as string, { title: p.title as string, client: (p.client as string | null) ?? null, field: p.field as string }]),
  );
}
