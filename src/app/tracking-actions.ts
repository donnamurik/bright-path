"use server";

import { revalidatePath } from "next/cache";
import { supabase as adminDb } from "@/lib/clients";
import { checkGroupText, groupEditor } from "@/lib/group-edits";
import { getSeasonDays } from "@/lib/program-days";
import { getEditor } from "@/lib/roles";
import { cleanText, isUuid } from "@/lib/text";
import { groupStudents, stepStudents, teamRoles, trackView } from "@/lib/tracking";
import { localDay } from "@/lib/local-time";
import { ITEM_LIMIT, MAX_ITEMS, PHASE_LIMIT, type ChecklistRow } from "@/lib/tracking-limits";

const TRY_AGAIN = "That didn't save. Please try again in a minute.";

/** "plan": a group's plan checklist item; "step": a project step */
type Which = "plan" | "step";

/** The group (and project, for a step) an item belongs to, or null if it's gone */
async function placeOf(which: Which, id: string): Promise<{ classId: string; projectId: string | null } | null> {
  if (which === "plan") {
    const { data } = await adminDb.from("plan_items").select("class_id").eq("id", id).maybeSingle();
    return data ? { classId: data.class_id as string, projectId: null } : null;
  }
  const { data } = await adminDb.from("project_steps").select("project_id, projects(class_id)").eq("id", id).maybeSingle();
  const classId = (data?.projects as unknown as { class_id: string } | null)?.class_id ?? null;
  return data && classId ? { classId, projectId: data.project_id as string } : null;
}

function refresh(place: { classId: string; projectId: string | null }) {
  revalidatePath(`/my-programs/${place.classId}`);
  if (place.projectId) revalidatePath(`/projects/${place.projectId}`);
  revalidatePath("/projects");
}

/**
 * A student ticks one of their own items, or unticks it (Dec 12). Only students in the group, never
 * "View as". Ticking isn't posting, so a paused student can still track their own work. A whole-group
 * event has no personal tick. Returns null, or why it didn't work.
 */
export async function tickItem(which: Which, id: string, done: boolean): Promise<string | null> {
  if ((which !== "plan" && which !== "step") || !isUuid(id) || typeof done !== "boolean") return TRY_AGAIN;
  const editor = await getEditor();
  if ("error" in editor) return editor.error;
  const { profile } = editor;
  const place = await placeOf(which, id);
  if (!place) return "That item isn't there any more. Please reload the page.";
  const students = await groupStudents(place.classId).catch(() => null);
  if (!students) return TRY_AGAIN;
  if ((await trackView(profile, place.classId, students)) !== "student") return "Only the students in this group tick their own items.";
  // A step for one team role (Dec 17) is ticked by the students with that role
  // (Taking a tick back is always allowed, even if their role changed since, from the code review)
  if (which === "step" && done) {
    const { data: step, error: stepError } = await adminDb.from("project_steps").select("role").eq("id", id).maybeSingle();
    const roles = await teamRoles([place.classId]).catch(() => null);
    if (stepError || !roles) return TRY_AGAIN;
    const roleOf = new Map([...roles].map(([k, v]) => [k.split(":")[1], v]));
    if (!stepStudents((step?.role as string | null) ?? null, students, roleOf).includes(profile.id)) {
      return "This step is for another role on your team.";
    }
  }
  if (which === "plan") {
    const { data: item } = await adminDb.from("plan_items").select("kind").eq("id", id).maybeSingle();
    if (item?.kind === "event") return "This is a whole-group event: it's completed for everyone once its Saturday has passed.";
  }
  const table = which === "plan" ? "plan_item_ticks" : "project_step_ticks";
  const key = which === "plan" ? "item_id" : "step_id";
  const { error } = done
    ? await adminDb.from(table).upsert({ [key]: id, student_id: profile.id, done_at: new Date().toISOString() }, { onConflict: `${key},student_id` })
    : await adminDb.from(table).delete().eq(key, id).eq("student_id", profile.id);
  if (error) {
    console.error("Saving a tick failed:", error.message);
    return TRY_AGAIN;
  }
  refresh(place);
  return null;
}

/**
 * A facilitator or admin marks an item completed for the whole group, or undoes that (
 * Dec 12: for example an event that happened early, or was cancelled). Not mentors. Returns
 * null, or why it didn't work.
 */
export async function markForGroup(which: Which, id: string, done: boolean): Promise<string | null> {
  if ((which !== "plan" && which !== "step") || !isUuid(id) || typeof done !== "boolean") return TRY_AGAIN;
  const editor = await getEditor();
  if ("error" in editor) return editor.error;
  const { profile } = editor;
  const place = await placeOf(which, id);
  if (!place) return "That item isn't there any more. Please reload the page.";
  const students = await groupStudents(place.classId).catch(() => null);
  if (!students) return TRY_AGAIN;
  if ((await trackView(profile, place.classId, students)) !== "staff") return "Only this group's facilitators and admins can mark this for the whole group.";
  const table = which === "plan" ? "plan_items" : "project_steps";
  const { error } = await adminDb
    .from(table)
    .update(done ? { done_at: new Date().toISOString(), done_by: profile.id } : { done_at: null, done_by: null })
    .eq("id", id);
  if (error) {
    console.error("Marking an item for the group failed:", error.message);
    return TRY_AGAIN;
  }
  refresh(place);
  return null;
}

