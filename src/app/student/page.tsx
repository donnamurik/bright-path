import type { Metadata } from "next";
import { HelpNote } from "@/app/help-note";
import { getChecklist } from "@/lib/tracking";
import { shortDay } from "@/lib/tracking-limits";
import { Suspense } from "react";
import Link from "next/link";
import { Compass, ExternalLink, Hash, Lightbulb, ListChecks, MessageCircle, MessageSquare, UserRound, Users } from "lucide-react";
import { requireRole, type Profile } from "@/lib/roles";
import { getMentor, type Card } from "@/lib/mentors";
import { getProgramChatLinks, type GroupChatLinks } from "@/lib/group-links";
import { getPortfolioSummary } from "@/lib/my-path";
import { portfolioProgress } from "@/lib/portfolio-progress";
import { TIER_LABEL } from "@/lib/people-labels";
import { careerFieldLabel } from "@/lib/profile-fields";
import { readAvatar } from "@/lib/avatar-options";
import { getMyBadges } from "@/lib/badges";
import { getHomeGroup, getNewestPost, getNextSession, type HomeGroup, type HomePost } from "@/lib/student-home";
import type { Badge } from "@/lib/badge-art";
import { LoadingStatus } from "@/app/loading-status";
import { PersonPicture } from "@/app/person-picture";
import { HomeRows, NextSessionCard, SideCard, type HomeItem } from "@/app/home-cards";
import { getSeasonProgress } from "@/lib/staff-home";
import { throwIfTimedOut } from "@/lib/time-limits";

export const metadata: Metadata = { title: "My Page · Bright Path" };

const link = "font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";
const eyebrow = "text-xs font-bold uppercase tracking-[0.14em] text-ink";

/**
 * A student's home page ("Student Home C"): community first.
 *  - "Hi, [name]!" with their grade band and first cluster choice
 *  - Next Session (date tile, time, place, spotlight and badge) beside My Badges (black card)
 *  - What's New in Your Group: their mentor, a few groupmates, Open Group Chat, then new chat
 *    messages, their group's project, the newest Community post and their My Path progress
 * On phones their group comes first. Friendly empty states for a new student (no group, no badges)
 * and for a long break (December).
 */
export default function StudentHomePage() {
  return (
    <main id="main" className="mx-auto max-w-5xl px-4 py-10">
      <Suspense fallback={<LoadingStatus />}>
        <StudentHome />
      </Suspense>
    </main>
  );
}

async function StudentHome() {
  const { profile } = await requireRole("student");
  const homeGroup = getHomeGroup(profile);
  // Up next for you: their next unticked plan item, soonest first; left out if none
  const upNextPromise = homeGroup.then((g) => (g ? nextPlanItem(profile, g.id) : null)).catch(() => null);
  const [path, next, group, badges, post, mentor, program, season, upNext] = await Promise.all([
    getPortfolioSummary(profile).catch(() => null),
    getNextSession(profile),
    homeGroup,
    getMyBadges(profile.id).catch(() => null),
    getNewestPost(profile),
    // Their own mentor (mentor_links), not just the first mentor in their group (from the code review)
    getMentor(profile.id).catch(() => null),
    getProgramChatLinks(profile),
    getSeasonProgress(), // This Season on My Badges (Dec 9)
    upNextPromise,
  ]);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content

  const progress = path ? portfolioProgress(profile.tier, path.items) : null;
  const label = [profile.tier ? TIER_LABEL[profile.tier] : null, path?.firstChoice ? careerFieldLabel(path.firstChoice) : null]
    .filter(Boolean)
    .join(" · ");
  const earned = badges?.badges.filter((b) => b.earned) ?? [];

  return (
    <>
      <div>
        {label && (
          <p className={`flex items-center gap-2 ${eyebrow}`}>
            <span aria-hidden="true" className="size-2.5 rounded-full bg-brand" />
            {label}
          </p>
        )}
        <h1 className="mt-2 font-display text-4xl font-black text-ink md:text-5xl">
          Hi, <span className="text-brand">{profile.nickname || profile.first_name}</span>!
        </h1>
      </div>

      {/* Their group comes first in the page (phones, screen readers and keyboards); on computers it
          moves below the next session and badges (md:order-last), as in the approved design */}
      <div className="mt-6 flex flex-col gap-6">
        <div className="md:order-last">
          <YourGroup group={group} post={post} progress={progress} mentor={mentor} program={program} showProfileNudge={profileNudge(profile.avatar, profile.created_at)} upNext={upNext} />
        </div>
        <div className="grid gap-6 md:grid-cols-[3fr_2fr]">
          <NextSessionCard next={next} />
          <MyBadges earned={earned} failed={badges === null} season={season} />
        </div>
      </div>
    </>
  );
}

