import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAnyRole, ROLE_LABEL } from "@/lib/roles";
import { SendForm } from "./send-form";
import { LoadingStatus } from "@/app/loading-status";

export const metadata: Metadata = { title: "Send an Announcement · Bright Path" };

/**
 * The instructor send page. Only logged-in instructors and admins can open it;
 * everyone else is sent to their own page (this replaces the old shared passcode).
 */
export default function InstructorPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-10">
      <Suspense fallback={<LoadingStatus />}>
        <InstructorOnly />
      </Suspense>
    </main>
  );
}

async function InstructorOnly() {
  const { profile } = await requireAnyRole(["admin"]);

  return (
    <>
      <p className="text-sm text-ink/70">
        Sending as <span className="font-bold">{profile.first_name} {profile.last_name}</span> ({ROLE_LABEL[profile.role]})
      </p>
      <SendForm />
      {/* Reached from Messages, the one place to send from (Nov 28) */}
      <p className="mt-2">
        <Link
          href="/messages"
          className="inline-flex min-h-11 items-center font-bold text-ink underline decoration-brand decoration-2 underline-offset-4"
        >
          Back to Messages
        </Link>
      </p>
    </>
  );
}
