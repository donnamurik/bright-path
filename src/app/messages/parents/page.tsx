import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getCurrentProfile, requireAnyRole } from "@/lib/roles";
import { audienceOptions } from "@/lib/parent-notices";
import { throwIfTimedOut } from "@/lib/time-limits";
import { LoadingStatus } from "@/app/loading-status";
import { PageHeading } from "@/app/page-heading";
import { NoticeForm } from "./notice-form";

export const metadata: Metadata = { title: "Message Parents · Messages · Bright Path" };

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * Message Parents, for facilitators and admins: a one-way message to
 * a group's parents, all parents (admins) or one family. What was sent, with "Seen by", is on its
 * own page (./sent), not under the form (Nov 28).
 * Never mentors (mentor contact rule). Reached from the Messages page.
 */
export default function MessageParentsPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <PageHeading eyebrow="Messages" title="Message Parents" description="Send parents a one-way message. They can read it, but can’t reply in the app." />
      <p className="mt-4">
        <Link href="/messages" className={link + " inline-flex min-h-11 items-center"}>
          Back to Messages
        </Link>
      </p>
      <Suspense fallback={<LoadingStatus />}>
        <MessageParents />
      </Suspense>
    </main>
  );
}

async function MessageParents() {
  const { profile } = await requireAnyRole(["instructor", "admin"]);
  const readOnly = ((await getCurrentProfile())?.viewingAs ?? null) !== null;
  const options = await audienceOptions(profile);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty lists

  return (
    <>
      {options.groups.length === 0 && !options.canSendAll ? (
        <p className="mt-6 text-ink">You&rsquo;re not facilitating a group yet, so there are no parents to message.</p>
      ) : (
        <NoticeForm options={options} readOnly={readOnly} />
      )}

      {/* The history is on its own page, so this one stays about sending (Nov 28) */}
      <p className="mt-8">
        <Link href="/messages/parents/sent" className={link + " inline-flex min-h-11 items-center"}>
          See sent messages and who has read them
        </Link>
      </p>
    </>
  );
}
