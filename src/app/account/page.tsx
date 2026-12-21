import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { throwIfTimedOut } from "@/lib/time-limits";

export const metadata: Metadata = { title: "My Account · Bright Path" };

/**
 * A simple "you're logged in" page .
 * Logged-out visitors are sent to /login.
 * A later version replaces this with proper pages for each role.
 */
export default function AccountPage() {
  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-12">
      <PageHeading eyebrow="Your account" title="You&rsquo;re Logged In" />
      <Suspense fallback={<LoadingStatus label="Loading…" className="mt-6" />}>
        <AccountDetails />
      </Suspense>
    </main>
  );
}

/** Reads the login cookie, so it sits inside <Suspense> above. */
async function AccountDetails() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  throwIfTimedOut(); // a slow login check isn't "logged out"

  if (!user) redirect("/login");

  return (
    <dl className="mt-6 grid gap-3 text-ink">
      <div>
        <dt className="font-bold">Email</dt>
        <dd>{user.email}</dd>
      </div>
      <div>
        <dt className="font-bold">Account ID</dt>
        {/* Needed later to link this login to a row in the profiles table */}
        <dd className="break-all font-mono text-sm">{user.id}</dd>
      </div>
    </dl>
  );
}

