import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { supabase as adminDb } from "@/lib/clients";
import { cards, groupAdults } from "@/lib/groups";
import { groupColor } from "@/lib/field-colors";
import { TIER_LABEL } from "@/lib/people-labels";
import { requireRole, type Tier } from "@/lib/roles";
import { throwIfTimedOut } from "@/lib/time-limits";
import { HelpNote } from "@/app/help-note";
import { LoadingStatus } from "@/app/loading-status";
import { PageHeading } from "@/app/page-heading";
import { PersonPicture } from "@/app/person-picture";
import { AvatarStack } from "@/app/home-cards";
import { GroupIcon, LeadershipTag, fieldIcon } from "@/app/group-icon";
import { FieldTag } from "@/app/projects/project-bits";
import { AddToGroupForm, GroupDetailsForm, NewGroupForm, RemoveFromGroupButton } from "./forms";

export const metadata: Metadata = { title: "Career Groups · Admin · Bright Path" };

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * Career Groups (admins only): the afternoon groups by grade and career
 * field, with their facilitators and mentors. Make a group, set its grade and career field, and add
 * or take off its students, facilitators and cleared mentors. Its Saturdays are on the Schedule, its
 * summary and plan on its own Edit page. Peer groups and project teams have their own pages.
 */
export default function CareerGroupsPage() {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-12">
      <PageHeading
        eyebrow="Admin"
        title="Career Groups"
        description="The afternoon groups by grade and career field: each one's students, facilitators and mentors."
      />
      <Suspense fallback={<LoadingStatus />}>
        <Groups />
      </Suspense>
    </main>
  );
}

