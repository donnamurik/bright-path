import type { Metadata } from "next";
import { linkButton } from "@/app/ui-styles";
import { Suspense } from "react";
import { getMyBlocks } from "@/lib/blocks";
import { getAuthors } from "@/lib/community";
import { displayName } from "@/lib/profile-fields";
import { requireAnyRole } from "@/lib/roles";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { PersonPicture } from "@/app/person-picture";
import { BlockNotice } from "@/app/block-notice";
import { unblock } from "./actions";
import { throwIfTimedOut } from "@/lib/time-limits";

export const metadata: Metadata = { title: "Blocked · Bright Path" };

type SearchParams = Promise<{ done?: string }>;

const smallButton = linkButton;

/**
 * Blocked, from a student's account menu: the students they blocked when they
 * reported them, with Unblock. Names follow the profile_cards rule (first name and last
 * initial), read like the Community feed (getAuthors). Students only: nobody else can block.
 */
export default function BlockedPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-12">
      <PageHeading
        eyebrow="Your account"
        title="Blocked"
        description="Students you blocked when you reported them. You don't see each other's posts and comments. They aren't told."
      />
      <Suspense fallback={<LoadingStatus />}>
        <List searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function List({ searchParams }: { searchParams: SearchParams }) {
  const { profile } = await requireAnyRole(["student"]);
  const { done } = await searchParams;
  const ids = await getMyBlocks(profile.id);
  if (ids === null) {
    return (
      <p role="alert" className="mt-8 font-bold text-ink">
        Your list couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }
  const people = await getAuthors(profile, ids);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content
  const rows = ids.flatMap((id) => {
    const person = people.get(id);
    return person ? [person] : [];
  });

  return (
    <>
      <BlockNotice done={done} />
      {rows.length === 0 ? (
        <p className="mt-8 text-ink">You haven&rsquo;t blocked anyone.</p>
      ) : (
        <ul className="mt-8 grid gap-4">
          {rows.map((person) => {
            const name = displayName(person);
            return (
              <li key={person.id} className="flex flex-wrap items-center gap-4 rounded-lg border border-grey/40 bg-white p-4">
                <PersonPicture person={person} />
                <p className="min-w-0 flex-1 font-bold text-ink">{name}</p>
                <form action={unblock}>
                  <input type="hidden" name="person" value={person.id} />
                  <button type="submit" className={smallButton}>
                    Unblock<span className="sr-only"> {name}</span>
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-8 text-sm text-ink">
        If something else worries you, use Report so a staff member knows, or talk to your facilitator.
      </p>
    </>
  );
}
