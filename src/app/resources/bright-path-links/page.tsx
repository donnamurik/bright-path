import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAnyRole } from "@/lib/roles";
import { getProgramLinks } from "@/lib/program-links";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { ProgramLinksList } from "@/app/program-links";

export const metadata: Metadata = { title: "Bright Path Links · Resources · Bright Path" };

/**
 * Bright Path Links (: a Resources card, not on home pages, so home stays
 * calm). Each site shows the right view for whoever logs in, so these are each site's login, plus
 * the mentor application. Each role sees its own links (set by admins on the admin home).
 */
export default function BrightPathLinksPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-10">
      <Suspense fallback={<LoadingStatus />}>
        <BrightPathLinks />
      </Suspense>
    </main>
  );
}

async function BrightPathLinks() {
  const { profile } = await requireAnyRole(["student", "parent", "instructor", "mentor", "admin"]);
  const links = await getProgramLinks();
  return (
    <>
      <p>
        <Link href="/resources" className="inline-flex min-h-11 items-center font-bold text-ink underline decoration-brand decoration-2 underline-offset-4">
          All resources
        </Link>
      </p>
      <div className="mt-2">
        <PageHeading
          eyebrow="Resources"
          title="Bright Path Links"
          description="Our other Bright Path sites. Each one shows your own page once you log in, and opens in a new tab."
        />
      </div>
      <ProgramLinksList viewerRole={profile.role} links={links} />
    </>
  );
}
