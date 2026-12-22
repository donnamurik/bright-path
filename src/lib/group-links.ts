import { supabase as adminDb } from "@/lib/clients";
import type { Profile } from "@/lib/roles";

/**
 * Who may see the outside chat links (from the code review): students, facilitators and
 * admins. Not parents, and not mentors until the program director decides: a WhatsApp group shows
 * every member's phone number and lets adults message students privately, outside the group chat
 * staff can read (the mentor rule: contact only in the group chat, or by email to their program email address
 * with programs@ copied).
 */
export function seesChatLinks(profile: Pick<Profile, "role">): boolean {
  return profile.role === "student" || profile.role === "instructor" || profile.role === "admin";
}

/**
 * A group's Slack and WhatsApp links. Read with the secret key: only call it after
 * checking this person can open the group (getGroupPage does) and seesChatLinks. The database
 * rule allows the same people: the group's students and facilitators, and admins.
 * Both null if none are set or they couldn't load (the buttons are just left out).
 */
export type GroupChatLinks = { slack: string | null; whatsapp: string | null };

export async function getGroupChatLinks(classId: string): Promise<GroupChatLinks> {
  const { data, error } = await adminDb
    .from("group_chat_links")
    .select("slack_url, whatsapp_url")
    .eq("class_id", classId)
    .maybeSingle();
  if (error) console.error("Loading a group's chat links failed:", error.message);
  return { slack: (data?.slack_url as string | null) ?? null, whatsapp: (data?.whatsapp_url as string | null) ?? null };
}

/**
 * The program-wide links: one Bright Path Slack link and one Bright Path WhatsApp group,
 * for students, facilitators and admins (seesChatLinks; the database rule says the same). Both null
 * for anyone else, or if none are set or they couldn't load.
 */
export async function getProgramChatLinks(profile: Profile): Promise<GroupChatLinks> {
  const none = { slack: null, whatsapp: null };
  if (!seesChatLinks(profile)) return none;
  const { data, error } = await adminDb.from("program_chat_links").select("slack_url, whatsapp_url").maybeSingle();
  if (error) {
    console.error("Loading the program's chat links failed:", error.message);
    return none;
  }
  return { slack: (data?.slack_url as string | null) ?? null, whatsapp: (data?.whatsapp_url as string | null) ?? null };
}
