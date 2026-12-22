"use server";

import { revalidatePath } from "next/cache";
import { supabase as adminDb } from "@/lib/clients";
import { isSlackLink, isWhatsAppLink, tidyChatLink } from "@/lib/group-limits";
import { getEditor } from "@/lib/roles";
import { cleanText } from "@/lib/text";

export type ProgramLinksState = { error: string | null; message: string | null; values?: { slack: string; whatsapp: string } };

/**
 * The program-wide chat links: one Bright Path Slack link and one WhatsApp group, for
 * everyone in the program. Admins only, not in "View as". Only a real Slack address or WhatsApp
 * group invite (the database checks the same). An empty box removes that link.
 */
export async function saveProgramChatLinks(_previous: ProgramLinksState, formData: FormData): Promise<ProgramLinksState> {
  const slack = tidyChatLink(cleanText(formData.get("slack")), "slack");
  const whatsapp = tidyChatLink(cleanText(formData.get("whatsapp")), "whatsapp");
  const fail = (error: string): ProgramLinksState => ({ error, message: null, values: { slack, whatsapp } });

  const editor = await getEditor();
  if ("error" in editor) return fail(editor.error);
  if (editor.profile.role !== "admin") return fail("Only admins can change the program's chat links.");
  if (slack && !isSlackLink(slack)) return fail("The Slack link needs to start with https:// and be a slack.com address.");
  if (whatsapp && !isWhatsAppLink(whatsapp)) {
    return fail("The WhatsApp link needs to be a group invite link that starts with https://chat.whatsapp.com/.");
  }

  const { error } = await adminDb.from("program_chat_links").upsert(
    { id: true, slack_url: slack || null, whatsapp_url: whatsapp || null, updated_at: new Date().toISOString(), updated_by: editor.profile.id },
    { onConflict: "id" },
  );
  if (error) {
    console.error("Saving the program's chat links failed:", error.message);
    return fail("Something went wrong, and nothing was saved. Please try again.");
  }
  revalidatePath("/admin");
  revalidatePath("/admin/links");
  revalidatePath("/student");
  revalidatePath("/messages");
  return { error: null, message: "Saved. Students and facilitators see the links on home pages and in Messages." };
}
