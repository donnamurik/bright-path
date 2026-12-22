"use server";

import { LIMITS, networkKey, overLimit, SLOW_DOWN } from "@/lib/rate-limit";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { VIEW_AS_COOKIE } from "@/lib/view-as";
import { redirect } from "next/navigation";
import { supabase as adminDb } from "@/lib/clients";
import { createClient } from "@/lib/supabase/server";
import { homePathFor } from "@/lib/roles";
import { demoLoginsOn, isDemoEmail } from "@/lib/demo";
import { demoAdminAllowed } from "@/lib/demo-rules";
import { GOOGLE_FAILED, STAFF_EMAIL_DOMAIN } from "@/lib/staff-google";

export type LinkState = { sent: boolean; error: string | null };

/**
 * Runs on the server when someone asks for a login link.
 * Supabase emails it through Bird, using the "Magic link" template.
 */
export async function sendLoginLink(_previous: LinkState, formData: FormData): Promise<LinkState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { sent: false, error: "Please enter your email." };
  // Rate limit: per network only, always counted (Supabase also limits each address; a
  // per-address limit here would let anyone block a student's login links, from the code review)
  if (await overLimit(`login:net:${await networkKey()}`, LIMITS.loginPerNetwork)) {
    return { sent: false, error: SLOW_DOWN };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    // Accounts are created by invitation only, so never make a new one here
    options: { shouldCreateUser: false },
  });

  // Log problems for us to see in the terminal / Vercel logs (never the email address)...
  if (error && error.code !== "otp_disabled") console.error("Login link failed:", error.message);

  // ...but always show the same message, so this page never reveals who has an account.
  return { sent: true, error: null };
}

/**
 * "Continue with Google", for staff only. Sends the browser to Google, which sends
 * it back to /auth/google, where the server checks it's an existing staff account.
 * `hd` asks Google to show only example.org accounts (a hint for the chooser, not the
 * check: /auth/google does the real check).
 */
export async function signInWithGoogle() {
  // This site's address. The browser sends it with every form ("Origin"); otherwise use the host.
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const origin = requestHeaders.get("origin") ?? (host ? `${protocol}://${host}` : null);
  if (!origin) {
    console.error("Google sign-in couldn't start: this site's address is unknown");
    redirect(`/login?google=${GOOGLE_FAILED}`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      // Supabase only accepts this if it's exactly on its Redirect URLs list (README, Staff
      // Sign-In With Google); a made-up address can't receive the sign-in.
      redirectTo: `${origin}/auth/google`,
      queryParams: { hd: STAFF_EMAIL_DOMAIN, prompt: "select_account" },
    },
  });
  if (error || !data.url) {
    console.error("Google sign-in couldn't start:", error?.message ?? "no address");
    redirect(`/login?google=${GOOGLE_FAILED}`);
  }
  redirect(data.url);
}

export type DemoLoginState = { error: string | null };

/**
 * "Log in as a demo account": logs in without an email. PROTOTYPE ONLY.
 * The server asks Supabase for a one-time link with the secret key (no email is sent)
 * and uses it straight away. See src/lib/demo.ts for the safety checks.
 */
export async function demoLogin(_previous: DemoLoginState, formData: FormData): Promise<DemoLoginState> {
  if (!demoLoginsOn()) return { error: "Demo logins are turned off." };

  const profileId = String(formData.get("profileId") ?? "");
  if (!profileId) return { error: "Please choose a demo account." };

  // Look up the profile fresh from the database (never trust what the browser sent)
  const { data: profile } = await adminDb
    .from("profiles")
    .select("email, role, is_demo, user_id")
    .eq("id", profileId)
    .maybeSingle();

  // The demo admin only on a developer's own computer (pnpm dev); never on the live site (src/lib/demo-rules.ts)
  const adminBlocked = profile?.role === "admin" && !demoAdminAllowed();
  if (!profile?.is_demo || !profile.user_id || adminBlocked || !isDemoEmail(profile.email)) {
    return { error: "That isn't a demo account." };
  }

  const { data: link, error: linkError } = await adminDb.auth.admin.generateLink({
    type: "magiclink",
    email: profile.email!,
  });
  if (linkError || !link.properties?.hashed_token) {
    console.error("Demo login link failed:", linkError?.message);
    return { error: "Couldn't log in to that demo account. Please try again." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    type: "email",
    token_hash: link.properties.hashed_token,
  });
  if (error || !data.user) {
    console.error("Demo login failed:", error?.message);
    return { error: "Couldn't log in to that demo account. Please try again." };
  }

  revalidatePath("/", "layout"); // refresh the header so it shows "Logged in as…"
  redirect(await homePathFor(data.user.id));
}

/** Runs on the server when someone clicks "Log out". */
export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).delete(VIEW_AS_COOKIE); // also leave any admin "View as"
  revalidatePath("/", "layout");
  redirect("/login");
}

/**
 * Runs after 30 minutes without activity (see src/app/idle-logout.tsx).
 * Logs out only this browser ("local"), so someone's phone stays logged in when the
 * shared family or school computer logs out. The login page then says why.
 */
export async function idleLogout() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  (await cookies()).delete(VIEW_AS_COOKIE);
  revalidatePath("/", "layout");
  redirect("/login?idle=1");
}
