"use server";

import { revalidatePath } from "next/cache";
import { supabase as adminDb } from "@/lib/clients";
import { checkGroupText, groupEditor } from "@/lib/group-edits";
import { CLIENT_LIMIT, DESCRIPTION_LIMIT, FEEDBACK_LIMIT, isDeliverable, isProjectField, MAX_STEPS, NOTES_LIMIT, splitStepRole, STEP_LIMIT, TITLE_LIMIT } from "@/lib/project-limits";
import { connectedClassIds } from "@/lib/connections";
import { getEditor, type Profile } from "@/lib/roles";
import { postingState } from "@/lib/standing";
import { cleanText, isUuid } from "@/lib/text";

/**
 * Saving a group's project, ticking its steps, and feedback. Only the group's
 * facilitators, its mentors and admins; "View as" is read-only. Saved with the secret key after
 * the checks below. Every text goes through the automatic check, whoever wrote it (decided
 * Nov 22): descriptions may include ordinary links; names, steps and feedback are checked as
 * usual. Anything flagged is not saved, with a plain reason, and shows on Review as a group
 * plan alert (safety signals email the admins right away).
 */

/**
 * values: what was typed, sent back when a save is refused, so the form keeps it.
 * version: after notes are saved, their new version (so a draft typed during the save keeps up).
 */
export type ProjectFormState = {
  error: string | null;
  message: string | null;
  savedAt: number;
  values?: Record<string, string>;
  version?: string;
};

const TRY_AGAIN = "Something went wrong, and nothing was saved. Please try again.";

/**
 * Web links, as the automatic check finds them (src/lib/moderation.ts: "https://…", "www.…" and
 * bare addresses like "example.org"), each with the rest of the address
 */
const LINKS = /\bhttps?:\/\/\S+|\bwww\.\S+|\b[a-z0-9-]+\.(?:com|net|org|io|me|co|gg|ly|tv|app)\b\S*/gi;

/** A link without the punctuation a sentence puts after it: "https://site.org/page." → "https://site.org/page" */
function withoutEndPunctuation(link: string): string {
  return link.replace(/[.,;:!?)\]}'"]+$/, "");
}