/**
 * My Badges (Dec 9): a white card like the staff homes' side cards (no more black card), with
 * their newest badges and This Season ("Saturday 4 of 7") at the bottom.
 */
function MyBadges({ earned, failed, season }: { earned: Badge[]; failed: boolean; season: { done: number; total: number } | null }) {
  const newest = [...earned].reverse().slice(0, 3);
  return (
    <SideCard
      id="badges-heading"
      title="My Badges"
      edge="border-t-magenta"
      season={season}
      intro={earned.length > 0 ? <p className="mt-1 text-sm font-bold">{earned.length} earned so far</p> : undefined}
    >
      <div>
        {failed ? (
          <p role="alert" className="font-bold">
            Your badges couldn&rsquo;t load right now. Please refresh the page in a minute.
          </p>
        ) : newest.length === 0 ? (
          <p>Your first skill badge shows up here a few hours after your first Bright Path Saturday.</p>
        ) : (
          <ul aria-label="Your newest badges" className="flex flex-wrap gap-3">
            {newest.map((b) =>
              b.image ? (
                <li key={b.day}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={b.image} alt={b.skill} width={76} height={76} className="size-[76px] rounded-full" />
                </li>
              ) : (
                <li key={b.day} className="flex size-[76px] items-center justify-center rounded-full border-2 border-magenta p-2 text-center text-xs font-bold">
                  {b.skill}
                </li>
              ),
            )}
          </ul>
        )}
        <p className="mt-2">
          <Link href="/my-path#badges-heading" className={link + " inline-flex min-h-11 items-center"}>
            See all your badges in My Path
          </Link>
        </p>
      </div>
    </SideCard>
  );
}

/** Each row has the same black icon as its page in the menu (Dec 2 design, no new colors) */
/**
 * The "Your profile" row is a gentle nudge for brand-new students only (Dec 2): it shows until
 * they have an avatar, and for their first 30 days at most. The avatar is optional, so a student who keeps
 * the plain icon simply stops seeing it, with nothing to dismiss.
 */
function profileNudge(avatar: unknown, createdAt: string | undefined): boolean {
  if (readAvatar(avatar) !== null) return false;
  if (!createdAt) return false;
  return Date.now() - new Date(createdAt).getTime() < 30 * 24 * 60 * 60 * 1000;
}

type Item = HomeItem;

