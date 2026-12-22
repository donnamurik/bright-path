import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PROMISES_INTRO, rulesAccepted, safeNext, WELCOME_INTRO } from "@/lib/community-rules-text";
import { getLoginForRules } from "@/lib/roles";
import { throwIfTimedOut } from "@/lib/time-limits";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { PromiseList } from "@/app/promises/promise-list";
import { StepBar } from "./step-bar";

export const metadata: Metadata = { title: "Welcome · Bright Path" };

type SearchParams = Promise<{ next?: string }>;

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * The first-login welcome, step 1 of 2 (Nov 27): Our Promises, then "Next"
 * to the community rules (step 2, /rules), where they agree. Everyone who hasn't agreed to the
 * current rules is sent here first (src/lib/roles.ts). A full page, not a pop-up (
 * NN/g teen guidelines). The page they were opening (?next=) is passed along.
 */
export default function WelcomePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <Welcome searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Welcome({ searchParams }: { searchParams: SearchParams }) {
  // Without the rules check: this is where it sends people
  const me = await getLoginForRules();
  throwIfTimedOut();
  if (!me) redirect("/login");
  if (!me.realProfile) redirect("/account");
  const next = safeNext((await searchParams).next);

  // Someone who has already agreed isn't partway through the welcome: no "Step 1 of 2", and a
  // plain link to the rules instead of "Next" (from the code review)
  if (rulesAccepted(me.realProfile)) {
    return (
      <>
        <PageHeading eyebrow="Bright Path" title="Our Promises" description={PROMISES_INTRO} />
        <PromiseList variant="compact" />
        <p className="mt-8">
          <Link href="/rules" className={link + " inline-flex min-h-11 items-center"}>
            Read our community rules
          </Link>
        </p>
      </>
    );
  }

  return (
    <>
      <StepBar step={1} />
      <PageHeading eyebrow="Welcome to Bright Path" title="Our Promises" description={WELCOME_INTRO} />
      <PromiseList variant="compact" />
      <p className="mt-8">
        <Link
          href={next ? `/rules?next=${encodeURIComponent(next)}` : "/rules"}
          className="flex min-h-12 items-center justify-center rounded bg-brand px-6 py-3 text-xl font-bold text-white hover:bg-ink"
        >
          Next: Our Community Rules
        </Link>
      </p>
      <p className="mt-3 text-center text-sm text-ink">You can read Our Promises again any time from your account menu at the top right.</p>
    </>
  );
}
