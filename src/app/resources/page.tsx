import type { Metadata } from "next";
import Link from "next/link";
import { Link2 } from "lucide-react";
import { Suspense } from "react";
import { requireAnyRole } from "@/lib/roles";
import { RESOURCE_CATEGORIES } from "@/lib/resources-data";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";

export const metadata: Metadata = { title: "Resources · Bright Path" };

/**
 * Resources: a calm main page, the same for every role: one card per
 * category, each with its icon (Dec 10) and opening its own page, so this page never gets busy.
 * No Help Now box at the top (Dec 10): the 24/7 lines are first on their category pages,
 * 988 in Health and Mental Health and The Trevor Project in LGBTQ+. Organizations are listed with a short description and their
 * website; only the 24/7 help lines show a phone number. Everything is in src/lib/resources-data.ts,
 * except the last card, Bright Path Links, whose links admins set.
 */
export default function ResourcesPage() {
  return (
    <main id="main" className="mx-auto max-w-5xl px-4 py-10">
      <PageHeading eyebrow="Help and opportunities" title="Resources" description="Support when you need it, and opportunities when you're ready." />
      <Suspense fallback={<LoadingStatus />}>
        <Resources />
      </Suspense>
    </main>
  );
}

async function Resources() {
  await requireAnyRole(["student", "parent", "instructor", "mentor", "admin"]);
  return (
    <>
      {/* No Help Now box at the top (Dec 10): 988 is first in Health and Mental Health, and
          The Trevor Project is in LGBTQ+ and Health */}
      <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {RESOURCE_CATEGORIES.map((c) => (
          <li key={c.slug}>
            <Link
              href={`/resources/${c.slug}`}
              className={`flex h-full flex-col gap-2 rounded-lg border border-grey/40 border-t-[6px] ${c.edge} bg-white p-5 text-ink hover:bg-cream`}
            >
              <span aria-hidden="true" className={`flex size-12 items-center justify-center rounded ${c.tint} ${c.iconColor}`}>
                <c.icon className="size-7" />
              </span>
              <span className="mt-1 font-display text-xl font-black">{c.title}</span>
              <span>{c.summary}</span>
              <span className="mt-auto pt-2 font-bold underline decoration-brand decoration-2 underline-offset-4">
                Open
              </span>
            </Link>
          </li>
        ))}
        {/* Links to the sign-up system, the Bright Path site and the mentor
            application, as a Resources card rather than on home pages */}
        <li>
          <Link
            href="/resources/bright-path-links"
            className="flex h-full flex-col gap-2 rounded-lg border border-grey/40 border-t-[6px] border-t-teal bg-white p-5 text-ink hover:bg-cream"
          >
            <span aria-hidden="true" className="flex size-12 items-center justify-center rounded bg-teal text-white">
              <Link2 className="size-7" />
            </span>
            <span className="mt-1 font-display text-xl font-black">Bright Path Links</span>
            <span>Log in to the sign-up system and the Bright Path site.</span>
            <span className="mt-auto pt-2 font-bold underline decoration-brand decoration-2 underline-offset-4">Open</span>
          </Link>
        </li>
      </ul>
    </>
  );
}