function YourGroup({
  group,
  post,
  progress,
  mentor,
  program,
  showProfileNudge,
  upNext,
}: {
  upNext: { title: string; dueOn: string | null } | null;
  group: HomeGroup | null | undefined;
  post: HomePost | null;
  progress: { done: number; total: number } | null;
  mentor: Card | null;
  program: GroupChatLinks;
  showProfileNudge: boolean;
}) {
  // Outside the app: their group's Slack channel, then the program-wide Slack and WhatsApp
  const outside = [
    group?.links.slack ? { href: group.links.slack, label: "Your group’s Slack channel", kind: "slack" } : null,
    group?.links.whatsapp ? { href: group.links.whatsapp, label: "Your group’s WhatsApp", kind: "whatsapp" } : null,
    program.slack ? { href: program.slack, label: "Bright Path Slack", kind: "slack" } : null,
    program.whatsapp ? { href: program.whatsapp, label: "Bright Path WhatsApp", kind: "whatsapp" } : null,
  ].filter((l): l is { href: string; label: string; kind: string } => l !== null);
  const items: Item[] = [];
  if (group) {
    items.push({
      key: "chat",
      icon: MessageSquare,
      href: `/messages/group/${group.id}`,
      action: "Open",
      srAction: "your group chat",
      text: (
        <>
          <b>Group chat</b> ·{" "}
          {group.newMessages > 0 ? `${group.newMessages} new ${group.newMessages === 1 ? "message" : "messages"}` : "Say hi to your group"}
        </>
      ),
    });
    if (group.project) {
      items.push({
        key: "project",
        icon: Lightbulb,
        href: `/projects/${group.project.id}`,
        action: "Open",
        srAction: "your team project",
        text: (
          <>
            <b>Your team project</b> · {group.project.title}
            {group.project.total > 0 && ` · ${group.project.done} of ${group.project.total} steps done`}
          </>
        ),
      });
    }
  }
  if (group && upNext) {
    items.push({
      key: "next",
      icon: ListChecks,
      href: `/my-programs/${group.id}?tab=plan`,
      action: "Open",
      srAction: "your group's plan",
      text: (
        <>
          <b>Up next for you</b> · {upNext.title}
          {upNext.dueOn && ` · Due ${shortDay(upNext.dueOn)}`}
        </>
      ),
    });
  }
  items.push(
    post
      ? {
          key: "post",
          icon: Users,
          href: "/community",
          action: "See",
          srAction: "Community",
          text: (
            <>
              <b>Community</b> · New post from {post.author}
              {post.group ? ` in ${post.group}` : ""}
            </>
          ),
        }
      : {
          key: "post",
          icon: Users,
          href: "/community",
          action: "Go",
          srAction: "Community",
          text: (
            <>
              <b>Community</b> · Say hi to students from every Bright Path group
            </>
          ),
        },
  );
  // A nudge for brand-new students only (see profileNudge): their profile also opens from their picture in the menu
  if (showProfileNudge) {
    items.push({
      key: "profile",
      icon: UserRound,
      href: "/profile",
      action: "Open",
      srAction: "your profile",
      text: (
        <>
          <b>Your profile</b> · Build your avatar and tell your group about you
        </>
      ),
    });
  }
  if (progress) {
    items.push({
      key: "path",
      icon: Compass,
      href: "/my-path",
      action: "Open",
      srAction: "My Path",
      text: (
        <>
          <b>My Path</b> · {progress.done} of {progress.total} portfolio pieces done
        </>
      ),
    });
  }

  return (
    <section aria-labelledby="group-heading" className="rounded-lg border border-grey/40 border-t-[6px] border-t-teal bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="group-heading" className="font-display text-2xl font-black text-ink">
            {group ? "What’s New in Your Group" : "Your Group"}
          </h2>
          {group === undefined && (
            <p role="alert" className="mt-1 font-bold text-ink">
              Your group couldn&rsquo;t load right now. Please refresh the page in a minute.
            </p>
          )}
          {group === null && <p className="mt-1 text-ink">You&rsquo;ll be added to your group soon. Then its chat opens here.</p>}
          {group && (
            <p className="mt-1 text-ink">
              {group.name}
              {group.tier && ` · ${TIER_LABEL[group.tier as keyof typeof TIER_LABEL]}`}
              {mentor && (
                <>
                  {" · Your mentor: "}
                  <Link href={`/people/${mentor.id}`} className={link}>
                    {mentor.nickname || mentor.first_name} {mentor.last_name}
                  </Link>
                </>
              )}
            </p>
          )}
        </div>
        {group && (
          <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto">
            {group.students.length > 0 && (
              <ul aria-label="Some of your groupmates" className="flex">
                {group.students.map((g, i) => (
                  <li key={g.id} className={i > 0 ? "-ml-2" : undefined}>
                    <Link href={`/people/${g.id}`} className="block rounded-full border-2 border-white" title={g.name}>
                      <PersonPicture person={g} size="md" />
                      <span className="sr-only">{g.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href={`/messages/group/${group.id}`}
              className="inline-flex min-h-11 items-center whitespace-nowrap rounded bg-brand px-4 py-2 text-xl font-bold text-white hover:bg-ink"
            >
              Open Group Chat
            </Link>
          </div>
        )}
      </div>


      <HomeRows items={items} />
      {/* Also chat on (Dec 10, option 2A in red and white): app-style buttons */}
      {outside.length > 0 && (
        <div className="mt-4 border-t border-grey/30 pt-4">
          <p className="font-bold text-ink">Also chat on</p>
          <ul className="mt-2 flex flex-wrap gap-3">
            {outside.map((l) => (
              <li key={l.label}>
                <a
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-3 rounded-lg border border-grey/40 bg-white py-1.5 pl-1.5 pr-3 font-bold text-ink hover:bg-cream"
                >
                  <span aria-hidden="true" className="flex size-9 items-center justify-center rounded bg-brand text-white">
                    {l.kind === "slack" ? <Hash className="size-5" /> : <MessageCircle className="size-5" />}
                  </span>
                  {l.label}
                  <ExternalLink aria-hidden="true" className="size-4 text-ink/70" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
          <HelpNote className="mt-2">Example Youth Organization channels that Bright Path staff can see.</HelpNote>
        </div>
      )}
      {group?.moreGroups && (
        <p className="mt-2">
          <Link href="/my-programs" className={link + " inline-flex min-h-11 items-center"}>
            See all your groups
          </Link>
        </p>
      )}
    </section>
  );
}

/**
 * Their next item to tick on their group's plan: the soonest "each student does it"
 * item they haven't ticked and that isn't completed. null if there's none, or it can't load.
 */
async function nextPlanItem(profile: Profile, groupId: string): Promise<{ title: string; dueOn: string | null } | null> {
  const checklist = await getChecklist(profile, groupId).catch(() => null);
  if (!checklist || checklist.view !== "student") return null;
  const open = checklist.items.filter((i) => i.kind === "each" && !i.mine && !i.completed);
  const next = [...open].sort((a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999"))[0];
  return next ? { title: next.title, dueOn: next.dueOn } : null;
}
