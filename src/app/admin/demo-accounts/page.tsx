import type { Metadata } from "next";
import { Suspense } from "react";
import { supabase as adminDb } from "@/lib/clients";
import { requireAdmin } from "@/lib/admin";
import { ROLE_LABEL, type Role } from "@/lib/roles";
import { isDemoEmail } from "@/lib/demo";
import { DemoAccountForm, type ProfileOption } from "./demo-account-form";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { throwIfTimedOut } from "@/lib/time-limits";

export const metadata: Metadata = { title: "Demo Logins · Bright Path" };

/**
 * Admin-only page for creating demo logins without sending emails.
 * FOR THE PROTOTYPE ONLY. Real people get an invitation email.
 */
export default function DemoAccountsPage() {
  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-12">
      <PageHeading
        eyebrow="Admin"
        title="Demo Logins"
        description={
          <>
            Create a login for a demo person so you can test what students, parents and
            facilitators see. No email is sent and there&rsquo;s no password: pick them in
            &ldquo;Trying Out the Prototype?&rdquo; on the home page (or on the login page). <strong>For testing only</strong>: real people
            get an invitation email.
          </>
        }
      />
      <Suspense fallback={<LoadingStatus className="mt-6" />}>
        <DemoAccounts />
      </Suspense>
    </main>
  );
}

/** Checks you're an admin, then loads everyone from the profiles table. */
async function DemoAccounts() {
  await requireAdmin();

  const { data: profiles, error } = await adminDb
    .from("profiles")
    .select("id, first_name, last_name, role, email, user_id")
    .order("role")
    .order("first_name");
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content

  if (error || !profiles) {
    return (
      <p role="alert" className="mt-6 font-bold text-cranberry">
        Couldn&rsquo;t load profiles. Check the terminal for details.
      </p>
    );
  }

  const label = (p: (typeof profiles)[number]) =>
    `${p.first_name} ${p.last_name} · ${ROLE_LABEL[p.role as Role] ?? p.role} · ${p.email}`;

  const withoutLogin: ProfileOption[] = profiles
    .filter((p) => isDemoEmail(p.email) && !p.user_id && p.role !== "admin")
    .map((p) => ({ id: p.id, label: label(p) }));

  const withLogin = profiles.filter((p) => p.user_id);

  return (
    <>
      <h2 className="mt-10 font-display font-black text-2xl text-ink">Create a Demo Login</h2>
      <DemoAccountForm profiles={withoutLogin} />

      <h2 className="mt-12 font-display font-black text-2xl text-ink">Already Have a Login</h2>
      <ul className="mt-4 grid gap-1 text-ink">
        {withLogin.map((p) => (
          <li key={p.id}>{label(p)}</li>
        ))}
      </ul>
    </>
  );
}
