"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/roles";

export type SettingsState = { message: string | null; error: string | null };

/**
 * Saves your own notification settings: email on or off, and new-message
 * alerts on or off (not for parents, who aren't in chats). Saved through your own login, so the
 * database rules only let you change your own row. Blocked while an admin is using "View as".
 * Texts aren't saved here yet: they wait for the US carrier registration.
 */
export async function saveSettings(_previous: SettingsState, formData: FormData): Promise<SettingsState> {
  const me = await getCurrentProfile();
  if (!me?.profile) return { message: null, error: "Please log in again." };
  if (me.viewingAs) return { message: null, error: "“View as” is read-only, so changes can't be saved." };

  const update: Record<string, boolean> = { email_opt_in: formData.get("email") === "on" };
  // Parents and admins aren't members of chats, so they have no new-message alerts to set
  if (me.profile.role !== "parent" && me.profile.role !== "admin") update.message_alerts = formData.get("alerts") === "on";

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(update).eq("id", me.profile.id);
  if (error) {
    console.error("Saving notification settings failed:", error.message);
    return { message: null, error: "Something went wrong, and your settings weren't saved. Please try again." };
  }
  revalidatePath("/settings");
  return { message: "Saved! Your notification settings are up to date.", error: null };
}
