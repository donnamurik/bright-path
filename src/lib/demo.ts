import { supabase as adminDb } from "@/lib/clients";
import { demoAdminAllowed } from "@/lib/demo-rules";
import { ROLE_LABEL, type Role } from "@/lib/roles";

/**
 * "Log in as a demo account". PROTOTYPE ONLY: remove before real use
 * (listed in the README hand-off notes).
 *
 * Demo logins skip the email, so they are locked down three ways:
 *  1. DEMO_LOGINS=on must be set (in .env.local, or in Vercel only while showing a demo)
 *  2. the profile is marked is_demo (only the server or SQL Editor can set it)
 *  3. its email ends in @messagebird.dev (a demo address that can't receive real mail)
 * Admin accounts are never offered on the live site or previews, because an admin can send
 * real texts through Bird. The one exception: on a developer's own computer (`pnpm dev`), the demo
 * admin is offered so admin tools can be tested there (see src/lib/demo-rules.ts).
 */

export const DEMO_EMAIL_ENDING = "@messagebird.dev";

export function demoLoginsOn(): boolean {
  return process.env.DEMO_LOGINS === "on";
}

export function isDemoEmail(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase().endsWith(DEMO_EMAIL_ENDING);
}

export type DemoAccountOption = { id: string; label: string };

/**
 * Demo people who have a login, for the list on /login. Admins are left out, except on
 * a developer's own computer (`pnpm dev`, see src/lib/demo-rules.ts).
 */
export async function listDemoAccounts(): Promise<DemoAccountOption[]> {
  let query = adminDb
    .from("profiles")
    .select("id, first_name, last_name, role, email")
    .eq("is_demo", true)
    .not("user_id", "is", null)
    .like("email", `%${DEMO_EMAIL_ENDING}`)
    .order("role")
    .order("first_name");
  if (!demoAdminAllowed()) query = query.neq("role", "admin");
  const { data, error } = await query;

  if (error || !data) {
    console.error("Loading demo accounts failed:", error?.message);
    return [];
  }

  return data.map((p) => ({
    id: p.id,
    label: `${p.first_name} ${p.last_name} (${ROLE_LABEL[p.role as Role] ?? p.role})`,
  }));
}
