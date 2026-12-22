import type { Metadata } from "next";
import { ChecklistForm } from "./checklist-form";
import { supabase as adminDb } from "@/lib/clients";
import { getSeasonDays } from "@/lib/program-days";
import { localDay } from "@/lib/local-time";
import { shortDay, type ChecklistRow } from "@/lib/tracking-limits";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getGroupPage } from "@/lib/groups";
import { getCurrentProfile, requireAnyRole } from "@/lib/roles";
import { throwIfTimedOut } from "@/lib/time-limits";
import { PageHeading } from "@/app/page-heading";
import { LoadingStatus } from "@/app/loading-status";
import { getGroupChatLinks } from "@/lib/group-links";
import { ChatLinksForm, GroupPlanForm, SessionForm } from "./forms";
import { AvatarStack, Tag } from "@/app/home-cards";
import { SESSION_KINDS, type SessionKind } from "@/lib/group-limits";

export const metadata: Metadata = { title: "Edit Group · Bright Path" };

type Params = Promise<{ id: string }>;

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * Editing a group (design: , a group banner, then three numbered cards, with
 * the Saturdays as a timeline): the summary, the plan for the season, and each upcoming Saturday's
 * kind, place and "This week" note. For the group's facilitators, its mentors and admins only
 * (anyone else gets "not found"); "View as" is read-only. Never the name, dates, times or who's
 * in the group. Every save goes through the automatic check (src/app/my-programs/[id]/actions.ts).
 */
export default function EditGroupPage({ params }: { params: Params }) {
  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-12">
      <Suspense fallback={<LoadingStatus />}>
        <Edit params={params} />
      </Suspense>
    </main>
  );
}