export type ChecklistState = {
  error: string | null;
  message: string | null;
  savedAt: number;
  /** After a save: the checklist as saved, with each new item's id, so the next save keeps their ticks */
  rows?: ChecklistRow[];
};

/**
 * Save a group's plan checklist (Dec 12): its phases and items, each "each student does it" or a
 * "whole group event", with an optional Saturday. The group's facilitators, mentors and admins,
 * like the rest of the plan. Items keep their ticks while they keep their id; removed items take
 * their ticks with them. The words go through the automatic check.
 */
export async function saveChecklist(previous: ChecklistState, formData: FormData): Promise<ChecklistState> {
  const classId = String(formData.get("classId") ?? "");
  const fail = (error: string): ChecklistState => ({ error, message: null, savedAt: previous.savedAt });
  if (!isUuid(classId)) return fail(TRY_AGAIN);
  const profile = await groupEditor(classId);
  if (typeof profile === "string") return fail(profile);

  let rows: ChecklistRow[];
  try {
    const parsed: unknown = JSON.parse(String(formData.get("items") ?? "[]"));
    if (!Array.isArray(parsed)) return fail(TRY_AGAIN);
    rows = parsed.map((r) => ({
      id: isUuid(r?.id) ? (r.id as string) : null,
      phase: cleanText(r?.phase),
      title: cleanText(r?.title),
      kind: r?.kind === "event" ? "event" : "each",
      dueOn: typeof r?.dueOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.dueOn) ? r.dueOn : null,
    }));
  } catch {
    return fail(TRY_AGAIN);
  }
  rows = rows.filter((r) => r.title);
  if (rows.length > MAX_ITEMS) return fail(`A plan can have up to ${MAX_ITEMS} items.`);
  if (rows.some((r) => r.title.length > ITEM_LIMIT)) return fail(`Each item needs to be ${ITEM_LIMIT} characters or fewer.`);
  if (rows.some((r) => r.phase.length > PHASE_LIMIT)) return fail(`Each phase name needs to be ${PHASE_LIMIT} characters or fewer.`);
  // Phases are runs of items in a row; with more than one, each needs its own name, or they'd
  // merge when the page groups them (from the code review)
  const runs: string[] = [];
  rows.forEach((r, i) => {
    if (i === 0 || r.phase !== rows[i - 1].phase) runs.push(r.phase);
  });
  if (runs.length > 1 && (runs.some((n) => !n) || new Set(runs).size !== runs.length)) {
    return fail("When the plan has more than one phase, please give each phase its own name.");
  }

  const { data: current, error: loadError } = await adminDb.from("plan_items").select("id, due_on").eq("class_id", classId);
  if (loadError) {
    console.error("Loading a plan checklist failed:", loadError.message);
    return fail(TRY_AGAIN);
  }
  // Dates: this season's Bright Path Saturdays, or the date an item already had (an earlier season)
  const season = await getSeasonDays(localDay(new Date())).catch(() => null);
  if (!season) return fail(TRY_AGAIN);
  const saturdays = new Set(season.map((d) => d.day));
  const hadDate = new Map((current ?? []).map((r) => [r.id as string, (r.due_on as string | null) ?? null]));
  if (rows.some((r) => r.dueOn && !saturdays.has(r.dueOn) && !(r.id && hadDate.get(r.id) === r.dueOn))) {
    return fail("Please choose one of this season's Bright Path Saturdays.");
  }

  const text = [...new Set(rows.map((r) => r.phase).filter(Boolean)), ...rows.map((r) => r.title)].join("\n");
  const problem = await checkGroupText(profile, text, `group ${classId} plan checklist`, { links: true });
  if (problem) return fail(problem);

  // All at once (supabase/add-plan-tracking.sql, save_plan_checklist): removed items take their
  // ticks with them; kept items keep theirs
  const { error } = await adminDb.rpc("save_plan_checklist", { p_class: classId, p_items: rows });
  if (error) {
    console.error("Saving a plan checklist failed:", error.message);
    return fail(TRY_AGAIN);
  }
  revalidatePath(`/my-programs/${classId}`);
  revalidatePath(`/my-programs/${classId}/edit`);
  const saved = await loadChecklistRows(classId);
  // Without the saved list, a second save from this form would replace the new items (and their
  // ticks), so ask them to reload first
  if (!saved) return fail("Saved. Please reload the page before changing the checklist again.");
  return { error: null, message: "Saved. Everyone in the group can see the checklist now.", savedAt: Date.now(), rows: saved };
}

/** A group's checklist rows as the edit form uses them, or null if they can't be loaded */
async function loadChecklistRows(classId: string): Promise<ChecklistRow[] | null> {
  const { data, error } = await adminDb.from("plan_items").select("id, phase, title, kind, due_on").eq("class_id", classId).order("position");
  if (error) return null;
  return (data ?? []).map((r) => ({
    id: r.id as string,
    phase: (r.phase as string) ?? "",
    title: r.title as string,
    kind: r.kind === "event" ? "event" : "each",
    dueOn: (r.due_on as string | null) ?? null,
  }));
}
