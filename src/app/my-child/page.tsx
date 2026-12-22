import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { getCurrentProfile, requireRole } from "@/lib/roles";
import { getChildDetails, getChildTabs } from "@/lib/my-children";
import { noticesForParent } from "@/lib/parent-notices";
import { getSeasonProgress } from "@/lib/staff-home";
import { getProgramLinks } from "@/lib/program-links";
import { throwIfTimedOut } from "@/lib/time-limits";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { PersonPicture } from "@/app/person-picture";
import { link, NextSessionCard, SideCard } from "@/app/home-cards";

// Neutral, so the browser tab fits one child or several (from the code review)
export const metadata: Metadata = { title: "Your Family · Bright Path" };

type SearchParams = Promise<{ child?: string }>;

/**
 * My Child, or My Children (option B): a tab for each child, then their next
 * session, their badges with This Season, their group with its facilitators and mentors, and the
 * newest messages from the Bright Path team. Parents only. Never their projects, chats or My Path.
 * The tabs are plain links (?child=...), so they work without JavaScript.
 */
export default function MyChildPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-5xl px-4 py-10">
      <Suspense fallback={<LoadingStatus />}>
        <MyChild searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });

async function MyChild({ searchParams }: { searchParams: SearchParams }) {
  const { profile } = await requireRole("parent");
  const [me, family, notices, season, links, { child: chosen }] = await Promise.all([
    getCurrentProfile(),
    getChildTabs(profile.id),
    noticesForParent(profile.id, { markSeen: false }).catch(() => null),
    getSeasonProgress(),
    getProgramLinks(),
    searchParams,
  ]);
  throwIfTimedOut();

  const title = family && family.tabs.length > 1 ? "My Children" : "My Child";
  const heading = <PageHeading eyebrow="Your family" title={title} description="Sessions, badges and groups, and messages from the Bright Path team." dot="magenta" />;

  if (!family) {
    return (
      <>
        {heading}
        <p role="alert" className="mt-6 font-bold text-ink">
          Your family&rsquo;s information couldn&rsquo;t load right now. Please refresh the page in a minute.
        </p>
      </>
    );
  }
  if (family.tabs.length === 0) {
    return (
      <>
        {heading}
        <p className="mt-6 text-ink">
          Your account isn&rsquo;t linked to your child yet. Please email the Program Office at programs@example.org.
        </p>
      </>
    );
  }

  // Only a child linked to this parent can be opened; anything else shows the first child
  const current = family.profiles.get(chosen ?? "") ?? family.profiles.get(family.tabs[0].id)!;
  const details = await getChildDetails(current, !!me?.viewingAs);
  throwIfTimedOut();
  const name = details.child.name;

  return (
    <>
      {heading}

      {family.tabs.length > 1 && (
        <nav aria-label="Your children" className="mt-6 border-b-2 border-grey/40">
          <ul className="-mb-0.5 flex flex-wrap gap-1">
            {family.tabs.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/my-child?child=${t.id}`}
                  aria-current={t.id === current.id ? "page" : undefined}
                  className={
                    "inline-flex min-h-11 items-center gap-2 border-b-4 px-4 font-bold text-ink " +
                    (t.id === current.id ? "border-brand" : "border-transparent hover:border-grey")
                  }
                >
                  <PersonPicture person={family.profiles.get(t.id)!} size="sm" />
                  {t.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div className="mt-6 grid gap-6 md:grid-cols-[3fr_2fr]">
        <NextSessionCard
          next={details.next}
          heading={`${name}’s Next Session`}
          scheduleLink={false}
          extra={
            links.signup ? (
              <p>
                <a href={links.signup} target="_blank" rel="noopener noreferrer" className={link + " inline-flex min-h-11 items-center"}>
                  RSVP and rides on the sign-up system
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </p>
            ) : undefined
          }
        />
        <SideCard
          id="child-badges-heading"
          title={`${name}’s Badges`}
          edge="border-t-magenta"
          season={season}
          intro={details.badges.length > 0 ? <p className="mt-1 text-sm font-bold">{details.badges.length} earned so far</p> : undefined}
        >
          {details.badges.length === 0 ? (
            <p>Their badges show here once they earn them and choose to show them on their profile.</p>
          ) : (
            <ul aria-label={`${name}’s newest badges`} className="flex flex-wrap gap-3">
              {details.badges.slice(0, 4).map((b) =>
                b.image ? (
                  <li key={b.day}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={b.image} alt={b.skill} width={68} height={68} className="size-[68px] rounded-full" />
                  </li>
                ) : (
                  <li key={b.day} className="flex size-[68px] items-center justify-center rounded-full border-2 border-magenta p-2 text-center text-xs font-bold">
                    {b.skill}
                  </li>
                ),
              )}
            </ul>
          )}
        </SideCard>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section aria-labelledby="child-group-heading" className="rounded-lg border border-grey/40 border-t-[6px] border-t-teal bg-white p-5 text-ink">
          <h2 id="child-group-heading" className="font-display text-lg font-black">
            {name}&rsquo;s Group
          </h2>
          {details.groups === null ? (
            <p role="alert" className="mt-3 font-bold">
              Their group couldn&rsquo;t load right now. Please refresh the page in a minute.
            </p>
          ) : details.groups.length === 0 ? (
            <p className="mt-3">They aren&rsquo;t in a group yet. The Bright Path team will add them soon.</p>
          ) : (
            <ul className="mt-3 grid gap-4">
              {details.groups.map((g) => (
                <li key={g.id}>
                  <p className="font-display text-xl font-black">{g.name}</p>
                  {[
                    { label: g.facilitators.length === 1 ? "Facilitator" : "Facilitators", people: g.facilitators },
                    { label: g.mentors.length === 1 ? "Mentor" : "Mentors", people: g.mentors },
                  ].map(
                    (row) =>
                      row.people.length > 0 && (
                        <div key={row.label} className="mt-2">
                          <p className="text-sm font-bold">{row.label}</p>
                          <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-2">
                            {row.people.map((p) => (
                              <li key={p.id} className="flex items-center gap-2">
                                <PersonPicture person={p} size="sm" />
                                {p.name}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ),
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3">
            <Link href={`/people/${details.child.id}`} className={link + " inline-flex min-h-11 items-center"}>
              See {name}&rsquo;s profile
            </Link>
          </p>
        </section>

        <section aria-labelledby="staff-messages-heading" className="rounded-lg border border-grey/40 border-t-[6px] border-t-orchid bg-white p-5 text-ink">
          <h2 id="staff-messages-heading" className="font-display text-lg font-black">
            Messages From Staff
          </h2>
          {notices === null ? (
            <p role="alert" className="mt-3 font-bold">
              Messages couldn&rsquo;t load right now. Please refresh the page in a minute.
            </p>
          ) : notices.length === 0 ? (
            <p className="mt-3">No messages from the Bright Path team yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-grey/30">
              {notices.slice(0, 3).map((n) => (
                <li key={n.id} className="py-2">
                  <p className="flex flex-wrap items-center gap-2 font-bold">
                    {n.isNew && (
                      <span className="inline-flex items-center gap-1.5 rounded border border-grey/40 bg-cream px-2 py-0.5 text-sm">
                        <span aria-hidden="true" className="size-2 rounded-full bg-brand" />
                        New
                      </span>
                    )}
                    {n.title}
                  </p>
                  <p className="text-sm">
                    {n.senderName} · <time dateTime={n.created_at}>{shortDate(n.created_at)}</time>
                  </p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3">
            <Link href="/messages" className={link + " inline-flex min-h-11 items-center"}>
              Open Messages
            </Link>
          </p>
        </section>
      </div>
    </>
  );
}
