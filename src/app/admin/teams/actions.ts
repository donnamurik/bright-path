"use server";

import { revalidatePath } from "next/cache";
import { getActingAdmin } from "@/lib/admin";
import { supabase as adminDb } from "@/lib/clients";
import { checkGroupText } from "@/lib/group-edits";
import { PEER_NAME_LIMIT } from "@/lib/peer-group-limits";
import { isTeamRole } from "@/lib/project-limits";
import { cleanText, isUuid } from "@/lib/text";

/**
 * Project teams (Dec 17), admins only ("View as" is read-only): make a team, rename it, add or
 * take out students (one team per student; usually 3 to 4, but any size), give each student their role, and
 * add the team's industry mentor and, if wanted, a facilitator. The brief is the team's project,
 * edited on its project page.
 */

export type TeamFormState = { error: string | null; message: string | null; savedAt: number; values?: Record<string, string> };

const TRY_AGAIN = "Something went wrong, and nothing was saved. Please try again.";
const ONLY_ADMINS = "Only admins can change project teams.";

function refresh() {
  revalidatePath("/admin/teams");
  revalidatePath("/my-programs", "layout");
  revalidatePath("/projects", "layout");
  revalidatePath("/messages");
}

async function isTeam(id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const { data } = await adminDb.from("classes").select("kind").eq("id", id).maybeSingle();
  return data?.kind === "team";
}

/** A new team, by name */
export async function createTeam(previous: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const name = cleanText(formData.get("name")).replace(/\s+/g, " ");
  const fail = (error: string): TeamFormState => ({ error, message: null, savedAt: previous.savedAt, values: { name } });
  const admin = await getActingAdmin();
  if (!admin) return fail(ONLY_ADMINS);
  if (!name) return fail("Please give the team a name, like “Team Lantern.”");
  if (name.length > PEER_NAME_LIMIT) return fail(`Please keep the name to ${PEER_NAME_LIMIT} characters.`);
  const problem = await checkGroupText(admin, name, "project team name", {});
  if (problem) return fail(problem);
  const { error } = await adminDb.from("classes").insert({ name, kind: "team" });
  if (error) {
    console.error("Making a project team failed:", error.message);
    return fail(TRY_AGAIN);
  }
  refresh();
  return { error: null, message: `Made “${name}.” Now add its students, its industry mentor and its brief.`, savedAt: Date.now() };
}

/** A new name for a team */
export async function renameTeam(previous: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const team = String(formData.get("team") ?? "");
  const name = cleanText(formData.get("name")).replace(/\s+/g, " ");
  const fail = (error: string): TeamFormState => ({ error, message: null, savedAt: previous.savedAt, values: { name } });
  const admin = await getActingAdmin();
  if (!admin) return fail(ONLY_ADMINS);
  if (!(await isTeam(team))) return fail(TRY_AGAIN);
  if (!name) return fail("Please give the team a name.");
  if (name.length > PEER_NAME_LIMIT) return fail(`Please keep the name to ${PEER_NAME_LIMIT} characters.`);
  const problem = await checkGroupText(admin, name, "project team name", {});
  if (problem) return fail(problem);
  const { error } = await adminDb.from("classes").update({ name }).eq("id", team).eq("kind", "team");
  if (error) {
    console.error("Renaming a project team failed:", error.message);
    return fail(TRY_AGAIN);
  }
  refresh();
  return { error: null, message: "Renamed.", savedAt: Date.now() };
}

/** A student joins the team, with their role if one is chosen (one team per student, enforced by the database too) */
export async function addToTeam(previous: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const team = String(formData.get("team") ?? "");
  const student = String(formData.get("student") ?? "");
  const role = String(formData.get("role") ?? "");
  const fail = (error: string): TeamFormState => ({ error, message: null, savedAt: previous.savedAt });
  if (!(await getActingAdmin())) return fail(ONLY_ADMINS);
  if (!(await isTeam(team)) || (role !== "" && !isTeamRole(role))) return fail(TRY_AGAIN);
  if (!isUuid(student)) return fail("Please choose a student to add.");
  const { data: who } = await adminDb.from("profiles").select("id").eq("id", student).eq("role", "student").maybeSingle();
  if (!who) return fail("That student isn't there any more. Please reload the page.");
  const { error } = await adminDb.from("enrollments").insert({ class_id: team, student_id: student, team_role: role || null });
  if (error) {
    if (error.code === "23505") return fail("They're already on a project team. Take them off that team first.");
    console.error("Adding a student to a project team failed:", error.message);
    return fail(TRY_AGAIN);
  }
  refresh();
  return { error: null, message: "Added.", savedAt: Date.now() };
}

