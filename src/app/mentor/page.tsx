import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Lightbulb, MessageSquare, UserPlus, Users } from "lucide-react";
import { mentorCleared, requireRole } from "@/lib/roles";
import { ClearanceSteps, TrainingNotice } from "@/app/training-notice";
import { MentorReferralLine } from "@/app/mentor-referral";
import { getProgramLinks } from "@/lib/program-links";
import { MENTOR_KIND_LABEL, TIER_LABEL } from "@/lib/people-labels";
import { getMentees } from "@/lib/mentors";
import { getHomeGroup, getNewestPost, getNextSession } from "@/lib/student-home";
import { LoadingStatus } from "@/app/loading-status";
import { PersonPicture } from "@/app/person-picture";
import { AvatarStack, HomeGreeting, NextSessionCard, ProgressBar, SideCard, Tag, WhatsNewCard, type HomeItem } from "@/app/home-cards";
import { getSeasonProgress } from "@/lib/staff-home";
import { fieldColor } from "@/lib/field-colors";
import { throwIfTimedOut } from "@/lib/time-limits";
import { HelpNote } from "@/app/help-note";
import { getSeasonDays } from "@/lib/program-days";
import { getUpcomingHuddles, huddleDate } from "@/lib/huddles";
import { localDay } from "@/lib/local-time";

export const metadata: Metadata = { title: "My Page · Bright Path" };

/**
 * Mentors' home page (uniform home pages): the student home's
 * layout. "Hi, [name]!", the next session beside a white My Students card (Dec 9: their group's
 * tags, their students' big pictures, then This Season), then What's New in
 * Your Group: the group chat (with the students' pictures), the team project's progress, the newest
 * Community post, and sharing the mentor application. Until both clearance steps are done, only
 * the clearance notice and the application (no students).
 * Only mentors can see it.
 */
export default function MentorHomePage() {
  return (
    <main id="main" className="mx-auto max-w-5xl px-4 py-10">
      <Suspense fallback={<LoadingStatus />}>
        <MentorHome />
      </Suspense>
    </main>
  );
}

