import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ADULTS_NOTE, RULES_STEPS, rulesAccepted, safeNext } from "@/lib/community-rules-text";
import { formatDay } from "@/lib/local-time";
import { getLoginForRules, HOME } from "@/lib/roles";
import { throwIfTimedOut } from "@/lib/time-limits";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { StepBar } from "@/app/welcome/step-bar";
import { agreeToRules } from "./actions";

export const metadata: Metadata = { title: "Community Rules · Bright Path" };

type SearchParams = Promise<{ problem?: string; next?: string }>;

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/** Each step's number has a ring in a brand color (like My Path's steps); the number is always black on white */
const RINGS = ["border-brand", "border-teal", "border-saffron", "border-hotpink", "border-orchid", "border-ink"];

/** What's shown when "I agree" couldn't be recorded (from actions.ts) */
const PROBLEMS: Record<string, string> = {
  read: "Please tick “I’ve read the community rules” first, then choose “I agree”.",
  save: "Something went wrong, and your answer wasn’t saved. Please try again.",
};

/**
 * Community rules: everyone agrees before using the app. Until they have, this is
 * step 2 of the first-login welcome (step 1 is Our Promises, /welcome,
 * Nov 27), with a checkbox to tick before "I agree". Afterwards it's in the account menu, to
 * read again any time. The wording is in src/lib/community-rules-text.ts (a draft until it's
 * approved). A few short numbered steps on one page, not a pop-up (NN/g teen guidelines).
 */
export default function RulesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <Rules searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Rules({ searchParams }: { searchParams: SearchParams }) {
  // Without the rules check (this is where it sends people). It's always the person who logged
  // in who agrees: for an admin using "View as", the admin themselves (from the code review).
  const me = await getLoginForRules();
  throwIfTimedOut();
  if (!me) redirect("/login");
  if (!me.realProfile) redirect("/account");
  const { problem, next: nextParam } = await searchParams;
  const next = safeNext(nextParam);
  const agreed = rulesAccepted(me.realProfile);

  return (
    <>
      {!agreed && (
        <>
          <StepBar step={2} />
          <p className="-mt-3 mb-4">
            <Link
              href={next ? `/welcome?next=${encodeURIComponent(next)}` : "/welcome"}
              className={link + " inline-flex min-h-11 items-center text-sm"}
            >
              Back to Our Promises
            </Link>
          </p>
        </>
      )}
      <PageHeading
        eyebrow="Bright Path"
        title="Our Community Rules"
        description="Bright Path is a space to share ideas, cheer each other on and celebrate wins. These rules keep it kind and safe for everyone."
      />

      {!agreed && me.realProfile.rules_accepted_at && (
        <p className="mt-6 rounded-lg border border-grey/40 bg-cream p-4 text-ink">
          The rules have been updated. Please read them again, then choose &ldquo;I agree&rdquo; at the bottom to carry on.
        </p>
      )}

      <ol className="mt-8 grid gap-4">
        {RULES_STEPS.map((step, i) => (
          <li key={step.heading} className="rounded-lg border border-grey/40 bg-white p-5 text-ink">
            <h2 className="flex items-center gap-3 font-display text-2xl font-black">
              <span
                aria-hidden="true"
                className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full border-4 bg-white text-base ${RINGS[i % RINGS.length]}`}
              >
                {i + 1}
              </span>
              <span>
                <span className="sr-only">Rule {i + 1}: </span>
                {step.heading}
              </span>
            </h2>
            <ul className="mt-3 grid gap-2 pl-1">
              {step.points.map((point) => (
                <li key={point} className="flex gap-3">
                  <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-ink" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      <section aria-labelledby="adults-heading" className="mt-6 rounded-lg border border-grey/40 bg-cream p-5 text-ink">
        <h2 id="adults-heading" className="font-display text-xl font-black">
          {ADULTS_NOTE.heading}
        </h2>
        <ul className="mt-2 grid gap-1">
          {ADULTS_NOTE.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="agree-heading" className="mt-8">
        <h2 id="agree-heading" className="sr-only">
          Your Agreement
        </h2>
        {/* Only this page's own messages (an address like ?problem=__proto__ shows nothing) */}
        {problem && Object.hasOwn(PROBLEMS, problem) && (
          <p role="alert" className="mb-4 font-bold text-cranberry">
            {PROBLEMS[problem]}
          </p>
        )}
        {agreed && me.realProfile.rules_accepted_at ? (
          <p className="text-ink">
            You agreed to these rules on{" "}
            <time dateTime={me.realProfile.rules_accepted_at}>{formatDay(me.realProfile.rules_accepted_at)}</time>.{" "}
            <Link href={HOME[me.realProfile.role]} className={link + " inline-flex min-h-11 items-center"}>
              Go to your home page
            </Link>
          </p>
        ) : (
          <form action={agreeToRules} className="grid gap-4 border-t border-grey/30 pt-6">
            {next && <input type="hidden" name="next" value={next} />}
            {/* The browser won't send the form until it's ticked (no JavaScript needed); the
                server checks it again (actions.ts) */}
            <label className="flex min-h-11 cursor-pointer items-center gap-3 font-bold text-ink">
              <input type="checkbox" name="read" required className="size-5 accent-ink" />
              I&rsquo;ve read the community rules
            </label>
            <button
              type="submit"
              className="justify-self-start rounded bg-brand px-6 py-3 text-xl font-bold text-white hover:bg-ink"
            >
              I agree
            </button>
            <p className="text-sm text-ink">By choosing &ldquo;I agree,&rdquo; you agree to follow these rules in Bright Path.</p>
          </form>
        )}
      </section>
    </>
  );
}