function refresh(classId: string, projectId?: string) {
  revalidatePath("/projects");
  if (projectId) revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/my-programs/${classId}`);
}

/** The group a project belongs to, if it exists */
async function projectGroup(projectId: string): Promise<string | null> {
  const { data } = await adminDb.from("projects").select("class_id").eq("id", projectId).maybeSingle();
  return (data?.class_id as string | undefined) ?? null;
}

/**
 * A group's project: its name, field tag, description and steps (one per line). Adds the
 * group's project if it has none yet. Steps keep their "done" tick when their wording stays
 * the same; removed lines are removed.
 */
export async function saveProject(previous: ProjectFormState, formData: FormData): Promise<ProjectFormState> {
  const classId = String(formData.get("classId") ?? "");
  const projectId = String(formData.get("projectId") ?? "");
  const version = String(formData.get("version") ?? "");
  const title = cleanText(formData.get("title")).replace(/\s+/g, " ");
  const field = String(formData.get("field") ?? "");
  const description = cleanText(formData.get("description"));
  const stepsText = cleanText(formData.get("steps"));
  // A team's brief (Dec 17): the client and the deliverable type, both optional
  const client = cleanText(formData.get("client")).replace(/\s+/g, " ");
  const deliverable = String(formData.get("deliverable") ?? "");
  const fail = (error: string): ProjectFormState => ({
    error,
    message: null,
    savedAt: previous.savedAt,
    values: { title, field, description, steps: stepsText, client, deliverable },
  });

  if (!isUuid(classId) || (projectId && !isUuid(projectId))) return fail(TRY_AGAIN);
  const profile = await groupEditor(classId, { teamProject: true });
  if (typeof profile === "string") return fail(profile);
  if (!title) return fail("Please give the project a name.");
  if (title.length > TITLE_LIMIT) return fail(`The name needs to be ${TITLE_LIMIT} characters or fewer.`);
  if (!isProjectField(field)) return fail("Please choose the project's career field.");
  if (client.length > CLIENT_LIMIT) return fail(`The client's name needs to be ${CLIENT_LIMIT} characters or fewer.`);
  if (deliverable !== "" && !isDeliverable(deliverable)) return fail(TRY_AGAIN);
  if (description.length > DESCRIPTION_LIMIT) {
    return fail(`The description needs to be ${DESCRIPTION_LIMIT.toLocaleString("en-US")} characters or fewer.`);
  }
  // "Builder: Make the first version" is a step for the Builder (team roles, Dec 17)
  // Projects belong to project teams (Dec 17), not career groups
  const { data: place, error: placeError } = await adminDb.from("classes").select("kind").eq("id", classId).maybeSingle();
  if (placeError) return fail(TRY_AGAIN);
  if (place?.kind !== "team") return fail("Projects belong to project teams. Add the brief from the team's page.");
  const steps = stepsText
    .split("\n")
    .map((line) => line.replace(/^\s*[-*]\s*/, "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((line) => ({ ...splitStepRole(line), line }));
  if (steps.length > MAX_STEPS) return fail(`A project can have up to ${MAX_STEPS} steps.`);
  if (steps.some((s) => s.title.length > STEP_LIMIT)) return fail(`Each step needs to be ${STEP_LIMIT} characters or fewer.`);

  const problems = await Promise.all([
    checkGroupText(profile, title, `group ${classId} project name`, {}),
    checkGroupText(profile, client, `group ${classId} project client`, {}),
    checkGroupText(profile, description, `group ${classId} project description`, { links: true }),
    checkGroupText(profile, steps.map((s) => s.title).join("\n"), `group ${classId} project steps`, {}),
  ]);
  const problem = problems.find((p) => p !== null);
  if (problem) return fail(problem);

  const now = new Date().toISOString();
  const fields = {
    title,
    field,
    description: description || null,
    client: client || null,
    deliverable: deliverable || null,
    updated_at: now,
    updated_by: profile.id,
  };
  let id = projectId;
  if (id) {
    // Only if nobody else saved since this person opened the page, and only this group's project
    const { data: saved, error } = await adminDb
      .from("projects")
      .update(fields)
      .eq("id", id)
      .eq("class_id", classId)
      .eq("updated_at", version)
      .select("id");
    if (error) {
      console.error("Saving a project failed:", error.message);
      return fail(TRY_AGAIN);
    }
    if (!saved?.length) {
      return fail(
        "Someone else saved changes since you opened this page, so yours weren't saved. Copy your text, reload the page to see their changes, then add yours.",
      );
    }
  } else {
    // A new project, only if the group has none yet (two people adding one at the same time)
    // (The database also allows only one per group: projects_one_per_group)
    const { data: existing, error: existingError } = await adminDb.from("projects").select("id").eq("class_id", classId).limit(1);
    if (existingError) {
      console.error("Checking for a group's project failed:", existingError.message);
      return fail(TRY_AGAIN);
    }
    if (existing.length > 0) {
      return fail("Someone else added this group's project since you opened this page. Copy your text, then reload the page.");
    }
    const { data: added, error } = await adminDb
      .from("projects")
      .insert({ class_id: classId, ...fields })
      .select("id")
      .single();
    if (error?.code === "23505") {
      return fail("Someone else added this group's project since you opened this page. Copy your text, then reload the page.");
    }
    if (error || !added) {
      console.error("Adding a project failed:", error?.message);
      return fail(TRY_AGAIN);
    }
    id = added.id as string;
  }

  // The steps: keep the ones whose wording is the same (and their ticks), add new ones, remove the rest
  const { data: current, error: stepsError } = await adminDb.from("project_steps").select("id, title").eq("project_id", id);
  if (stepsError) {
    console.error("Loading project steps failed:", stepsError.message);
    return fail("The project was saved, but its steps weren't. Please reload the page and save the steps again.");
  }
  const unused = [...(current ?? [])] as { id: string; title: string }[];
  const updates: PromiseLike<{ error: { message: string } | null }>[] = [];
  const toAdd: { project_id: string; title: string; role: string | null; position: number }[] = [];
  steps.forEach((step, i) => {
    // The same step: its title, or (a step saved before roles) the whole line as it was stored
    let match = unused.findIndex((s) => s.title === step.title);
    if (match < 0) match = unused.findIndex((s) => s.title === step.line);
    if (match >= 0) {
      const [kept] = unused.splice(match, 1);
      updates.push(adminDb.from("project_steps").update({ position: i + 1, role: step.role, title: step.title }).eq("id", kept.id));
    } else {
      toAdd.push({ project_id: id, title: step.title, role: step.role, position: i + 1 });
    }
  });
  if (unused.length > 0) updates.push(adminDb.from("project_steps").delete().in("id", unused.map((s) => s.id)));
  if (toAdd.length > 0) updates.push(adminDb.from("project_steps").insert(toAdd));
  const results = await Promise.all(updates);
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    console.error("Saving project steps failed:", failed.error.message);
    return fail("The project was saved, but some of its steps weren't. Please reload the page and check the steps.");
  }

  refresh(classId, id);
  return { error: null, message: "Saved. Everyone in the group can see it now.", savedAt: Date.now() };
}

/** Feedback on the group's work, from its mentors, facilitators and admins */
export async function addFeedback(previous: ProjectFormState, formData: FormData): Promise<ProjectFormState> {
  const projectId = String(formData.get("projectId") ?? "");
  const body = cleanText(formData.get("body"));
  const fail = (error: string): ProjectFormState => ({ error, message: null, savedAt: previous.savedAt, values: { body } });

  if (!isUuid(projectId)) return fail(TRY_AGAIN);
  const classId = await projectGroup(projectId);
  if (!classId) return fail("This project isn't there any more. Please reload the page.");
  const profile = await groupEditor(classId, { teamProject: true });
  if (typeof profile === "string") return fail(profile);
  if (!body) return fail("Please write your feedback first.");
  if (body.length > FEEDBACK_LIMIT) return fail(`Feedback needs to be ${FEEDBACK_LIMIT.toLocaleString("en-US")} characters or fewer.`);

  const problem = await checkGroupText(profile, body, `group ${classId} project feedback`, { links: true });
  if (problem) return fail(problem);

  const { error } = await adminDb.from("project_feedback").insert({ project_id: projectId, author_id: profile.id, body });
  if (error) {
    console.error("Adding project feedback failed:", error.message);
    return fail(TRY_AGAIN);
  }
  refresh(classId, projectId);
  return { error: null, message: "Feedback added. Everyone in the group can see it now.", savedAt: Date.now() };
}

/**
 * The person saving the shared notes, if they may: the group's
 * facilitators, mentors and admins, and its students unless suspended. "View as" is read-only.
 * Otherwise a plain reason.
 */
async function notesEditor(classId: string): Promise<Profile | string> {
  const editor = await getEditor();
  if ("error" in editor) return editor.error;
  const { profile } = editor;
  if (profile.role !== "student") return groupEditor(classId, { teamProject: true });
  const groups = await connectedClassIds(profile, { includeMentees: false }).catch(() => null);
  if (groups === null) return TRY_AGAIN;
  if (!groups.includes(classId)) return "Only the people in this group can change its notes.";
  const standing = await postingState(profile);
  if (standing === "paused") return "Your posting is paused for now, so you can read the notes but not change them.";
  if (standing !== "ok") return TRY_AGAIN;
  return profile;
}

/**
 * The group's shared notes. Only if nobody else saved since this person opened the
 * page, so nobody's changes are overwritten. Students' notes can't include links (like Community);
 * mentors' and staff's can. Every save goes through the automatic check.
 */
export async function saveNotes(previous: ProjectFormState, formData: FormData): Promise<ProjectFormState> {
  const projectId = String(formData.get("projectId") ?? "");
  const version = String(formData.get("version") ?? "");
  const notes = cleanText(formData.get("notes"));
  const fail = (error: string): ProjectFormState => ({ error, message: null, savedAt: previous.savedAt, values: { notes } });

  if (!isUuid(projectId)) return fail(TRY_AGAIN);
  const classId = await projectGroup(projectId);
  if (!classId) return fail("This project isn't there any more. Please reload the page.");
  const profile = await notesEditor(classId);
  if (typeof profile === "string") return fail(profile);
  if (notes.length > NOTES_LIMIT) return fail(`The notes need to be ${NOTES_LIMIT.toLocaleString("en-US")} characters or fewer.`);

  // Students can't add links, but links a mentor or facilitator already saved in the notes stay
  // allowed, so a student can still save the notes around them (from the review). Only a
  // whole saved link counts: a longer address that starts the same way is a new link (from the
  // review). Punctuation at the end ("page." or "page,") doesn't matter.
  let toCheck = notes;
  if (profile.role === "student") {
    const { data: current, error: currentError } = await adminDb.from("projects").select("notes").eq("id", projectId).single();
    if (currentError) {
      console.error("Loading project notes failed:", currentError.message);
      return fail(TRY_AGAIN);
    }
    const saved = new Set((((current.notes as string | null) ?? "").match(LINKS) ?? []).map(withoutEndPunctuation));
    toCheck = notes.replace(LINKS, (link) => (saved.has(withoutEndPunctuation(link)) ? " " : link));
  }
  const problem = await checkGroupText(profile, toCheck, `group ${classId} project notes`, { links: profile.role !== "student" });
  if (problem) return fail(problem);

  const newVersion = new Date().toISOString();
  let query = adminDb
    .from("projects")
    .update({ notes: notes || null, notes_updated_at: newVersion, notes_updated_by: profile.id })
    .eq("id", projectId);
  query = version ? query.eq("notes_updated_at", version) : query.is("notes_updated_at", null);
  const { data: saved, error } = await query.select("id");
  if (error) {
    console.error("Saving project notes failed:", error.message);
    return fail(TRY_AGAIN);
  }
  if (!saved?.length) {
    return fail(
      "Someone else saved the notes since you opened this page, so yours weren't saved. Copy your text, reload the page to see their changes, then add yours.",
    );
  }
  refresh(classId, projectId);
  return {
    error: null,
    message: "Saved. Everyone in the group can see it now.",
    savedAt: Date.now(),
    values: { submitted: notes },
    version: newVersion,
  };
}
