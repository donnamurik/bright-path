"use server";

import { revalidatePath } from "next/cache";
import { supabase as adminDb } from "@/lib/clients";
import { getEditor } from "@/lib/roles";
import { isUuid } from "@/lib/text";
import { nextSaturday } from "@/lib/peer-groups";
import { localDay } from "@/lib/local-time";

const TRY_AGAIN = "Something went wrong, and nothing was saved. Please try again.";

/**
 * The peer leader's attendance follow-up (Dec 16): they tick "Checked in"
 * for a student in their group before a Saturday. Only that group's peer leader (not "View as").
 * Returns an error message, or null when it saved.
 */
export async function tickCheckin(groupId: string, studentId: string, saturday: string, done: boolean): Promise<string | null> {
  if (!isUuid(groupId) || !isUuid(studentId) || !/^\d{4}-\d{2}-\d{2}$/.test(saturday) || typeof done !== "boolean") return TRY_AGAIN;
  const editor = await getEditor();
  if ("error" in editor) return editor.error;
  const { profile } = editor;
  const [group, member] = await Promise.all([
    adminDb.from("classes").select("leader_id, kind").eq("id", groupId).maybeSingle(),
    adminDb.from("enrollments").select("student_id").eq("class_id", groupId).eq("student_id", studentId).maybeSingle(),
  ]);
  if (group.error || member.error) return TRY_AGAIN;
  if (group.data?.kind !== "peer" || group.data.leader_id !== profile.id || !profile.is_peer_leader) {
    return "Only this group's peer leader can tick check-ins.";
  }
  if (!member.data) return "They aren't in this group any more. Please reload the page.";
  // Only the next Saturday (an old page can't tick a past one, from the code review)
  const next = await nextSaturday(localDay(new Date())).catch(() => null);
  if (next?.day !== saturday) return "That Saturday has passed. Please reload the page for the next one.";
  const { error } = done
    ? await adminDb
        .from("peer_checkins")
        .upsert({ class_id: groupId, student_id: studentId, saturday, checked_by: profile.id, checked_at: new Date().toISOString() }, { onConflict: "class_id,student_id,saturday" })
    : await adminDb.from("peer_checkins").delete().eq("class_id", groupId).eq("student_id", studentId).eq("saturday", saturday);
  if (error) {
    console.error("Saving a check-in failed:", error.message);
    return TRY_AGAIN;
  }
  revalidatePath("/my-programs", "layout");
  revalidatePath("/admin/peer-groups");
  return null;
}
