import { supabase as adminDb } from "@/lib/clients";
import { alertStaff } from "@/lib/moderate";
import { checkContent } from "@/lib/moderation";
import type { Profile } from "@/lib/roles";

/**
 * The automatic check for PRIVATE text (decided Nov 23 for private reminders, and Nov 24 for My
 * Path): only the student sees it, so it's never held or refused for unkind words or contact
 * details, and it isn't recorded. But a safety signal (for example signs they may hurt themselves)
 * is recorded for Review (kind 'private') and emails the admins right away, as everywhere else in
 * the app. The page tells them this plainly. (An open question.)
 * Returns true if the text had a safety signal, so the page can show the support message.
 */
export async function checkPrivateText(profile: Profile, text: string, where: string): Promise<boolean> {
  if (!text.trim()) return false;
  const result = checkContent(text);
  if (result.category !== "safety") return false;
  const { data, error } = await adminDb
    .from("moderation_checks")
    .insert({
      author_id: profile.id,
      kind: "private",
      location: where,
      outcome: "held",
      category: "safety",
      reason: result.reason,
      text, // kept so a staff member can follow up
      staff_alerted: true,
    })
    .select("id")
    .single();
  if (error) console.error("Recording a safety signal in private text failed:", error.message);
  await alertStaff(data?.id ?? null, "private");
  return true;
}
