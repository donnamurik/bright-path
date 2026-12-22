import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAnyRole, mentorCleared } from "@/lib/roles";
import { TrainingNotice } from "@/app/training-notice";
import { getSchedule, getSessions, type ScheduleItem } from "@/lib/schedule";
import { isUuid } from "@/lib/text";
import { throwIfTimedOut } from "@/lib/time-limits";
import { PageHeading } from "@/app/page-heading";
import { SessionCard } from "@/app/session-card";
import { LoadingStatus } from "@/app/loading-status";
import { AddSessionForm, CancelSessionButton, MoveSessionForm, ProgramDayForm } from "./manage-forms";
import { utcToLocal } from "@/lib/local-dates";
import { formatDay, formatTime, localDay } from "@/lib/local-time";
import { getSeasonDays } from "@/lib/program-days";
import { SeasonTimeline } from "./season-timeline";
import { HuddleList } from "./huddle-list";
import { getUpcomingHuddles, huddleWho } from "@/lib/huddles";

export const metadata: Metadata = { title: "Schedule · Bright Path" };

type SearchParams = Promise<{ group?: string | string[] }>;

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

/**
 * The Schedule: one page for every role, as a list (better on
 * phones than a grid calendar, NN/g teen guideline #19). Today, Coming Up, and earlier sessions
 * folded away. Each session links to its group's page, and can be added to a calendar.
 * Students see their group's sessions, facilitators the groups they run (this is their home page),
 * mentors the groups they're assigned to, admins every group with a filter.
 */
export default function SchedulePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <PageHeading
        eyebrow="Bright Path"
        title="Schedule"
        description="Your Bright Path sessions: when, where, what kind of day, and what's happening this week."
      />
      <Suspense fallback={<LoadingStatus />}>
        <ScheduleList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ScheduleList({ searchParams }: { searchParams: SearchParams }) {
  const { profile } = await requireAnyRole(["student", "instructor", "mentor", "admin"]);
  if (!mentorCleared(profile)) return <TrainingNotice />; // training first
  const { group: asked } = await searchParams;
  const group = typeof asked === "string" && isUuid(asked) ? asked : undefined;
  // Admins: every group's upcoming days for "Day Details" (a save applies to every group), even
  // when the list is filtered to one group
  const today = localDay(new Date());
  const [schedule, allUpcoming, season, huddles] = await Promise.all([
    getSchedule(profile, group).catch(() => null),
    profile.role === "admin" && group
      ? getSessions(profile).then((r) => r.upcoming).catch(() => null)
      : Promise.resolve(null),
    getSeasonDays(today).catch(() => []), // the timeline is left out if it can't load
    getUpcomingHuddles(profile, today).catch(() => null), // Dec 15
  ]);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not an empty schedule

  if (schedule === null) {
    return (
      <p role="alert" className="mt-8 font-bold text-ink">
        The schedule couldn&rsquo;t load right now. Please refresh the page in a minute.
      </p>
    );
  }

  const current = schedule.groups.find((g) => g.id === group);
  const upcoming = schedule.today.length + schedule.comingUp.length;
  const calendarAll = current ? `/schedule/calendar?group=${current.id}` : "/schedule/calendar";
  // Admins add, move and cancel sessions right here (Sessions folded into the Schedule, Nov 24)
  const manage = profile.role === "admin";

  return (
    <>
      {/* The season at a glance */}
      <SeasonTimeline days={season} today={today} />

      {/* Huddles (Dec 15): mentors, peer leaders, facilitators and admins */}
      {huddles === null ? (
        huddleWho(profile).length > 0 && (
          <p role="alert" className="mt-8 font-bold text-ink">
            The huddles couldn&rsquo;t load right now. Please refresh the page in a minute.
          </p>
        )
      ) : (
        <HuddleList huddles={huddles} who={huddleWho(profile)} />
      )}

      {profile.role === "admin" && schedule.groups.length > 1 && (
        <nav aria-label="Filter by group" className="mt-6">
          <ul className="flex flex-wrap gap-x-6">
            <li>
              <FilterLink href="/schedule" current={!current} label="All groups" />
            </li>
            {schedule.groups.map((g) => (
              <li key={g.id}>
                <FilterLink href={`/schedule?group=${g.id}`} current={current?.id === g.id} label={g.name} />
              </li>
            ))}
          </ul>
        </nav>
      )}

      {manage && schedule.groups.length > 0 && (
        <section aria-labelledby="add-heading" className="mt-8">
          <h2 id="add-heading" className="font-display text-2xl font-black text-ink">
            Add a Session
          </h2>
          {/* Starts on the group the page is filtered to, so a session isn't added to every group by mistake */}
          <AddSessionForm groups={schedule.groups} defaultGroup={current?.id ?? "all"} />
        </section>
      )}

      {manage && <DayDetails sessions={allUpcoming ?? [...schedule.today, ...schedule.comingUp]} />}

      {schedule.groups.length === 0 ? (
        <p className="mt-8 text-ink">
          {profile.role === "student"
            ? "You’re not in a group yet, so there are no sessions to show. A facilitator will add you."
            : profile.role === "admin"
              ? "There are no groups yet."
              : "You’re not assigned to a group yet, so there are no sessions to show. An admin will add you."}
        </p>
      ) : (
        <>
          {upcoming > 0 && (
            <p className="mt-6">
              <a href={calendarAll} className={link + " inline-flex min-h-11 items-center"}>
                Add all upcoming sessions to my calendar
              </a>
            </p>
          )}

          {/* Today only on a day with a session (calmer on the other days) */}
          {schedule.today.length > 0 && (
            <section aria-labelledby="today-heading" className="mt-8">
              <h2 id="today-heading" className="font-display text-2xl font-black text-ink">
                Today
              </h2>
              <SessionList sessions={schedule.today} manage={manage} />
            </section>
          )}

          <section aria-labelledby="coming-heading" className="mt-10">
            <h2 id="coming-heading" className="font-display text-2xl font-black text-ink">
              Coming Up
            </h2>
            {schedule.comingUp.length === 0 ? (
              <p className="mt-2 text-ink">No more sessions are planned for now.</p>
            ) : (
              <SessionList sessions={schedule.comingUp} manage={manage} markNext={schedule.today.length === 0} />
            )}
          </section>

          {schedule.earlier.length > 0 && (
            <details className="mt-10">
              <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold text-ink">
                Show past sessions ({schedule.earlier.length})
              </summary>
              <SessionList sessions={schedule.earlier} past />
            </details>
          )}
        </>
      )}
    </>
  );
}

