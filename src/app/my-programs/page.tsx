import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarDays, Flag, Lightbulb, Users } from "lucide-react";
import { GroupIcon, LeadershipTag, fieldIcon } from "@/app/group-icon";
import { getMyGroups, type MyGroup, type Person } from "@/lib/groups";
import { groupLabel, TIER_LABEL } from "@/lib/people-labels";
import { fieldColor, groupColor } from "@/lib/field-colors";
import { formatDay } from "@/lib/local-time";
import { requireAnyRole, mentorCleared } from "@/lib/roles";
import { TrainingNotice } from "@/app/training-notice";
import { throwIfTimedOut } from "@/lib/time-limits";
import { getMyPeerGroup, nextSaturday, type PeerGroup } from "@/lib/peer-groups";
import { getGroupProjectSummary, type ProjectSummary } from "@/lib/projects";
import { getChallengeMilestones } from "@/lib/program-days";
import { deliverableLabel } from "@/lib/project-limits";
import { AvatarStack } from "@/app/home-cards";
import { huddleDate } from "@/lib/huddles";
import { hiddenAuthors } from "@/lib/chat";
import { localDay } from "@/lib/local-time";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { PersonPicture } from "@/app/person-picture";
import { FieldTag } from "@/app/projects/project-bits";

export const metadata: Metadata = { title: "My Groups · Bright Path" };

/**
 * My Groups: the Bright Path groups this person is part of. Groups are the career
 * field project groups (decided Nov 22). Students see their groups, facilitators and mentors
 * the groups they lead, admins every group. Each opens the group's page. (Whether the app says
 * "groups" is still an open question; the address stays /my-programs.)
 * Color pass 3: each card has a top edge and a tag in its career field's color (the same color
 * as the group's Community posts and project), its next session, and its adults with their
 * pictures. Color is never the only signal: the field's name always shows.
 */
export default function MyGroupsPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <PageHeading
        eyebrow="Bright Path"
        title="My Groups"
        description="Bright Path project groups: what each group is working on, its Saturdays, and who's in it."
      />
      <Suspense fallback={<LoadingStatus />}>
        <Groups />
      </Suspense>
    </main>
  );
}

