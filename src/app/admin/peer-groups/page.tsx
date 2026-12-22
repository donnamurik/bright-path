import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { supabase as adminDb } from "@/lib/clients";
import { cards } from "@/lib/groups";
import { getAllPeerGroups, getCheckins, nextSaturday } from "@/lib/peer-groups";
import { huddleDate } from "@/lib/huddles";
import { localDay } from "@/lib/local-time";
import { requireRole } from "@/lib/roles";
import { throwIfTimedOut } from "@/lib/time-limits";
import { HelpNote } from "@/app/help-note";
import { LoadingStatus } from "@/app/loading-status";
import { PageHeading } from "@/app/page-heading";
import { PersonPicture } from "@/app/person-picture";
import { AddStudentForm, LeaderForm, NewPeerGroupForm, RemoveStudentButton, RenameForm } from "./forms";

export const metadata: Metadata = { title: "Peer Groups · Admin · Bright Path" };

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * Peer Groups (admins only, Dec 16): the morning peer groups, about 10 to
 * 12 students each, the same all season, each led by a peer leader. Make a group, pick its peer
 * leader (students with the Peer Leader tag on People), and add or take out students. Each group gets a
 * group chat that staff can read; its peer leader gets their own page with their students.
 */
export default function PeerGroupsPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-12">
      <PageHeading
        eyebrow="Admin"
        title="Peer Groups"
        description="The morning peer groups: about 10 to 12 students each, the same all season, each led by a peer leader."
      />
      <Suspense fallback={<LoadingStatus />}>
        <PeerGroups />
      </Suspense>
    </main>
  );
}

async function PeerGroups() {
  const { profile } = await requireRole("admin");
  const [groups, studentsRes, saturday] = await Promise.all([
    getAllPeerGroups(profile).catch(() => null),
    adminDb.from("profiles").select("id, is_peer_leader").eq("role", "student"),
    nextSaturday(localDay(new Date())).catch(() => null),
  ]);
  throwIfTimedOut();
  if (groups === null || studentsRes.error) {
    return (
      <p role="alert" className="mt-8 font-bold text-ink">
        The peer groups couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }
  // Each group's check-ins for the next Saturday (the peer leaders' headcount); null if they couldn't load
  const checkins = new Map<string, number | null>(
    await Promise.all(
      groups.map(async (g): Promise<[string, number | null]> => {
        if (!saturday) return [g.id, null];
        const set = await getCheckins(g.id, saturday.day).catch(() => null);
        return [g.id, set === null ? null : g.students.filter((p) => p.id !== g.leaderId && set.has(p.id)).length];
      }),
    ),
  );
  const studentIds = (studentsRes.data ?? []).map((g) => g.id as string);
  const names = await cards(profile, studentIds);
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  const inAGroup = new Set(groups.flatMap((g) => g.students.map((p) => p.id)));
  const free = studentIds.filter((id) => !inAGroup.has(id) && names.has(id)).map((id) => ({ id, name: names.get(id)!.name })).sort(byName);
  // Peer leaders: students with the tag who aren't in another group (the form also allows the current leader)
  const tagged = new Set((studentsRes.data ?? []).filter((g) => g.is_peer_leader).map((g) => g.id as string));

  return (
    <>
      <HelpNote className="mt-6">
        Each group gets its own group chat (staff can always read it, like every group chat) and shows on its students&rsquo; My
        Groups page like their other groups; its peer leader also ticks their check-ins there. Tick &ldquo;Peer Leader&rdquo; for a student on the{" "}
        <Link href="/admin/people" className={link}>
          People
        </Link>{" "}
        page first. Peer groups don&rsquo;t show on the Schedule, Projects or Community.
      </HelpNote>

      <section aria-labelledby="new-heading" className="mt-8">
        <h2 id="new-heading" className="font-display text-2xl font-black text-ink">
          Make a Peer Group
        </h2>
        <NewPeerGroupForm />
      </section>

      <section aria-labelledby="groups-heading" className="mt-10">
        <h2 id="groups-heading" className="font-display text-2xl font-black text-ink">
          Peer Groups ({groups.length})
        </h2>
        {groups.length === 0 ? (
          <p className="mt-3 text-ink">No peer groups yet.</p>
        ) : (
          <ul className="mt-4 grid gap-5">
            {groups.map((g) => {
              const leaders = [...tagged]
                .filter((id) => names.has(id) && (g.students.some((p) => p.id === id) || !inAGroup.has(id)))
                .map((id) => ({ id, name: names.get(id)!.name }))
                .sort(byName);
              // The current leader always shows, so saving never clears them by surprise (code review)
              if (g.leader && !leaders.some((l) => l.id === g.leaderId)) leaders.unshift({ id: g.leader.id, name: g.leader.name });
              return (
                <li key={g.id} className="rounded-lg border border-grey/40 border-t-[6px] border-t-teal bg-white p-5 text-ink">
                  <h3 className="font-display text-xl font-black">
                    <Link href={`/my-programs/${g.id}`} className="py-2.5 underline decoration-brand decoration-2 underline-offset-4">
                      {g.name}
                    </Link>
                  </h3>
                  <p className="mt-1">
                    {g.students.length} {g.students.length === 1 ? "student" : "students"} · Peer leader: {g.leader ? g.leader.name : "not picked yet"} ·{" "}
                    <Link href={`/messages/group/${g.id}`} className={link}>
                      Group chat
                    </Link>
                  </p>
                  {saturday && (
                    <p className="mt-1">
                      Check-ins for <time dateTime={saturday.day}>{huddleDate(saturday.day)}</time>:{" "}
                      {checkins.get(g.id) === null
                        ? "couldn\u2019t load"
                        : `${checkins.get(g.id)} of ${g.students.filter((p) => p.id !== g.leaderId).length}`}
                    </p>
                  )}
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <RenameForm group={g.id} name={g.name} />
                    <LeaderForm group={g.id} groupName={g.name} current={g.leaderId} leaders={leaders} />
                    <AddStudentForm group={g.id} groupName={g.name} students={free} />
                  </div>
                  {g.students.length > 0 && (
                    <ul aria-label={`Students in ${g.name}`} className="mt-4 grid gap-2">
                      {g.students.map((p) => (
                        <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded border border-grey/30 p-2">
                          <span className="flex items-center gap-3">
                            <PersonPicture person={p} size="sm" />
                            <span className="font-bold">
                              {p.name}
                              {p.id === g.leaderId && <span className="ml-2 rounded border border-teal px-2 py-0.5 text-sm">Peer leader</span>}
                            </span>
                          </span>
                          <RemoveStudentButton group={g.id} student={p.id} name={p.name} />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
