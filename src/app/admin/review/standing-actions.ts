"use server";

import { revalidatePath } from "next/cache";
import { supabase as adminDb } from "@/lib/clients";
import { getActingAdmin as getAdmin } from "@/lib/admin";
import { canBeSuspended, formatEnd, isSuspensionLength, SUSPENDED_NOW, SUSPENSION_LENGTHS } from "@/lib/consequences";
import type { Profile, Role } from "@/lib/roles";
import { isUuid } from "@/lib/text";

/**
 * Admin: suspend a student's posting, or lift a suspension (part 2). Students only
 * (decided Nov 19). There's no separate warning: anything held shows the writer a rules
 * reminder automatically (src/lib/moderation.ts). Saved with the secret key after checking an
 * admin is asking; "View as" is read-only. Each one is also recorded in the audit log
 * (moderation_actions, kind "person"), and only what really happened is recorded: if the audit
 * record can't be saved, the suspension is taken back (or the lift undone).
 */

const TRY_AGAIN = "Something went wrong, and nothing was changed. Please try again.";
/** When even putting things back failed: don't claim nothing changed */
const CHECK_REVIEW = "Something went wrong, and it may have been saved without its audit record. Please reload Review to see what was saved.";

/** Runs an undo step; returns false (and logs it) if the undo itself failed */
async function undo(step: PromiseLike<{ error: { message: string } | null }>, what: string): Promise<boolean> {
  const { error } = await step;
  if (error) console.error(`Undoing ${what} failed:`, error.message);
  return !error;
}

/** The student, if this person exists and can be suspended (students only) */
async function findStudent(personId: string) {
  if (!isUuid(personId)) return null;
  const { data } = await adminDb.from("profiles").select("id, role").eq("id", personId).maybeSingle();
  return data && canBeSuspended(data.role as Role) ? (data.id as string) : null;
}

/** What the suspension was about: a report or an automatic check, if valid */
function about(context: { reportId?: string | null; checkId?: string | null }) {
  return {
    report_id: context.reportId && isUuid(context.reportId) ? context.reportId : null,
    check_id: context.checkId && isUuid(context.checkId) ? context.checkId : null,
  };
}

/** Saves the audit record. Returns false if it couldn't be saved. */
async function audit(admin: Profile, action: "suspend" | "lift", personId: string, note: string | null) {
  const { error } = await adminDb.from("moderation_actions").insert({
    admin_id: admin.id,
    action,
    kind: "person",
    item_id: personId,
    author_id: personId,
    note,
  });
  if (error) console.error("Recording a suspension failed:", error.message);
  return !error;
}

function refresh() {
  revalidatePath("/admin/review");
  revalidatePath("/admin/audit-log");
  revalidatePath("/community");
}

/** Admin: pause a student's posting for a set time (placeholder lengths in consequences.ts). */
export async function suspendStudent(
  personId: string,
  length: string,
  context: { reportId?: string | null; checkId?: string | null } = {},
): Promise<string | null> {
  const admin = await getAdmin();
  if (!admin) return "Only admins can do this.";
  if (!isSuspensionLength(length)) return TRY_AGAIN;
  const student = await findStudent(personId);
  if (!student) return "Only students can be suspended.";

  // One suspension at a time, so "Lift" always really lifts it
  const { data: current, error: currentError } = await adminDb
    .from("account_actions")
    .select("ends_at")
    .eq("person_id", student)
    .eq("action", "suspend")
    .is("lifted_at", null)
    .gt("ends_at", new Date().toISOString())
    .limit(1);
  if (currentError) {
    console.error("Checking for a suspension failed:", currentError.message);
    return TRY_AGAIN;
  }
  if (current.length > 0) {
    return `Already suspended until ${formatEnd(current[0].ends_at as string)}. To change the length, lift it under "${SUSPENDED_NOW}" first.`;
  }

  const chosen = SUSPENSION_LENGTHS.find((l) => l.key === length)!;
  const endsAt = new Date(Date.now() + chosen.hours * 3600_000).toISOString();
  const { data, error } = await adminDb
    .from("account_actions")
    .insert({ person_id: student, admin_id: admin.id, action: "suspend", ends_at: endsAt, ...about(context) })
    .select("id")
    .single();
  if (error) {
    console.error("Saving a suspension failed:", error.message);
    return TRY_AGAIN;
  }
  if (!(await audit(admin, "suspend", student, chosen.label))) {
    const undone = await undo(adminDb.from("account_actions").delete().eq("id", data.id), "a suspension");
    return undone ? TRY_AGAIN : CHECK_REVIEW;
  }
  refresh();
  return null;
}

/** Admin: lift a suspension early. They can post again straight away. */
export async function liftSuspension(suspensionId: string): Promise<string | null> {
  const admin = await getAdmin();
  if (!admin) return "Only admins can do this.";
  if (!isUuid(suspensionId)) return TRY_AGAIN;

  const { data: lifted, error } = await adminDb
    .from("account_actions")
    .update({ lifted_at: new Date().toISOString(), lifted_by: admin.id })
    .eq("id", suspensionId)
    .eq("action", "suspend")
    .is("lifted_at", null)
    .select("person_id");
  if (error) {
    console.error("Lifting a suspension failed:", error.message);
    return TRY_AGAIN;
  }
  // Already lifted (another admin, or a second click): nothing happened, nothing to record
  const personId = lifted?.[0]?.person_id as string | undefined;
  if (!personId) {
    refresh();
    return null;
  }
  if (!(await audit(admin, "lift", personId, null))) {
    const undone = await undo(
      adminDb.from("account_actions").update({ lifted_at: null, lifted_by: null }).eq("id", suspensionId),
      "a lift",
    );
    return undone ? TRY_AGAIN : CHECK_REVIEW;
  }
  refresh();
  return null;
}
