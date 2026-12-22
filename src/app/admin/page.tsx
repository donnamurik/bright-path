import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, CalendarDays, CircleCheck, Flag, GraduationCap, KeyRound, Link2, Newspaper, Lightbulb, Send, ShieldAlert, Users, UsersRound, type LucideIcon } from "lucide-react";
import { getReviewCounts, type ReviewCounts } from "@/lib/review";
import { requireRole } from "@/lib/roles";
import { getNextSession } from "@/lib/student-home";
import { getAdminToolStats, getAdminWeek, getGroupsMeeting, getSeasonProgress, type AdminToolStats, type AdminWeek } from "@/lib/staff-home";
import { fieldColor } from "@/lib/field-colors";
import { formatDay } from "@/lib/local-time";
import type { ScheduleItem } from "@/lib/schedule";
import { HomeGreeting, link, SideCard, Tag } from "@/app/home-cards";
import { DateTile } from "@/app/date-tile";
import { LoadingStatus } from "@/app/loading-status";
import { throwIfTimedOut } from "@/lib/time-limits";

export const metadata: Metadata = { title: "Admin · Bright Path" };

/**
 * Admins' home page (uniform home pages): the student home's
 * layout. "Hi, [name]!", then Your Next Steps (what's waiting on Review, safety first; mentors
 * waiting for clearance and students not in a group; This Week's numbers, Dec 9) beside a white Next
 * Session card (its place, the groups meeting and This Season, Dec 9), then the tools as tiles
 * (option A3, Dec 8: cream squares with each
 * tool's icon in its own color and a matching thin top edge, one live line each, and a red-dot
 * flag when something needs attention). Only admins can see it.
 */
export default function AdminHomePage() {
  return (
    <main id="main" className="mx-auto max-w-5xl px-4 py-10">
      <Suspense fallback={<LoadingStatus />}>
        <AdminHome />
      </Suspense>
    </main>
  );
}

async function AdminHome() {
  const { profile } = await requireRole("admin");
  const [counts, next, stats, week, season] = await Promise.all([
    getReviewCounts(),
    getNextSession(profile),
    getAdminToolStats(),
    getAdminWeek(),
    getSeasonProgress(),
  ]);
  const meeting = next ? await getGroupsMeeting(next.startsAt) : [];
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content

  return (
    <>
      <HomeGreeting label="Admin · Bright Path" name={profile.nickname || profile.first_name} />
      <div className="mt-6 grid gap-6 md:grid-cols-[3fr_2fr]">
        <NextSteps counts={counts} stats={stats} week={week} />
        <NextSession next={next} meeting={meeting} season={season} />
      </div>
      <Tools stats={stats} />
    </>
  );
}

/** The next session, as the white card beside Your Next Steps (admins see every group's sessions) */
function NextSession({
  next,
  meeting,
  season,
}: {
  next: ScheduleItem | null | undefined;
  meeting: { id: string; name: string; field: string | null }[];
  season: { done: number; total: number } | null;
}) {
  return (
    <SideCard id="admin-next-heading" title="Next Session" edge="border-t-brand" season={season}>
      {next === undefined ? (
        <p role="alert" className="font-bold">
          The next session couldn&rsquo;t load right now. Please refresh the page in a minute.
        </p>
      ) : next === null ? (
        <p className="text-lg">No sessions are planned right now.</p>
      ) : (
        <div className="grid gap-4">
          <div className="flex items-center gap-5">
            <DateTile iso={next.startsAt} />
            <div>
              <p className="font-display text-2xl font-black">{next.day?.theme || next.groupName}</p>
              {next.day?.sessionName && <p className="text-lg font-bold">{next.day.sessionName}</p>}
              {next.location && <p className="mt-1 text-lg">{next.location}</p>}
              <Link href="/schedule" className={link + " mt-1 inline-flex min-h-11 items-center"}>
                Manage the schedule
              </Link>
            </div>
          </div>
          {meeting.length > 0 && (
            <div>
              <p className="font-bold">Groups meeting</p>
              <p className="mt-2 flex flex-wrap gap-2 text-sm">
                {meeting.map((g) => (
                  <Tag key={g.id} dot={fieldColor(g.field).dot}>
                    {g.name}
                  </Tag>
                ))}
              </p>
            </div>
          )}
        </div>
      )}
    </SideCard>
  );
}

