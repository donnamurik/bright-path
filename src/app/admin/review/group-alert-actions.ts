"use server";

import { revalidatePath } from "next/cache";
import { getActingAdmin } from "@/lib/admin";
import { supabase as adminDb } from "@/lib/clients";
import { ALERT_KINDS } from "@/lib/review";
import { isUuid } from "@/lib/text";

/**
 * Admin: mark a group plan alert as reviewed. The held
 * text was never saved to the group; this records that a staff member saw it and followed up,
 * and takes it off the Review tab. Only the first review counts (two admins at once: nothing
 * changes the second time). "View as" is read-only.
 */
export async function markGroupAlertReviewed(checkId: string): Promise<string | null> {
  const admin = await getActingAdmin();
  if (!admin) return "Only admins can do this.";
  if (!isUuid(checkId)) return "That alert isn't there any more.";
  const { error } = await adminDb
    .from("moderation_checks")
    .update({ reviewed_at: new Date().toISOString(), reviewed_by: admin.id })
    .eq("id", checkId)
    .in("kind", ALERT_KINDS)
    .is("reviewed_at", null);
  if (error) {
    console.error("Marking a group plan alert as reviewed failed:", error.message);
    return "Something went wrong, and nothing was changed. Please try again.";
  }
  revalidatePath("/admin/review");
  revalidatePath("/admin");
  return null;
}
