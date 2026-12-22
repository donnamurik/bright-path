import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import type { UserIdentity } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { supabase as adminDb } from "@/lib/clients";
import { createClient } from "@/lib/supabase/server";
import { HOME, type Role } from "@/lib/roles";
import { GOOGLE_FAILED, GOOGLE_REFUSED, staffGoogleAllowed } from "@/lib/staff-google";

/**
 * Where Google sends staff back after "Continue with Google".
 *
 * Google only proves who someone is. This page decides whether they may come in, on the
 * server: an @example.org Workspace account that belongs to an existing admin or
 * facilitator account (src/lib/staff-google.ts). Anyone else is logged out straight away and
 * sent back to the login page, which suggests the email link instead.
 *
 * Accounts stay invitation only: "Allow new users to sign up" must be off in Supabase (README),
 * so Supabase itself refuses Google accounts with no login. This page is a second check for the
 * app's own button. Google sends the person's name and profile photo too: the app never reads
 * or shows them (everyone's picture is their chosen avatar).
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  if (!code) {
    // Supabase refused (no account, with sign-ups off) or it was cancelled at Google
    const description = params.get("error_description") ?? "";
    if (params.get("error")) console.error("Google sign-in was refused:", description);
    const refused = /sign ?ups? not allowed|signups not allowed/i.test(description);
    redirect(`/login?google=${refused ? GOOGLE_REFUSED : GOOGLE_FAILED}`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    // Never log the email address, only what went wrong
    console.error("Google sign-in didn't finish:", error?.message ?? "no user");
    redirect(`/login?google=${GOOGLE_FAILED}`);
  }

  const user = data.user;
  const { data: profile, error: profileError } = await adminDb
    .from("profiles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle<{ role: Role }>();
  if (profileError) {
    // A database problem must never let someone in: log out and try again later
    console.error("Google sign-in couldn't check the account:", profileError.message);
    await supabase.auth.signOut({ scope: "local" });
    redirect(`/login?google=${GOOGLE_FAILED}`);
  }

  const identities = user.identities ?? [];
  const google = identities.find((identity) => identity.provider === "google");
  // Google's "hosted domain": which Workspace the account belongs to (none for personal accounts)
  const claims = google?.identity_data?.custom_claims as { hd?: unknown } | undefined;
  const hostedDomain = claims?.hd ?? (user.user_metadata?.custom_claims as { hd?: unknown } | undefined)?.hd;

  if (!profile || !staffGoogleAllowed(user.email, profile.role, hostedDomain)) {
    await turnAway(user.id, Boolean(profile), identities, google, supabase);
    redirect(`/login?google=${GOOGLE_REFUSED}`);
  }

  revalidatePath("/", "layout"); // refresh the header so it shows "Logged in as…"
  redirect(HOME[profile.role]);
}

/**
 * Leaves nothing behind for someone who isn't staff:
 *  - An existing student, parent or mentor (for example with a Gmail address): Supabase has just
 *    attached Google to their login, so remove it again. Their email link keeps working.
 *  - A login made only by Google with no account (possible only if sign-ups were left on): delete it.
 * Then log out.
 */
async function turnAway(
  userId: string,
  hasProfile: boolean,
  identities: UserIdentity[],
  google: UserIdentity | undefined,
  supabase: Awaited<ReturnType<typeof createClient>>,
) {
  const onlyGoogle = identities.length > 0 && identities.every((identity) => identity.provider === "google");

  if (google && identities.length > 1) {
    const { error } = await supabase.auth.unlinkIdentity(google);
    if (error) console.error("Couldn't remove Google from a refused login:", error.message);
  }
  await supabase.auth.signOut({ scope: "local" });

  if (!hasProfile && onlyGoogle) {
    const { error } = await adminDb.auth.admin.deleteUser(userId);
    if (error) console.error("Couldn't remove a refused Google login:", error.message);
  }
}