/**
 * markNext: every session on the first day in the list gets the "Next" tag (Coming Up, when
 * there's nothing today), so two groups meeting that Saturday are both marked (from the code review)
 */
function SessionList({
  sessions,
  past = false,
  manage = false,
  markNext = false,
}: {
  sessions: ScheduleItem[];
  past?: boolean;
  manage?: boolean;
  markNext?: boolean;
}) {
  const nextDay = markNext && sessions.length > 0 ? localDay(sessions[0].startsAt) : null;
  return (
    <ul className="mt-4 grid gap-3">
      {sessions.map((s) => (
        <li key={s.id}>
          <SessionCard session={s} calendar={!past} upNext={localDay(s.startsAt) === nextDay} />
          {manage && <ManageSession session={s} />}
        </li>
      ))}
    </ul>
  );
}

/** Admins: move or cancel an upcoming session, in Eastern time (decided Nov 23 and 24) */
function ManageSession({ session: s }: { session: ScheduleItem }) {
  // With the start time, so two sessions of a group on one day still have different names
  const label = `${s.groupName}, ${formatDay(s.startsAt)}, ${formatTime(s.startsAt)}`;
  const start = utcToLocal(s.startsAt);
  return (
    <div className="mt-2 rounded-lg border border-dashed border-grey bg-cream px-4 pb-4">
      <MoveSessionForm sessionId={s.id} label={label} date={start.date} start={start.time} end={utcToLocal(s.endsAt).time} />
      <div className="mt-3">
        <CancelSessionButton sessionId={s.id} label={label} />
      </div>
    </div>
  );
}

/**
 * Admins: each upcoming Bright Path day's theme, skill, spotlight field and "good to know" note
 * (usually Saturdays), once per day for every group. Folded away so the Schedule stays
 * short.
 */
function DayDetails({ sessions }: { sessions: ScheduleItem[] }) {
  const days = [...new Map(sessions.map((s) => [localDay(s.startsAt), s])).entries()];
  if (days.length === 0) return null;
  return (
    <section aria-labelledby="day-details-heading" className="mt-8">
      <h2 id="day-details-heading" className="font-display text-2xl font-black text-ink">
        Day Details
      </h2>
      <p className="mt-2 text-ink">What each Bright Path day is about, shown on every group&rsquo;s session that day.</p>
      <details className="mt-2">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold text-ink">
          Edit the details ({days.length} {days.length === 1 ? "day" : "days"})
        </summary>
        {days.map(([day, s]) => (
          <ProgramDayForm key={day} day={day} label={formatDay(s.startsAt)} current={s.day} />
        ))}
      </details>
    </section>
  );
}

function FilterLink({ href, current, label }: { href: string; current: boolean; label: string }) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={current ? "inline-flex min-h-11 items-center font-bold text-ink" : link + " inline-flex min-h-11 items-center"}
    >
      {label}
    </Link>
  );
}
