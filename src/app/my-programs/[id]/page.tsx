import type { Metadata } from "next";
import { PlanChecklist } from "@/app/plan-checklist";
import { getChecklist } from "@/lib/tracking";
import { Clock, MapPin, MessageCircle } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getGroupPage, SESSION_KINDS, type GroupSession, type Person } from "@/lib/groups";
import { getGroupProjectSummary } from "@/lib/projects";
import { getGroupChatLinks, seesChatLinks } from "@/lib/group-links";
import { TIER_LABEL } from "@/lib/people-labels";
import { fieldColor, groupColor } from "@/lib/field-colors";
import { projectFieldLabel } from "@/lib/project-limits";
import { formatDay, formatTime } from "@/lib/local-time";
import { getCurrentProfile, requireAnyRole } from "@/lib/roles";
import { throwIfTimedOut } from "@/lib/time-limits";
import { LoadingStatus } from "@/app/loading-status";
import { PersonCard } from "@/app/person-card";
import { PlanText } from "@/app/plan-text";
import { PageHeading } from "@/app/page-heading";
import { PageTabs, pickTab } from "@/app/page-tabs";
import { AvatarStack } from "@/app/home-cards";
import { getCheckins, getPeerGroupPage, leadsGroup, nextSaturday } from "@/lib/peer-groups";
import { localDay } from "@/lib/local-time";
import { PeerGroupView } from "./peer-group-view";
import { TeamView } from "./team-view";
import { getChallengeMilestones } from "@/lib/program-days";
import { teamRoles } from "@/lib/tracking";
import { hiddenAuthors } from "@/lib/chat";

export const metadata: Metadata = { title: "Group · Bright Path" };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ tab?: string }>;

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * Slack and WhatsApp buttons: brand color with large white bold text and a chat icon, chosen
 * over outlined and black on Dec 1, after comparing mockups. The page has no other brand-color button.
 */
const chatButton = "inline-flex min-h-12 items-center gap-2 rounded bg-brand px-5 py-2 text-xl font-bold text-white hover:bg-ink";