/** A student's role on their team (empty: no role yet) */
export async function setTeamRole(previous: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const team = String(formData.get("team") ?? "");
  const student = String(formData.get("student") ?? "");
  const role = String(formData.get("role") ?? "");
  const fail = (error: string): TeamFormState => ({ error, message: null, savedAt: previous.savedAt });
  if (!(await getActingAdmin())) return fail(ONLY_ADMINS);
  if (!(await isTeam(team)) || !isUuid(student) || (role !== "" && !isTeamRole(role))) return fail(TRY_AGAIN);
  const { data, error } = await adminDb
    .from("enrollments")
    .update({ team_role: role || null })
    .eq("class_id", team)
    .eq("student_id", student)
    .select("student_id");
  if (error) {
    console.error("Saving a team role failed:", error.message);
    return fail(TRY_AGAIN);
  }
  if (!data?.length) return fail("They aren't on this team any more. Please reload the page.");
  refresh();
  return { error: null, message: "Role saved.", savedAt: Date.now() };
}

/** A student leaves the team. Their chat messages and ticks stay, like any group; they just can't open it any more. */
export async function removeFromTeam(previous: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const team = String(formData.get("team") ?? "");
  const student = String(formData.get("student") ?? "");
  const fail = (error: string): TeamFormState => ({ error, message: null, savedAt: previous.savedAt });
  if (!(await getActingAdmin())) return fail(ONLY_ADMINS);
  if (!(await isTeam(team)) || !isUuid(student)) return fail(TRY_AGAIN);
  const { error } = await adminDb.from("enrollments").delete().eq("class_id", team).eq("student_id", student);
  if (error) {
    console.error("Taking a student off a project team failed:", error.message);
    return fail(TRY_AGAIN);
  }
  refresh();
  return { error: null, message: "Taken off the team.", savedAt: Date.now() };
}

/** Add the team's industry mentor (cleared mentors only) or a facilitator */
export async function addTeamAdult(previous: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const team = String(formData.get("team") ?? "");
  const person = String(formData.get("person") ?? "");
  const fail = (error: string): TeamFormState => ({ error, message: null, savedAt: previous.savedAt });
  if (!(await getActingAdmin())) return fail(ONLY_ADMINS);
  if (!(await isTeam(team))) return fail(TRY_AGAIN);
  if (!isUuid(person)) return fail("Please choose a mentor or facilitator to add.");
  const { data: who } = await adminDb.from("profiles").select("role, training_complete").eq("id", person).maybeSingle();
  if (!who || (who.role !== "mentor" && who.role !== "instructor")) return fail("Please choose a mentor or facilitator to add.");
  if (who.role === "mentor" && !who.training_complete) return fail("This mentor isn't cleared yet, so the mentor can't be on a team.");
  const { error } =
    who.role === "mentor"
      ? await adminDb.from("class_mentors").upsert({ class_id: team, mentor_id: person }, { onConflict: "class_id,mentor_id", ignoreDuplicates: true })
      : await adminDb.from("class_instructors").upsert({ class_id: team, instructor_id: person }, { onConflict: "class_id,instructor_id", ignoreDuplicates: true });
  if (error) {
    console.error("Adding an adult to a project team failed:", error.message);
    return fail(TRY_AGAIN);
  }
  refresh();
  return { error: null, message: "Added.", savedAt: Date.now() };
}

/** Take a mentor or facilitator off the team */
export async function removeTeamAdult(previous: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const team = String(formData.get("team") ?? "");
  const person = String(formData.get("person") ?? "");
  const fail = (error: string): TeamFormState => ({ error, message: null, savedAt: previous.savedAt });
  if (!(await getActingAdmin())) return fail(ONLY_ADMINS);
  if (!(await isTeam(team)) || !isUuid(person)) return fail(TRY_AGAIN);
  const [m, i] = await Promise.all([
    adminDb.from("class_mentors").delete().eq("class_id", team).eq("mentor_id", person),
    adminDb.from("class_instructors").delete().eq("class_id", team).eq("instructor_id", person),
  ]);
  if (m.error || i.error) {
    console.error("Taking an adult off a project team failed:", (m.error ?? i.error)!.message);
    return fail(TRY_AGAIN);
  }
  refresh();
  return { error: null, message: "Taken off the team.", savedAt: Date.now() };
}
