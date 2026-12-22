"use server";

import { revalidatePath } from "next/cache";
import { getActingAdmin } from "@/lib/admin";
import { supabase as adminDb } from "@/lib/clients";
import { checkGroupText } from "@/lib/group-edits";
import { PEER_NAME_LIMIT } from "@/lib/peer-group-limits";
import { isTier } from "@/lib/people-labels";
import { isProjectField } from "@/lib/project-limits";
import { cleanText, isUuid } from "@/lib/text";

/**
 * Career groups, admins only ("View as" is read-only): make a group
 * with its grade and career field, change them, and add or take off its students, facilitators and
 * mentors (cleared mentors only). A student can be in more than one career group. A group's Saturdays,
 * summary and plan are set where they always were: the Schedule and the group's Edit page.
 */

export type GroupFormState = { error: string | null; message: string | null; savedAt: number; values?: Record<string, string> };

const TRY_AGAIN = "Something went wrong, and nothing was saved. Please try again.";
const ONLY_ADMINS = "Only admins can change career groups.";

function refresh() {
  revalidatePath("/admin/groups");
  revalidatePath("/my-programs", "layout");
  revalidatePath("/schedule");
  revalidatePath("/my-students");
  revalidatePath("/messages");
}

async function isCareerGroup(id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const { data } = await adminDb.from("classes").select("kind").eq("id", id).maybeSingle();
  return data?.kind === "career";
}

/** Read and check a group's name, grade and career field from the form */
async function readDetails(formData: FormData, admin: NonNullable<Awaited<ReturnType<typeof getActingAdmin>>>) {
  const name = cleanText(formData.get("name")).replace(/\s+/g, " ");
  const tier = String(formData.get("tier") ?? "");
  const field = String(formData.get("field") ?? "");
  const values = { name, tier, field };
  if (!name) return { error: "Please give the group a name, like “Healthcare Group.”", values };
  if (name.length > PEER_NAME_LIMIT) return { error: `Please keep the name to ${PEER_NAME_LIMIT} characters.`, values };
  if (tier !== "" && !isTier(tier)) return { error: TRY_AGAIN, values };
  if (field !== "" && !isProjectField(field)) return { error: TRY_AGAIN, values };
  const problem = await checkGroupText(admin, name, "career group name", {});
  if (problem) return { error: problem, values };
  return { error: null, values, row: { name, tier: tier || null, cluster: field || null } };
}

/** A new career group */
export async function createGroup(previous: GroupFormState, formData: FormData): Promise<GroupFormState> {
  const admin = await getActingAdmin();
  if (!admin) return { error: ONLY_ADMINS, message: null, savedAt: previous.savedAt };
  const read = await readDetails(formData, admin);
  if (read.error || !read.row) return { error: read.error, message: null, savedAt: previous.savedAt, values: read.values };
  const { error } = await adminDb.from("classes").insert({ ...read.row, kind: "career" });
  if (error) {
    console.error("Making a career group failed:", error.message);
    return { error: TRY_AGAIN, message: null, savedAt: previous.savedAt, values: read.values };
  }
  refresh();
  return {
    error: null,
    message: `Made “${read.row.name}.” Now add its students and adults, and its Saturdays on the Schedule.`,
    savedAt: Date.now(),
  };
}

/** A group's name, grade and career field */
export async function saveGroupDetails(previous: GroupFormState, formData: FormData): Promise<GroupFormState> {
  const group = String(formData.get("group") ?? "");
  const admin = await getActingAdmin();
  if (!admin) return { error: ONLY_ADMINS, message: null, savedAt: previous.savedAt };
  if (!(await isCareerGroup(group))) return { error: TRY_AGAIN, message: null, savedAt: previous.savedAt };
  const read = await readDetails(formData, admin);
  if (read.error || !read.row) return { error: read.error, message: null, savedAt: previous.savedAt, values: read.values };
  const { error } = await adminDb.from("classes").update(read.row).eq("id", group).eq("kind", "career");
  if (error) {
    console.error("Saving a career group failed:", error.message);
    return { error: TRY_AGAIN, message: null, savedAt: previous.savedAt, values: read.values };
  }
  refresh();
  return { error: null, message: "Saved.", savedAt: Date.now() };
}

/** Add a student, facilitator or cleared mentor */
export async function addToGroup(previous: GroupFormState, formData: FormData): Promise<GroupFormState> {
  const group = String(formData.get("group") ?? "");
  const person = String(formData.get("person") ?? "");
  const fail = (error: string): GroupFormState => ({ error, message: null, savedAt: previous.savedAt });
  if (!(await getActingAdmin())) return fail(ONLY_ADMINS);
  if (!(await isCareerGroup(group))) return fail(TRY_AGAIN);
  if (!isUuid(person)) return fail("Please choose someone to add.");
  const { data: who } = await adminDb.from("profiles").select("role, training_complete").eq("id", person).maybeSingle();
  if (!who || !["student", "instructor", "mentor"].includes(who.role as string)) return fail("Please choose a student, facilitator or mentor.");
  if (who.role === "mentor" && !who.training_complete) return fail("This mentor isn't cleared yet, so the mentor can't be in a group.");
  const { error } =
    who.role === "student"
      ? await adminDb.from("enrollments").upsert({ class_id: group, student_id: person }, { onConflict: "class_id,student_id", ignoreDuplicates: true })
      : who.role === "instructor"
        ? await adminDb.from("class_instructors").upsert({ class_id: group, instructor_id: person }, { onConflict: "class_id,instructor_id", ignoreDuplicates: true })
        : await adminDb.from("class_mentors").upsert({ class_id: group, mentor_id: person }, { onConflict: "class_id,mentor_id", ignoreDuplicates: true });
  if (error) {
    console.error("Adding someone to a career group failed:", error.message);
    return fail(TRY_AGAIN);
  }
  refresh();
  return { error: null, message: "Added.", savedAt: Date.now() };
}

/** Take someone off the group. Their chat messages and ticks stay, like any group; they just can't open it any more. */
export async function removeFromGroup(previous: GroupFormState, formData: FormData): Promise<GroupFormState> {
  const group = String(formData.get("group") ?? "");
  const person = String(formData.get("person") ?? "");
  const fail = (error: string): GroupFormState => ({ error, message: null, savedAt: previous.savedAt });
  if (!(await getActingAdmin())) return fail(ONLY_ADMINS);
  if (!(await isCareerGroup(group)) || !isUuid(person)) return fail(TRY_AGAIN);
  const results = await Promise.all([
    adminDb.from("enrollments").delete().eq("class_id", group).eq("student_id", person),
    adminDb.from("class_instructors").delete().eq("class_id", group).eq("instructor_id", person),
    adminDb.from("class_mentors").delete().eq("class_id", group).eq("mentor_id", person),
  ]);
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    console.error("Taking someone off a career group failed:", failed.error.message);
    return fail(TRY_AGAIN);
  }
  refresh();
  return { error: null, message: "Taken off the group.", savedAt: Date.now() };
}