async function Groups() {
  const { profile } = await requireAnyRole(["student", "instructor", "mentor", "admin"]);
  if (!mentorCleared(profile)) return <TrainingNotice />; // training first
  const [groups, peer] = await Promise.all([
    getMyGroups(profile),
    // Their morning peer group (Dec 16): a card like their other groups; undefined if it couldn't load
    getMyPeerGroup(profile).catch(() => undefined),
  ]);
  // Each project team's brief and progress, and the next Capstone Challenge milestone, for its
  // card (Dec 17 and 18)
  const teamIds = (groups ?? []).filter((g) => g.kind === "team").map((g) => g.id);
  const today = localDay(new Date());
  const [briefList, milestones] = await Promise.all([
    Promise.all(teamIds.map((id) => getGroupProjectSummary(id).catch(() => null))),
    teamIds.length > 0 ? getChallengeMilestones(today).catch(() => []) : Promise.resolve([]),
  ]);
  const briefs = new Map(teamIds.map((id, i) => [id, briefList[i]]));
  const nextMilestone = milestones.find((m) => m.day >= today) ?? null;
  // Their peer group's students on its card: a student in a block with their isn't shown (the same rule as its
  // page and chat); if that can't be checked, only the count shows
  if (peer && profile.role === "student") {
    const hidden = await hiddenAuthors(profile).catch(() => null);
    peer.students = hidden === null ? [] : peer.students.filter((g) => !hidden.has(g.id));
    if (peer.leader && (hidden === null || hidden.has(peer.leader.id))) peer.leader = null;
  }
  // Its next Saturday, only when there's a peer group card to show (code review)
  const saturday = peer ? await nextSaturday(localDay(new Date())).catch(() => null) : null;
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not "no groups"

  if (groups === null) {
    return (
      <p role="alert" className="mt-8 font-bold text-ink">
        Your groups couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }
  if (groups.length === 0 && peer === null) {
    return <p className="mt-8 text-ink">You&rsquo;re not in a group yet. A facilitator will add you.</p>;
  }

  return (
    <ul className="mt-8 grid gap-4">
      {peer === undefined && (
        <li role="alert" className="font-bold text-ink">
          Your peer group couldn&rsquo;t load right now. Please refresh the page in a minute.
        </li>
      )}
      {peer && <PeerGroupCard group={peer} saturday={saturday?.day ?? null} />}
      {groups.map((g) => {
        if (g.kind === "team") return <TeamCard key={g.id} group={g} brief={briefs.get(g.id) ?? null} next={nextMilestone} />;
        // With the field tag showing, the line under the name says only the grade (no field twice)
        const label = g.field ? (g.tier ? TIER_LABEL[g.tier] : null) : groupLabel(g);
        return (
          <li key={g.id} className={`rounded-lg border border-t-[6px] border-grey/40 bg-white p-5 ${groupColor(g.kind, g.field).top}`}>
            <div className="flex flex-wrap items-center gap-3">
              <GroupIcon icon={fieldIcon(g.field)} color={groupColor(g.kind, g.field).dot} />
              {g.field ? <FieldTag field={g.field} /> : g.kind === "career" && <LeadershipTag />}
            </div>
            <h2 className="mt-2 font-display text-xl font-black text-ink">
              <Link href={`/my-programs/${g.id}`} className="py-2.5 underline decoration-brand decoration-2 underline-offset-4">
                {g.name}
              </Link>
            </h2>
            {label && <p className="mt-1 text-sm font-bold text-ink">{label}</p>}
            {g.summary && <p className="mt-2 text-ink">{g.summary}</p>}
            {g.nextStartsAt && (
              <p className="mt-3 flex items-center gap-2 text-sm font-bold text-ink">
                <CalendarDays aria-hidden="true" className="size-4" />
                Next: <time dateTime={g.nextStartsAt}>{formatDay(g.nextStartsAt)}</time>
              </p>
            )}
            <People facilitators={g.facilitators} mentors={g.mentors} />
          </li>
        );
      })}
    </ul>
  );
}

/** The group's adults, each with their picture (the picture is decorative: the name shows) */
function People({ facilitators, mentors }: { facilitators: Person[]; mentors: Person[] }) {
  const people = [
    ...facilitators.map((p) => ({ person: p, label: "Facilitator" })),
    ...mentors.map((p) => ({ person: p, label: "Mentor" })),
  ];
  if (people.length === 0) return null;
  return (
    <ul aria-label="Facilitators and mentors" className="mt-4 grid gap-2 border-t border-grey/30 pt-4 text-sm text-ink">
      {people.map(({ person, label }) => (
        <li key={`${label}-${person.id}`} className="flex items-center gap-3">
          <PersonPicture person={person} size="sm" />
          <span>
            <span className="font-bold">{person.name}</span> · {label}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Their morning peer group (Dec 16): a card like their career groups, with a teal "Peer Group"
 * tag where a career group has its field, and its peer leader where a group has its adults
 */
function PeerGroupCard({ group, saturday }: { group: PeerGroup; saturday: string | null }) {
  return (
    <li className="rounded-lg border border-t-[6px] border-grey/40 border-t-teal bg-white p-5">
      <div className="flex flex-wrap items-center gap-3">
        <GroupIcon icon={Users} color="bg-teal" />
        <span className="inline-flex items-center gap-2 rounded border-2 border-teal px-2 py-0.5 text-xs font-bold uppercase tracking-[0.14em] text-ink">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-teal" />
          Peer Group
        </span>
      </div>
      <h2 className="mt-2 font-display text-xl font-black text-ink">
        <Link href={`/my-programs/${group.id}`} className="py-2.5 underline decoration-brand decoration-2 underline-offset-4">
          {group.name}
        </Link>
      </h2>
      <p className="mt-1 text-sm font-bold text-ink">Morning group · mixed grades</p>
      {group.students.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <AvatarStack people={group.students.slice(0, 6)} size="sm" />
          <p className="text-sm font-bold text-ink">{group.students.length === 1 ? "1 student" : `${group.students.length} students`}</p>
        </div>
      )}
      {saturday && (
        <p className="mt-3 flex items-center gap-2 text-sm font-bold text-ink">
          <CalendarDays aria-hidden="true" className="size-4" />
          Next: <time dateTime={saturday}>{formatDay(`${saturday}T15:00:00Z`)}</time>
        </p>
      )}
      {group.leader && (
        <ul aria-label="Peer leader" className="mt-4 grid gap-2 border-t border-grey/30 pt-4 text-sm text-ink">
          <li className="flex items-center gap-3">
            <PersonPicture person={group.leader} size="sm" />
            <span>
              <span className="font-bold">{group.leader.name}</span> · Peer Leader
            </span>
          </li>
        </ul>
      )}
    </li>
  );
}

/**
 * A project team (Dec 17): a card like their career groups, with a "Project Team" tag, its brief and
 * its industry mentor
 */
function TeamCard({
  group,
  brief,
  next,
}: {
  group: MyGroup;
  brief: ProjectSummary | null;
  next: { day: string; challenge: string } | null;
}) {
  const field = brief?.field ?? null;
  const about = [brief?.deliverable ? deliverableLabel(brief.deliverable) : null, brief?.client ? `Client: ${brief.client}` : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className={`rounded-lg border border-t-[6px] border-grey/40 bg-white p-5 ${fieldColor(field).top}`}>
      <div className="flex flex-wrap items-center gap-3">
        <GroupIcon icon={Lightbulb} color={fieldColor(field).dot} />
        <span className="inline-flex items-center gap-2 rounded border-2 border-ink px-2 py-0.5 text-xs font-bold uppercase tracking-[0.14em] text-ink">
          <span aria-hidden="true" className={`size-2.5 rounded-full ${fieldColor(field).dot}`} />
          Project Team
        </span>
      </div>
      <h2 className="mt-2 font-display text-xl font-black text-ink">
        <Link href={`/my-programs/${group.id}`} className="py-2.5 underline decoration-brand decoration-2 underline-offset-4">
          {group.name}
        </Link>
      </h2>
      {about && <p className="mt-1 text-sm font-bold text-ink">{about}</p>}
      {brief && (
        <p className="mt-2 text-ink">
          <span className="font-bold">Brief:</span> {brief.title}
        </p>
      )}
      {brief && brief.total > 0 && (
        <div className="mt-3">
          <div aria-hidden="true" className="h-2 max-w-xs rounded-full bg-grey/25">
            <div className={`h-2 rounded-full ${fieldColor(field).bar}`} style={{ width: `${Math.round((brief.done / brief.total) * 100)}%` }} />
          </div>
          <p className="mt-1 text-sm font-bold text-ink">
            {brief.done} of {brief.total} steps done
          </p>
        </div>
      )}
      {next && (
        <p className="mt-3 flex items-center gap-2 text-sm font-bold text-ink">
          <Flag aria-hidden="true" className="size-4" />
          Next: <time dateTime={next.day}>{huddleDate(next.day)}</time> · {next.challenge.replace(/\.$/, "")}
        </p>
      )}
      {group.mentors.length > 0 && (
        <ul aria-label="Industry mentor" className="mt-4 grid gap-2 border-t border-grey/30 pt-4 text-sm text-ink">
          {group.mentors.map((p) => (
            <li key={p.id} className="flex items-center gap-3">
              <PersonPicture person={p} size="sm" />
              <span>
                <span className="font-bold">{p.name}</span> · Industry Mentor
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