const TABS = [
  { id: "week", label: "This Week" },
  { id: "people", label: "People" },
  { id: "plan", label: "Plan" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/**
 * A Bright Path group's page: the home for the group's year. Design (
 * option 3D): a summary card (name, grade and field, summary, avatars and the chat buttons), then
 * three tabs, so a student never sees everything at once and nothing is repeated:
 *  - This Week: the next Saturday, and the rest folded
 *  - People: facilitators, mentors and the students (full names, Dec 11)
 *  - Plan: the group's plan
 * Projects belong to project teams (Dec 17), so a career group has none; a team's page
 * (team-view.tsx) shows its brief. Its facilitators, mentors and admins see "Edit". Anyone else,
 * or a group they're not part of, gets "not found".
 */
export default function GroupPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <Group params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Group({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { profile } = await requireAnyRole(["student", "instructor", "mentor", "admin"]);
  const viewingAs = (await getCurrentProfile())?.viewingAs ?? null;
  const [{ id }, { tab: tabParam }] = await Promise.all([params, searchParams]);
  const tab: Tab = pickTab(tabParam, TABS);
  const group = await getGroupPage(profile, id, { readOnly: !!viewingAs });
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not "not found"
  if (!group) {
    // A morning peer group (Dec 16): its own page, opened from its card on My Groups
    const peer = await getPeerGroupPage(profile, id).catch(() => undefined);
    throwIfTimedOut();
    if (peer === undefined) {
      return (
        <p role="alert" className="font-bold text-ink">
          This group couldn&rsquo;t load right now. Please refresh the page in a minute.
        </p>
      );
    }
    if (!peer) notFound();
    // A student in a block with their isn't shown here either, the same as in the chat (code review)
    const hidden = profile.role === "student" ? await hiddenAuthors(profile).catch(() => null) : new Set<string>();
    if (hidden === null) {
      return (
        <p role="alert" className="font-bold text-ink">
          This group couldn&rsquo;t load right now. Please refresh the page in a minute.
        </p>
      );
    }
    peer.students = peer.students.filter((g) => !hidden.has(g.id));
    if (peer.leader && hidden.has(peer.leader.id)) peer.leader = null;
    const leads = leadsGroup(profile, peer);
    const saturday = await nextSaturday(localDay(new Date())).catch(() => null);
    const checked =
      (leads || profile.role === "admin") && saturday ? await getCheckins(peer.id, saturday.day).catch(() => null) : new Set<string>();
    return <PeerGroupView profile={profile} group={peer} leads={leads} saturday={saturday} checked={checked} readOnly={!!viewingAs} />;
  }
  const [project, links, checklist] = await Promise.all([
    // A project team's brief (Dec 17); career groups have no project
    group.kind === "team" ? getGroupProjectSummary(group.id) : Promise.resolve(null),
    // students, facilitators and admins (not mentors until the program director decides)
    seesChatLinks(profile) ? getGroupChatLinks(group.id) : Promise.resolve({ slack: null, whatsapp: null }),
    // The plan checklist (Dec 12), on the Plan tab only; null if it couldn't load
    tab === "plan" ? getChecklist(profile, group.id).catch(() => null) : Promise.resolve(null),
  ]);
  throwIfTimedOut();

  // A project team (Dec 17): its brief, roles, industry mentor and Capstone Challenge milestones
  if (group.kind === "team") {
    const today = localDay(new Date());
    const [milestones, roles] = await Promise.all([
      getChallengeMilestones(today).catch(() => null),
      teamRoles([group.id]).catch(() => new Map<string, string>()),
    ]);
    const roleOf = new Map([...roles].map(([k, v]) => [k.split(":")[1], v]));
    return <TeamView profile={profile} group={group} project={project} milestones={milestones} roleOf={roleOf} today={today} />;
  }

  const upcoming = group.sessions.filter((s) => !s.past);
  const earlier = group.sessions.filter((s) => s.past).reverse();
  // The group's color (color pass 3): its own career field
  const field = group.cluster ?? null;
  const next = upcoming[0] ?? null;
  const about = [group.tier ? TIER_LABEL[group.tier] : null, field ? projectFieldLabel(field) : null].filter(Boolean).join(" · ");
  const base = `/my-programs/${group.id}`;

  return (
    <>
      {/* The summary card: white, with the group's color on top (no black boxes, Dec 7 and 9) */}
      <div className={`rounded-lg border border-grey/40 border-t-[6px] bg-white p-5 text-ink ${groupColor(group.kind, field).top}`}>
        <PageHeading eyebrow="Bright Path Group" title={group.name} description={about || undefined} />
        {group.summary && <p className="mt-3">{group.summary}</p>}
        {group.students.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <AvatarStack people={group.students.slice(0, 6)} size="sm" />
            <p className="text-sm font-bold">
              {group.students.length === 1 ? "1 student" : `${group.students.length} students`}
              {group.facilitators.length + group.mentors.length > 0 &&
                ` with ${group.facilitators.length + group.mentors.length === 1 ? "1 adult" : `${group.facilitators.length + group.mentors.length} adults`}`}
            </p>
          </div>
        )}
        {(links.slack || links.whatsapp) && (
          <section aria-labelledby="chat-links-heading" className="mt-5 border-t border-grey/30 pt-4">
            <h2 id="chat-links-heading" className="font-bold">
              Also Chat On
            </h2>
            <ul className="mt-2 flex flex-wrap gap-3">
              {links.slack && (
                <li>
                  <a href={links.slack} target="_blank" rel="noopener noreferrer" className={chatButton}>
                    <MessageCircle aria-hidden="true" className="size-5 shrink-0" />
                    Open our Slack channel
                    <span aria-hidden="true"> ↗</span>
                    <span className="sr-only"> (opens Slack in a new tab)</span>
                  </a>
                </li>
              )}
              {links.whatsapp && (
                <li>
                  <a href={links.whatsapp} target="_blank" rel="noopener noreferrer" className={chatButton}>
                    <MessageCircle aria-hidden="true" className="size-5 shrink-0" />
                    Open our WhatsApp group
                    <span aria-hidden="true"> ↗</span>
                    <span className="sr-only"> (opens WhatsApp in a new tab)</span>
                  </a>
                </li>
              )}
            </ul>
            <p className="mt-2 text-sm">
              These are Example Youth Organization channels, and Bright Path staff can see them. The community rules apply
              there too.
            </p>
          </section>
        )}
      </div>

      <p className="mt-4 flex flex-wrap gap-x-6">
        <Link href="/my-programs" className={link + " inline-flex min-h-11 items-center"}>
          All my groups
        </Link>
        {group.canEdit && (
          <Link href={`/my-programs/${group.id}/edit`} className={link + " inline-flex min-h-11 items-center"}>
            Edit the summary, plan and Saturdays
          </Link>
        )}
      </p>

      <PageTabs label="Group page sections" base={base} tabs={[...TABS]} current={tab} />

      {tab === "week" && (
        <>
          <section aria-labelledby="saturdays-heading" className="mt-6">
            <h2 id="saturdays-heading" className="font-display text-2xl font-black text-ink">
              Coming Up
            </h2>
            {!next ? (
              <p className="mt-2 text-ink">No more sessions are planned for now.</p>
            ) : (
              <div className="mt-3">
                <SessionCard session={next} groupLocation={group.location} next={field ?? ""} />
              </div>
            )}
            {upcoming.length > 1 && (
              <details className="mt-3">
                <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold text-ink">
                  See all Saturdays ({upcoming.length - 1} more)
                </summary>
                <ul className="mt-2 grid gap-3">
                  {upcoming.slice(1).map((s) => (
                    <li key={s.id}>
                      <SessionCard session={s} groupLocation={group.location} />
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {earlier.length > 0 && (
              <details className="mt-1">
                <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold text-ink">
                  Earlier sessions ({earlier.length})
                </summary>
                <ul className="mt-2 grid gap-3">
                  {earlier.map((s) => (
                    <li key={s.id}>
                      <SessionCard session={s} groupLocation={group.location} past />
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>

        </>
      )}

      {tab === "people" && (
        <section aria-labelledby="people-heading" className="mt-6">
          <h2 id="people-heading" className="font-display text-2xl font-black text-ink">
            Who&rsquo;s in the Group
          </h2>
          <PeopleList title="Facilitators" people={group.facilitators} />
          <PeopleList title="Mentors" people={group.mentors} />
          <PeopleList title="Students" people={group.students} />
        </section>
      )}

      {tab === "plan" && (
        <section aria-labelledby="plan-heading" className="mt-6">
          <h2 id="plan-heading" className="font-display text-2xl font-black text-ink">
            The Plan
          </h2>
          {group.plan && <PlanText text={group.plan} />}
          {/* The checklist (Dec 12): each student ticks their own items */}
          {checklist === null ? (
            <p role="alert" className="mt-4 font-bold text-ink">
              The checklist couldn&rsquo;t load right now. Please refresh the page in a minute.
            </p>
          ) : checklist.items.length > 0 ? (
            <PlanChecklist items={checklist.items} view={checklist.view} readOnly={!!viewingAs} />
          ) : (
            !group.plan && <p className="mt-2 text-ink">The plan for this group is coming soon.</p>
          )}
          {group.planUpdatedAt && (
            <p className="mt-4 text-sm text-ink/80">
              Last updated{group.planUpdatedBy && <> by {group.planUpdatedBy.name}</>} on{" "}
              <time dateTime={group.planUpdatedAt}>{formatDay(group.planUpdatedAt)}</time>.
            </p>
          )}
        </section>
      )}
    </>
  );
}

function PeopleList({ title, people }: { title: string; people: Person[] }) {
  if (people.length === 0) return null;
  return (
    <>
      <h3 className="mt-6 font-bold text-ink">{title}</h3>
      <ul className="mt-2 grid gap-3 sm:grid-cols-2">
        {people.map((p) => (
          <li key={p.id}>
            <PersonCard person={p} />
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * One Saturday: when, what kind of day, where, and the "This week" note. Special days
 * (workshops, site visits) always have a teal outline. The next one (color pass 3) has a "Next"
 * label, and an outline in the group's color unless it's a special day. The label is white with
 * a black outline, so it's never black next to a saffron outline (brand rule).
 *  - next: the group's field when this is the next session ("" if it has none: grey outline)
 */
function SessionCard({
  session: s,
  groupLocation,
  next,
  past = false,
}: {
  session: GroupSession;
  groupLocation: string | null;
  next?: string;
  /** An earlier session: a quieter cream card */
  past?: boolean;
}) {
  const kind = SESSION_KINDS.find((k) => k.kind === s.kind)!.label;
  const place = s.location ?? groupLocation;
  const isNext = next !== undefined;
  const month = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short" }).format(new Date(s.startsAt));
  const day = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", day: "numeric" }).format(new Date(s.startsAt));
  // Saturdays option A (Dec 14): a date block on the left. The next Saturday's is solid red
  // with large white words (white on red only at large sizes); the others are cream with a red day,
  // as the brand never tints its red.
  return (
    <article
      aria-label={`${isNext ? "Next: " : ""}${formatDay(s.startsAt)}: ${kind}`}
      className={
        "flex gap-4 rounded-lg border p-4 text-ink " +
        (past
          ? "border-grey/40 bg-cream"
          : isNext
            ? `border-2 bg-white ${fieldColor(next || null).border}`
            : // A workshop or site visit still stands out with a teal outline (code review)
              s.kind !== "project"
              ? "border-2 border-teal bg-white"
              : "border-grey/40 bg-white")
      }
    >
      <div
        aria-hidden="true"
        className={
          "flex w-20 shrink-0 flex-col items-center justify-center self-start rounded-lg py-2 " +
          (isNext ? "bg-brand text-white" : "border border-grey/40 bg-cream text-ink")
        }
      >
        <span className="text-xl font-bold">{month}</span>
        <span className={"font-display text-4xl font-black leading-none " + (isNext ? "text-white" : past ? "text-ink" : "text-brand")}>{day}</span>
      </div>
      <div className="min-w-0">
        {isNext && (
          <p className="mb-1 inline-block rounded border border-ink bg-white px-2 py-0.5 text-xs font-bold uppercase tracking-[0.14em] text-ink">
            Next
          </p>
        )}
        <p className="text-lg font-bold">
          <time dateTime={s.startsAt}>{formatDay(s.startsAt)}</time>
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <Clock aria-hidden="true" className="size-4" />
            {formatTime(s.startsAt)} to {formatTime(s.endsAt)}
          </span>
          <span className="inline-flex items-center gap-1.5 font-bold">
            <span aria-hidden="true" className={`size-3 rounded-full ${SESSION_DOT[s.kind]}`} />
            {kind}
          </span>
          {place && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin aria-hidden="true" className="size-4" />
              {place}
            </span>
          )}
        </p>
        {s.notes && <p className="mt-2 whitespace-pre-line">{s.notes}</p>}
      </div>
    </article>
  );
}

/** Each kind of Saturday's dot (the same colors as the edit page's timeline) */
const SESSION_DOT: Record<string, string> = { project: "bg-brand", workshop: "bg-orchid", visit: "bg-saffron" };