async function MentorHome() {
  const { profile } = await requireRole("mentor");
  // The mentor application link (set by admins). It involves no students, so it shows
  // during training too. Started now, so it loads alongside the rest
  const linksLoading = getProgramLinks();
  const greeting = (
    <HomeGreeting label={profile.mentor_kind ? MENTOR_KIND_LABEL[profile.mentor_kind] : "Mentor"} name={profile.nickname || profile.first_name} />
  );
  // No students or groups until both clearance steps are done
  if (!mentorCleared(profile)) {
    const links = await linksLoading;
    throwIfTimedOut();
    return (
      <>
        {greeting}
        <TrainingNotice />
        <ClearanceSteps profile={profile} />
        {/* Sharing a public application involves no students, so it shows during training too */}
        <MentorReferralLine href={links.mentor_apply} />
      </>
    );
  }
  const today = localDay(new Date());
  const [mentees, links, next, group, post, season, saturdays, huddles] = await Promise.all([
    getMentees(profile.id),
    linksLoading,
    getNextSession(profile),
    getHomeGroup(profile),
    getNewestPost(profile),
    getSeasonProgress(),
    getSeasonDays(today).catch(() => []), // the note is left out if it can't load
    getUpcomingHuddles(profile, today).catch(() => []),
  ]);
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content

  const items: HomeItem[] = [];
  if (group) {
    items.push({
      key: "chat",
      icon: MessageSquare,
      href: `/messages/group/${group.id}`,
      action: "Open",
      srAction: "your group chat",
      visual: <AvatarStack people={group.students} />,
      text: (
        <>
          <b>Group chat</b> ·{" "}
          {group.newMessages > 0 ? `${group.newMessages} new ${group.newMessages === 1 ? "message" : "messages"}` : "No new messages"}
        </>
      ),
    });
    if (group.project) {
      items.push({
        key: "project",
        icon: Lightbulb,
        href: `/projects/${group.project.id}`,
        action: "Open",
        srAction: "the team project",
        visual: group.project.total > 0 ? <ProgressBar done={group.project.done} total={group.project.total} label={`${group.project.done} of ${group.project.total} steps`} /> : undefined,
        text: (
          <>
            <b>Team project</b> · {group.project.title}
          </>
        ),
      });
    }
  }
  if (post) {
    items.push({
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
    });
  }
  if (links.mentor_apply) {
    items.push({
      key: "apply",
      icon: UserPlus,
      href: links.mentor_apply,
      external: true,
      action: "Share",
      srAction: "the mentor application",
      text: (
        <>
          <b>Know a great mentor?</b> Share the application with a professional or college student
        </>
      ),
    });
  }
  const facilitators = group?.facilitators.map((f) => f.first_name).join(" and ");

  // Mentors start at Session 2 (Dec 15): Kickoff is the students' day,
  // and the commitment is at least 4 of the Saturdays after it
  // Kickoff is found by name, not by position, in case its details were never filled in (code review)
  const mentorDays = saturdays.filter((d) => !/^kickoff/i.test(d.theme ?? ""));
  const lastDay = mentorDays[mentorDays.length - 1]?.day;
  // Shown until the Celebration has passed
  const showSeason = lastDay !== undefined && lastDay >= today;
  const nextHuddle = huddles[0];

  return (
    <>
      {greeting}
      {showSeason && (
        <HelpNote className="mt-4">
          Mentor Saturdays run from Session 2 on <time dateTime={mentorDays[0].day}>{huddleDate(mentorDays[0].day)}</time> to the
          Celebration on <time dateTime={mentorDays[mentorDays.length - 1].day}>{huddleDate(mentorDays[mentorDays.length - 1].day)}</time>.
          Kickoff is the students&rsquo; first day, so mentors start at Session 2.
          {mentorDays.length >= 4 && <> Please come to at least 4 of these {mentorDays.length} Saturdays.</>}
          {nextHuddle && (
            <>
              {" "}
              Next huddle: <time dateTime={nextHuddle.day}>{huddleDate(nextHuddle.day)}</time>, {nextHuddle.times[0].time}, virtual (
              <Link href="/schedule" className="font-bold text-ink underline decoration-brand decoration-2 underline-offset-4">
                see the Schedule
              </Link>
              ).
            </>
          )}
        </HelpNote>
      )}
      <div className="mt-6 grid gap-6 md:grid-cols-[3fr_2fr]">
        <NextSessionCard next={next} />
        <SideCard
          id="students-heading"
          title="My Students"
          edge="border-t-teal"
          season={season}
          intro={
            group && (
              <p className="mt-3 flex flex-wrap gap-2">
                <Tag dot={fieldColor(group.field).dot}>{group.name}</Tag>
                {group.tier && <Tag>{TIER_LABEL[group.tier as keyof typeof TIER_LABEL]}</Tag>}
              </p>
            )
          }
        >
          {mentees.length === 0 ? (
            <p className="text-lg">You haven&rsquo;t been paired with any students yet. A program admin will pair you.</p>
          ) : (
            <ul className="flex flex-wrap justify-around gap-4">
              {mentees.map((s) => (
                <li key={s.id}>
                  <Link href={`/people/${s.id}`} className="flex flex-col items-center gap-2 rounded-lg p-1 text-center hover:bg-cream">
                    <PersonPicture person={s} size="lg" />
                    <span className="text-lg font-bold text-ink underline decoration-brand decoration-2 underline-offset-4">
                      {s.nickname || s.first_name} {s.last_name}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SideCard>
      </div>
      <div className="mt-6">
        <WhatsNewCard
          id="whats-new-heading"
          title={group ? "What’s New in Your Group" : "What’s New"}
          subtitle={
            group
              ? `${group.name}${facilitators ? ` · with ${facilitators}, the facilitator${group.facilitators.length > 1 ? "s" : ""}` : ""}`
              : group === null
                ? "You’ll be added to a group soon. Then its chat opens here."
                : undefined
          }
          button={group ? { href: `/messages/group/${group.id}`, label: "Open Group Chat" } : undefined}
          items={items}
        >
          {group === undefined && <GroupLoadError />}
        </WhatsNewCard>
      </div>
    </>
  );
}

/** The group couldn't load (not "no group"): say so, as the student home does */
function GroupLoadError() {
  return (
    <p role="alert" className="mt-2 font-bold text-ink">
      Your group couldn&rsquo;t load right now. Please refresh the page in a minute.
    </p>
  );
}
