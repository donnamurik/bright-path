import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireAnyRole } from "@/lib/roles";
import { RESOURCE_CATEGORIES } from "@/lib/resources-data";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { ResourceCard } from "../resource-bits";

type Params = Promise<{ category: string }>;

/** Each category page has its own title, for the browser tab and screen readers (WCAG 2.4.2) */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { category } = await params;
  const c = RESOURCE_CATEGORIES.find((x) => x.slug === category);
  return { title: c ? `${c.title} · Resources · Bright Path` : "Resources · Bright Path" };
}

/** One Resources category: its organizations or links, each with a short description */
export default function ResourceCategoryPage({ params }: { params: Params }) {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10">
      <Suspense fallback={<LoadingStatus />}>
        <Category params={params} />
      </Suspense>
    </main>
  );
}

async function Category({ params }: { params: Params }) {
  await requireAnyRole(["student", "parent", "instructor", "mentor", "admin"]);
  const { category } = await params;
  const c = RESOURCE_CATEGORIES.find((x) => x.slug === category);
  if (!c) notFound();
  // Dec 10, option B: on pages with help lines, the first one is featured and the places are grouped
  // into "Talk to Someone Now" (24/7 lines) and "Ongoing Support"; other pages just list their cards
  const lines = c.items.filter((r) => r.contacts?.length);
  const ongoing = c.items.filter((r) => !r.contacts?.length);
  const grouped = lines.length > 0 && ongoing.length > 0;
  const count = c.items.length === 1 ? "1 place" : `${c.items.length} places`;
  return (
    <>
      <p>
        <Link href="/resources" className="inline-flex min-h-11 items-center font-bold text-ink underline decoration-brand decoration-2 underline-offset-4">
          All resources
        </Link>
      </p>
      <div className={`mt-2 flex flex-wrap items-start gap-5 rounded-lg border border-grey/40 border-t-[6px] ${c.edge} bg-white p-5`}>
        <span aria-hidden="true" className={`flex size-16 shrink-0 items-center justify-center rounded ${c.tint} ${c.iconColor}`}>
          <c.icon className="size-9" />
        </span>
        <div className="min-w-0 flex-1">
          <PageHeading eyebrow="Resources" title={c.title} description={c.intro} />
          <p className="mt-2 text-sm font-bold text-ink">{count}</p>
        </div>
      </div>

      {grouped ? (
        <>
          <section aria-labelledby="talk-now-heading" className="mt-8">
            <h2 id="talk-now-heading" className="font-display text-2xl font-black text-ink">
              Talk to Someone Now
            </h2>
            <ul className="mt-4 grid gap-4">
              {lines.map((r, n) => (
                <li key={r.id}>
                  <ResourceCard resource={r} edge={c.edge} level={3} featured={n === 0} />
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="ongoing-heading" className="mt-10">
            <h2 id="ongoing-heading" className="font-display text-2xl font-black text-ink">
              Ongoing Support
            </h2>
            <ul className="mt-4 grid gap-4 md:grid-cols-2">
              {ongoing.map((r) => (
                <li key={r.id}>
                  <ResourceCard resource={r} edge={c.edge} level={3} />
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : (
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {c.items.map((r) => (
            <li key={r.id}>
              <ResourceCard resource={r} edge={c.edge} />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-10 text-sm text-ink">
        Questions about a resource? Email the Program Office at programs@example.org.
      </p>
    </>
  );
}