async function Edit({ params }: { params: Params }) {
  const { profile } = await requireAnyRole(["instructor", "mentor", "admin"]);
  const viewingAs = (await getCurrentProfile())?.viewingAs ?? null;
  const { id } = await params;
  const group = await getGroupPage(profile, id, { readOnly: !!viewingAs });
  throwIfTimedOut(); // a slow database shows "taking longer than usual"
  if (!group || !group.canEdit || group.kind === "team") notFound(); // a team's brief is its project (Dec 17)

  const upcoming = group.sessions.filter((s) => !s.past);
  // The chat links are for admins to set; not while using "View as"
  const isAdmin = profile.role === "admin" && !viewingAs;
  const [links, checklist, season] = await Promise.all([
    isAdmin ? getGroupChatLinks(group.id) : Promise.resolve(null),
    // The plan checklist (Dec 12) and this season's Saturdays for its dates
    adminChecklistRows(group.id),
    getSeasonDays(localDay(new Date())).catch(() => []),
  ]);

  // A site visit needs to say where it is (Dec 10 design: "Needs a place")
  const needsPlace = upcoming.filter((s) => s.kind === "visit" && !s.location).length;
  const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

  return (
    <>
      {/* The group's banner (Dec 10: Edit Group A and B combined) */}
      <div className="rounded-lg bg-teal p-5 text-ink">
        <PageHeading eyebrow="Edit Group" title={group.name} />
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
          {group.students.length > 0 && (
            <AvatarStack people={group.students.slice(0, 6)} size="sm" />
          )}
          <p className="font-bold">
            {upcoming.length === 0 ? "No upcoming Saturdays" : `${plural(upcoming.length, "Saturday", "Saturdays")} to plan`}
          </p>
          {needsPlace > 0 && (
            <p className="flex items-center gap-2 rounded bg-white px-3 py-1 font-bold">
              <span aria-hidden="true" className="size-2.5 rounded-full bg-brand" />
              {plural(needsPlace, "site visit needs", "site visits need")} a place
            </p>
          )}
        </div>
      </div>
      <p className="mt-4">
        <Link href={`/my-programs/${group.id}?tab=plan`} className={link + " inline-flex min-h-11 items-center"}>
          Back to the group&rsquo;s page
        </Link>
      </p>

      <section aria-labelledby="plan-heading" className={card + " mt-6 border-t-brand"}>
        <h2 id="plan-heading" className={cardHeading}>
          <Step n={1} color="bg-brand" />
          Summary and Plan
        </h2>
        <GroupPlanForm
          classId={group.id}
          summary={group.summary ?? ""}
          plan={group.plan ?? ""}
          version={group.planUpdatedAt ?? ""}
        />
      </section>

      <section aria-labelledby="checklist-heading" className={card + " mt-6 border-t-magenta"}>
        <h2 id="checklist-heading" className={cardHeading}>
          <Step n={2} color="bg-magenta" />
          Plan Checklist
        </h2>
        <p className="mt-2 text-ink">
          The items the students tick off, in phases, each with the Saturday it&rsquo;s due or happens. It shows on the
          group&rsquo;s Plan tab, under the plan above.
        </p>
        {checklist === null ? (
          <p role="alert" className="mt-4 font-bold text-ink">
            The checklist couldn&rsquo;t load right now. Please refresh the page in a minute.
          </p>
        ) : (
          <ChecklistForm
            classId={group.id}
            rows={checklist}
            saturdays={season.map((d) => ({ day: d.day, label: shortDay(d.day) + (d.theme ? `: ${d.theme}` : "") }))}
          />
        )}
      </section>

      <section aria-labelledby="saturdays-heading" className={card + " mt-6 border-t-teal"}>
        <h2 id="saturdays-heading" className={cardHeading}>
          <Step n={3} color="bg-teal" />
          Upcoming Saturdays
        </h2>
        <p className="mt-2 text-ink">
          Mark workshops and site visits, add where they are, and add a short note for the week. Admins set the dates and
          times.
        </p>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink" aria-hidden="true">
          {SESSION_KINDS.map((k) => (
            <span key={k.kind} className="flex items-center gap-1.5">
              <span className={`size-3 rounded-full ${KIND_DOT[k.kind]}`} />
              {k.label}
            </span>
          ))}
        </p>
        {upcoming.length === 0 ? (
          <p className="mt-4 text-ink">No more sessions are planned for now.</p>
        ) : (
          // A timeline: a dot colored by the kind of day, and Ready or Needs a place
          <ol className="mt-4 grid gap-4 border-l-2 border-grey/40 pl-6">
            {upcoming.map((s) => {
              const missing = s.kind === "visit" && !s.location;
              return (
                <li key={s.id} className="relative">
                  <span aria-hidden="true" className={`absolute -left-[33px] top-5 size-4 rounded-full border-2 border-white ${KIND_DOT[s.kind]}`} />
                  <p className="mb-2">
                    <Tag dot={missing ? "bg-brand" : "bg-teal"}>{missing ? "Needs a place" : "Ready"}</Tag>
                  </p>
                  <SessionForm
                    classId={group.id}
                    sessionId={s.id}
                    label={formatWhen(s.startsAt)}
                    kind={s.kind}
                    location={s.location ?? ""}
                    notes={s.notes ?? ""}
                  />
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {links && (
        <section aria-labelledby="links-heading" className={card + " mt-6 border-t-orchid"}>
          <h2 id="links-heading" className={cardHeading}>
            <Step n={4} color="bg-orchid" />
            Chat Links
            <span className="ml-auto text-sm font-bold">
              <Tag dot="bg-orchid">Admins only</Tag>
            </span>
          </h2>
          <p className="mt-2 text-ink">
            The group&rsquo;s page shows buttons to open these. Only organization-run channels that Bright Path staff can see.
          </p>
          <ChatLinksForm classId={group.id} slack={links.slack ?? ""} whatsapp={links.whatsapp ?? ""} />
        </section>
      )}
    </>
  );
}

const card = "rounded-lg border border-grey/40 border-t-[6px] bg-white p-5";
const cardHeading = "flex flex-wrap items-center gap-3 font-display text-2xl font-black text-ink";

/** The card's number, in a small colored circle (decorative: the heading says what it is) */
function Step({ n, color }: { n: number; color: string }) {
  return (
    <span aria-hidden="true" className={`flex size-9 shrink-0 items-center justify-center rounded-full ${color} font-sans text-xl font-bold text-white`}>
      {n}
    </span>
  );
}

/** Each kind of Saturday's dot (Dec 10 design) */
const KIND_DOT: Record<SessionKind, string> = { project: "bg-brand", workshop: "bg-orchid", visit: "bg-saffron" };

/** "Saturday, Nov 21, 10:00 AM" in Eastern time */
function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "long",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** The group's checklist rows for the edit form (Dec 12), or null if they couldn't load */
async function adminChecklistRows(classId: string): Promise<ChecklistRow[] | null> {
  const { data, error } = await adminDb.from("plan_items").select("id, phase, title, kind, due_on").eq("class_id", classId).order("position");
  if (error) {
    console.error("Loading a plan checklist failed:", error.message);
    return null;
  }
  return (data ?? []).map((r) => ({
    id: r.id as string,
    phase: (r.phase as string) ?? "",
    title: r.title as string,
    kind: r.kind === "event" ? "event" : "each",
    dueOn: (r.due_on as string | null) ?? null,
  }));
}
