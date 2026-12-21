import Link from "next/link";
import { Suspense } from "react";
import { requireAnyRole, type Role } from "@/lib/roles";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";

type Props = {
  title: string;
  roles: Role[]; // who may open this page
  card: string; // e.g. ""
  about: string; // one sentence on what will be here
  // Optional: a link shown only to some roles (e.g. the current send page, until Messages is built)
  extra?: { roles: Role[]; href: string; label: string };
  /** Optional: something useful to show already, under the "on its way" note */
  children?: React.ReactNode;
};

/**
 * A placeholder page for a menu item whose card isn't built yet.
 * It still checks the role, so each page is already protected.
 */
export function ComingSoonPage(props: Props) {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <ComingSoon {...props} />
      </Suspense>
    </main>
  );
}

async function ComingSoon({ title, roles, card, about, extra, children }: Props) {
  const { profile } = await requireAnyRole(roles);

  return (
    <>
      <PageHeading eyebrow="Coming soon" title={title} description={about} />
      {/* The card number stays out of sight (plain language) but is kept for us */}
      <p data-card={card} className="mt-6 inline-block rounded bg-cream px-3 py-2 font-bold text-ink">
        This page is on its way.
      </p>
      {extra && extra.roles.includes(profile.role) && (
        <p className="mt-6">
          <Link
            href={extra.href}
            className="inline-flex min-h-11 items-center rounded bg-brand px-5 py-2 text-xl font-bold text-white hover:bg-ink"
          >
            {extra.label}
          </Link>
        </p>
      )}
      {children}
    </>
  );
}