async function Groups() {
  const { profile } = await requireRole("admin");
  const [groupsRes, peopleRes] = await Promise.all([
    adminDb.from("classes").select("id, name, tier, cluster").eq("kind", "career").order("name"),
    adminDb.from("profiles").select("id, role, training_complete").in("role", ["student", "instructor", "mentor"]),
  ]);
  throwIfTimedOut();
  const failed = (
    <p role="alert" className="mt-8 font-bold text-ink">
      The career groups couldn&rsquo;t load right now. Please refresh the page in a minute.
    </p>
  );
  if (groupsRes.error || peopleRes.error) return failed;
  const groups = (groupsRes.data ?? []).map((g) => ({
    id: g.id as string,
    name: g.name as string,
    tier: (g.tier as Tier | null) ?? null,
    cluster: (g.cluster as string | null) ?? null,
  }));
  const ids = groups.map((g) => g.id);
  const [enrolled, adults] = await Promise.all([
    ids.length ? adminDb.from("enrollments").select("class_id, student_id").in("class_id", ids) : Promise.resolve({ data: [], error: null }),
    groupAdults(ids),
  ]);
  if (enrolled.error) return failed;
  const people = peopleRes.data ?? [];
  const studentIds = people.filter((p) => p.role === "student").map((p) => p.id as string);
  const facilitatorIds = people.filter((p) => p.role === "instructor").map((p) => p.id as string);
  // Mentors only once cleared (they see no students before that)
  const mentorIds = people.filter((p) => p.role === "mentor" && p.training_complete).map((p) => p.id as string);
  const names = await cards(profile, [...studentIds, ...facilitatorIds, ...mentorIds]);
  const nameOf = (id: string) => names.get(id)?.name ?? "Someone";
  const options = (list: string[], except: Set<string>) =>
    list
      .filter((id) => names.has(id) && !except.has(id))
      .map((id) => ({ id, name: nameOf(id) }))
      .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <HelpNote className="mt-6">
        A career group&rsquo;s Saturdays are added on the{" "}
        <Link href="/schedule" className={link}>
          Schedule
        </Link>
        , and its summary and plan on its own page (Edit). A student can be in more than one career group. Mentors can be added once both
        clearance steps are ticked on{" "}
        <Link href="/admin/people" className={link}>
          People
        </Link>
        .
      </HelpNote>

      <section aria-labelledby="new-group-heading" className="mt-8">
        <h2 id="new-group-heading" className="font-display text-2xl font-black text-ink">
          Make a Career Group
        </h2>
        <NewGroupForm />
      </section>

      <section aria-labelledby="groups-heading" className="mt-10">
        <h2 id="groups-heading" className="font-display text-2xl font-black text-ink">
          Career Groups ({groups.length})
        </h2>
        {groups.length === 0 ? (
          <p className="mt-3 text-ink">No career groups yet.</p>
        ) : (
          <ul className="mt-4 grid gap-5">
            {groups.map((g) => {
              const students = (enrolled.data ?? []).filter((e) => e.class_id === g.id).map((e) => e.student_id as string);
              const facilitators = adults.facilitators.get(g.id) ?? [];
              const mentors = adults.mentors.get(g.id) ?? [];
              const members = [
                ...facilitators.map((id) => ({ id, label: "Facilitator" })),
                ...mentors.map((id) => ({ id, label: "Mentor" })),
                ...students.map((id) => ({ id, label: "Student" })),
              ];
              const studentCards = students.map((id) => names.get(id)).filter((p) => p !== undefined);
              return (
                <li key={g.id} className={`rounded-lg border border-t-[6px] border-grey/40 bg-white p-5 text-ink ${groupColor("career", g.cluster).top}`}>
                  {/* The top reads like the group's card on My Groups (Dec 18, option C) */}
                  <div className="flex flex-wrap items-center gap-3">
                    <GroupIcon icon={fieldIcon(g.cluster)} color={groupColor("career", g.cluster).dot} />
                    {g.cluster ? (
                      <FieldTag field={g.cluster} />
                    ) : (
                      <LeadershipTag />
                    )}
                  </div>
                  <h3 className="mt-2 font-display text-xl font-black">
                    <Link href={`/my-programs/${g.id}`} className="py-2.5 underline decoration-brand decoration-2 underline-offset-4">
                      {g.name}
                    </Link>
                  </h3>
                  <p className="mt-1 text-sm font-bold">
                    {g.tier ? TIER_LABEL[g.tier] : "Grade not set"} ·{" "}
                    <Link href={`/messages/group/${g.id}`} className="text-ink underline decoration-brand decoration-2 underline-offset-4">
                      Group chat
                    </Link>
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <AvatarStack people={studentCards.slice(0, 6)} size="sm" />
                    <p className="text-sm font-bold">{students.length === 1 ? "1 student" : `${students.length} students`}</p>
                  </div>
                  {members.length > 0 && (
                    <ul aria-label={`People in ${g.name}`} className="mt-4 grid gap-2 border-t border-grey/30 pt-4 text-sm">
                      {members.map((m) => (
                        <li key={`${m.label}-${m.id}`} className="flex flex-wrap items-center justify-between gap-3">
                          <span className="flex items-center gap-3">
                            {names.get(m.id) && <PersonPicture person={names.get(m.id)!} size="sm" />}
                            <span>
                              <span className="font-bold">{nameOf(m.id)}</span> · {m.label}
                            </span>
                          </span>
                          <RemoveFromGroupButton group={g.id} person={m.id} name={nameOf(m.id)} />
                        </li>
                      ))}
                    </ul>
                  )}
                  {/* Changing the group, below a line */}
                  <div className="mt-5 grid gap-4 border-t border-grey/30 pt-4">
                    <div className="grid gap-4 md:grid-cols-3">
                      <AddToGroupForm group={g.id} groupName={g.name} label="Add a student" people={options(studentIds, new Set(students))} />
                      <AddToGroupForm group={g.id} groupName={g.name} label="Add a facilitator" people={options(facilitatorIds, new Set(facilitators))} />
                      <AddToGroupForm group={g.id} groupName={g.name} label="Add a mentor" people={options(mentorIds, new Set(mentors))} />
                    </div>
                    <details className="group">
                      <summary className="cursor-pointer py-2.5 font-bold text-ink underline decoration-brand decoration-2 underline-offset-4">
                        Change the name, grade or career field<span className="sr-only">: {g.name}</span>
                      </summary>
                      <div className="mt-3">
                        <GroupDetailsForm group={g.id} name={g.name} tier={g.tier ?? ""} cluster={g.cluster ?? ""} />
                      </div>
                    </details>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
