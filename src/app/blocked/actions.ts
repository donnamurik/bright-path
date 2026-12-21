"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabase as adminDb } from "@/lib/clients";
import { getEditor } from "@/lib/roles";
import { isUuid } from "@/lib/text";

/**
 * Unblock, from the Blocked list. (Blocking itself happens in the Report form:
 * src/app/community/moderation-actions.ts.) Removes only this person's own block, saved with
 * the secret key after checking who's asking. "View as" is read-only.
 * It's a plain form, so it works without JavaScript: afterwards the list comes back with
 * ?done=unblocked or ?done=error (see block-notice.tsx).
 */
export async function unblock(formData: FormData): Promise<void> {
  const personId = String(formData.get("person") ?? "");
  const editor = await getEditor();
  if ("error" in editor || !isUuid(personId)) redirect("/blocked?done=error");

  const { error } = await adminDb.from("blocks").delete().eq("blocker_id", editor.profile.id).eq("blocked_id", personId);
  if (error) {
    console.error("Unblocking failed:", error.message);
    redirect("/blocked?done=error");
  }
  revalidatePath("/community");
  revalidatePath("/blocked");
  redirect("/blocked?done=unblocked");
}