type Tool = {
  href: string;
  name: string;
  about: string;
  icon: LucideIcon;
  /** The tool's color: its icon and its thin top edge (brand palette; no saffron, grey or lemon) */
  text: string;
  edge: string;
  stat: string | null;
  /** Something needs attention: a red dot and these words */
  flag?: string | null;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Tools({ stats }: { stats: AdminToolStats }) {
  const tools: Tool[] = [
    {
      href: "/admin/people",
      name: "People",
      about: "Students' tiers and Peer Leader tags, mentors' kind and clearance",
      icon: Users,
      text: "text-teal",
      edge: "border-t-teal",
      stat: stats.students !== null && stats.mentors !== null ? `${plural(stats.students, "student", "students")} · ${plural(stats.mentors, "mentor", "mentors")}` : null,
      flag: stats.mentorsWaiting ? `${plural(stats.mentorsWaiting, "mentor", "mentors")} waiting for clearance` : null,
    },
    {
      href: "/admin/groups",
      name: "Career Groups",
      about: "The afternoon groups by grade and career field: each one's students, facilitators and mentors",
      icon: GraduationCap,
      text: "text-brand",
      edge: "border-t-brand",
      stat: null,
    },
    {
      href: "/admin/peer-groups",
      name: "Peer Groups",
      about: "The morning peer groups: each one's peer leader and students",
      icon: UsersRound,
      text: "text-teal",
      edge: "border-t-teal",
      stat: null,
    },
    {
      href: "/admin/teams",
      name: "Project Teams",
      about: "The Capstone Challenge teams: each one's students, industry mentor and brief",
      icon: Lightbulb,
      text: "text-brand",
      edge: "border-t-brand",
      stat: null,
    },
    {
      href: "/schedule",
      name: "Schedule",
      about: "Add, move or cancel Bright Path sessions",
      icon: CalendarDays,
      text: "text-brand",
      edge: "border-t-brand",
      stat: null,
    },
    {
      href: "/news",
      name: "News",
      about: "Announcements, stories, closures and reminders",
      icon: Newspaper,
      text: "text-ink",
      edge: "border-t-ink",
      stat: stats.lastNewsAt ? `Newest post: ${formatDay(stats.lastNewsAt)}` : null,
    },
    {
      href: "/admin/messages",
      name: "Message Log",
      about: "Every text and email sent, with delivery totals",
      icon: Send,
      text: "text-orchid",
      edge: "border-t-orchid",
      stat: stats.sentLast30Days !== null ? `${plural(stats.sentLast30Days, "text or email", "texts and emails")} in the last 30 days` : null,
    },
    {
      href: "/admin/links",
      name: "Links",
      about: "Bright Path Links, and the program's Slack and WhatsApp",
      icon: Link2,
      text: "text-magenta",
      edge: "border-t-magenta",
      stat: stats.linksSet !== null ? `${stats.linksSet} of ${stats.linksTotal} links set` : null,
    },
    {
      href: "/admin/demo-accounts",
      name: "Demo Logins",
      about: "Test logins for every role",
      icon: KeyRound,
      text: "text-ink",
      edge: "border-t-ink",
      stat: stats.demoAccounts !== null ? plural(stats.demoAccounts, "demo account", "demo accounts") : null,
    },
  ];
  return (
    <section aria-labelledby="tools-heading" className="mt-8">
      <h2 id="tools-heading" className="font-display text-2xl font-black text-ink">
        Tools
      </h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tools.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              className={`flex h-full flex-col gap-2 rounded-lg border border-grey/40 border-t-4 ${t.edge} bg-white p-4 text-ink hover:bg-cream`}
            >
              <span className="flex items-center justify-between gap-2">
                <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-lg border border-grey/40 bg-cream">
                  <t.icon className={`size-6 ${t.text}`} />
                </span>
                {t.flag && (
                  <span className="flex items-center gap-1.5 text-right text-sm font-bold">
                    <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-brand" />
                    {t.flag}
                  </span>
                )}
              </span>
              <span className="font-display text-xl font-black underline decoration-brand decoration-2 underline-offset-4">{t.name}</span>
              <span>{t.about}</span>
              {t.stat && <span className="mt-auto border-t border-grey/30 pt-2 text-sm">{t.stat}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * "Your next steps" (staff home pages): what's waiting
 * for this admin, built from real data, gone once it's done. Safety reports come first.
 * Uses the same count as the badge on Review, so they always agree: posts and comments being
 * checked and open reports. Later: messages and Slack, when those exist.
 */
function NextSteps({ counts, stats, week }: { counts: ReviewCounts; stats: AdminToolStats; week: AdminWeek }) {
  const held = counts.held - counts.heldSafety;
  // Group plan alerts; safety ones are in the safety count above
  const groupAlerts = counts.groupAlerts - counts.groupAlertsSafety;
  const other = counts.reports - counts.reportsSafety;
  return (
    <section aria-labelledby="next-steps" className="flex h-full flex-col gap-4 rounded-lg border border-grey/40 border-t-[6px] border-t-brand bg-white p-6">
      <h2 id="next-steps" className="font-display text-2xl font-black text-ink">
        Your Next Steps
      </h2>
      {counts.failed && (
        <p role="alert" className="font-bold text-ink">
          Some of Review couldn&rsquo;t load right now, so more may be waiting, including safety items. Please open Review to check.
        </p>
      )}
      {counts.total === 0 && !counts.failed ? (
        <p className="flex items-center gap-2 text-ink">
          <CircleCheck aria-hidden="true" className="size-5 text-teal" />
          You&rsquo;re all caught up. Nothing is waiting on Review.
        </p>
      ) : (
        <ul className="grid gap-3">
          {counts.safety > 0 && (
            <li>
              <StepLink
                safety
                text={`${counts.safety} ${counts.safety === 1 ? "item" : "items"} about someone's safety. Please look at ${counts.safety === 1 ? "this" : "these"} first.`}
              />
            </li>
          )}
          {held > 0 && (
            <li>
              <StepLink href="/admin/review#being-checked" text={`${held} ${held === 1 ? "post or comment" : "posts and comments"} being checked`} />
            </li>
          )}
          {groupAlerts > 0 && (
            <li>
              <StepLink href="/admin/review#group-plan-alerts" text={`${groupAlerts} group plan ${groupAlerts === 1 ? "alert" : "alerts"} to follow up`} />
            </li>
          )}
          {other > 0 && (
            <li>
              <StepLink href="/admin/review#reports" text={`${other} ${other === 1 ? "report" : "reports"} to review`} />
            </li>
          )}
        </ul>
      )}
      {counts.total > 0 && (
        <p>
          <Link
            href="/admin/review"
            className="inline-flex min-h-11 items-center rounded bg-brand px-4 py-2 text-xl font-bold text-white hover:bg-ink"
          >
            Open Review
          </Link>
        </p>
      )}
      {/* Other things waiting (Dec 9): only when there are some */}
      {(!!stats.mentorsWaiting || !!week.studentsWithoutGroup) && (
        <ul className="grid gap-3">
          {!!stats.mentorsWaiting && (
            <li>
              <StepLink
                href="/admin/people"
                text={`${stats.mentorsWaiting} ${stats.mentorsWaiting === 1 ? "mentor" : "mentors"} waiting for clearance`}
              />
            </li>
          )}
          {!!week.studentsWithoutGroup && (
            <li>
              <StepLink
                href="/admin/people"
                text={`${week.studentsWithoutGroup} ${week.studentsWithoutGroup === 1 ? "student" : "students"} not in a group yet`}
              />
            </li>
          )}
        </ul>
      )}
      <ThisWeek week={week} />
    </section>
  );
}

/**
 * One next step. Each goes straight to its own section of Review (Nov 28); a safety item
 * goes to the top, because it can be in more than one section.
 */
function StepLink({ text, safety = false, href = "/admin/review" }: { text: string; safety?: boolean; href?: string }) {
  const Icon = safety ? ShieldAlert : Flag;
  return (
    <Link
      href={href}
      className={
        "flex min-h-11 items-center gap-3 rounded-lg border bg-white px-4 py-3 font-bold text-ink hover:bg-cream " +
        (safety ? "border-2 border-brand" : "border-grey/40")
      }
    >
      <Icon aria-hidden="true" className={"size-5 shrink-0 " + (safety ? "text-brand" : "text-ink/70")} />
      <span className="flex-1">{text}</span>
      <ArrowRight aria-hidden="true" className="size-5 shrink-0 text-ink/70" />
    </Link>
  );
}

/** This Week (Dec 9): three numbers from the last 7 days, each with a colored top. Left out if none could load. */
function ThisWeek({ week }: { week: AdminWeek }) {
  const numbers = [
    { n: week.posts, label: "Community posts", edge: "border-t-orchid" },
    { n: week.chatMessages, label: "Group chat messages", edge: "border-t-teal" },
    { n: week.badges, label: "Badges earned", edge: "border-t-ink" },
  ].filter((x): x is { n: number; label: string; edge: string } => x.n !== null);
  if (numbers.length === 0) return null;
  return (
    <div className="mt-auto">
      <h3 className="font-bold text-ink">This week</h3>
      <ul className="mt-2 grid grid-cols-3 gap-3">
        {numbers.map((x) => (
          <li key={x.label} className={`rounded-lg border-t-4 ${x.edge} bg-cream px-3 py-2 text-ink`}>
            <span className="block font-display text-3xl font-black">{x.n}</span>
            <span className="text-sm">{x.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
