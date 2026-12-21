"use server";

import { revalidatePath } from "next/cache";
import { supabase as adminDb } from "@/lib/clients";
import { requireAdmin } from "@/lib/admin";
import { DEMO_EMAIL_ENDING, isDemoEmail } from "@/lib/demo";

export type DemoState = { message: string | null; error: string | null };

/**
 * Creates a login for a demo person and marks them as a demo account. No email is sent and
 * there's no password: they log in with "Log in as a demo account" on /login.
 * FOR DEMO / TESTING ONLY. Real people get an invitation email.
 */
export async function createDemoAccount(_previous: DemoState, formData: FormData): Promise<DemoState> {
  // Check again here: pages hide buttons, but only the server can truly block someone.
  await requireAdmin();

  const profileId = String(formData.get("profileId") ?? "");
  if (!profileId) return { message: null, error: "Please choose a person." };

  // Look up the profile fresh from the database (never trust what the browser sent)
  const { data: profile } = await adminDb
    .from("profiles")
    .select("id, first_name, last_name, role, email, user_id")
    .eq("id", profileId)
    .maybeSingle();

  if (!profile) return { message: null, error: "That person wasn't found." };
  if (!isDemoEmail(profile.email)) {
    return { message: null, error: `Only demo people (emails ending ${DEMO_EMAIL_ENDING}) can get a demo login.` };
  }
  if (profile.user_id) return { message: null, error: "That person already has a login." };
  if (profile.role === "admin") return { message: null, error: "Admin logins can't be made here." };

  // 1. Create the login. email_confirm: true = no confirmation email needed.
  const { data: created, error: createError } = await adminDb.auth.admin.createUser({
    email: profile.email!,
    email_confirm: true,
  });

  if (createError || !created.user) {
    console.error("Create demo login failed:", createError?.message);
    return {
      message: null,
      error: "Supabase couldn't create that login. A login with this email may already exist.",
    };
  }

  // 2. Link the new login to the profile (this is what gives it its role) and mark it as demo
  const { error: linkError } = await adminDb
    .from("profiles")
    .update({ user_id: created.user.id, is_demo: true })
    .eq("id", profile.id);

  if (linkError) {
    // Undo step 1 so we don't leave a login with no profile
    await adminDb.auth.admin.deleteUser(created.user.id);
    console.error("Linking demo login failed:", linkError.message);
    return { message: null, error: "Something went wrong linking the login. Nothing was saved." };
  }

  revalidatePath("/admin/demo-accounts");
  return {
    message: `Done! ${profile.first_name} (${profile.role}) is now a demo account. Log in as them from "Trying Out the Prototype?" on the home page.`,
    error: null,
  };
}
