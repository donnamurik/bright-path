import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Lightbulb, Mail, MessageSquare, Users } from "lucide-react";
import { getMyGroups } from "@/lib/groups";
import { requireRole } from "@/lib/roles";
import { TIER_LABEL } from "@/lib/people-labels";
import { getHomeGroup, getNewestPost, getNextSession } from "@/lib/student-home";
import { getGroupStudents, getNewestSentNotice, getSeasonProgress } from "@/lib/staff-home";
import { fieldColor } from "@/lib/field-colors";
import { throwIfTimedOut } from "@/lib/time-limits";
import { LoadingStatus } from "@/app/loading-status";
import { AvatarStack, HomeGreeting, NextSessionCard, ProgressBar, SideCard, Tag, WhatsNewCard, type HomeItem } from "@/app/home-cards";

export const metadata: Metadata = { title: "My Page · Bright Path" };

/**
 * Facilitators' home page (uniform home pages): the student
 * home's layout. "Hi, [name]!", the next session beside a white My Groups card (Dec 9: each group
 * with its career color, grade and a few students' pictures, then This Season), then What's New
 * in Your Groups: new chat messages (with the students' pictures), the group project's progress, the
 * newest message to parents with "Seen by", and the newest Community post. Each part is left out
 * if it isn't there or can't load. Only facilitators can see it.
 */
export default function FacilitatorHomePage() {
  return (
    <main id="main" className="mx-auto max-w-5xl px-4 py-10">
      <Suspense fallback={<LoadingStatus />}>
        <FacilitatorHome />
      </Suspense>
    </main>
  );
}

async function FacilitatorHome() {
  const { profile } = await requireRole("instructor");
  const [groups, next, group, notice, post, season] = await Promise.all([
    getMyGroups(profile),
    getNextSession(profile),
    getHomeGroup(profile),
    getNewestSentNotice(profile),
    getNewestPost(profile),
    getSeasonProgress(),
  ]);
  const students = groups ? await getGroupStudents(profile, groups.map((g) => g.id)) : new Map();
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content

  const items: HomeItem[] = [];
  if (group) {
    items.push({
      key: "chat",
      icon: MessageSquare,
      href: `/messages/group/${group.id}`,
      action: "Open",
      srAction: `the ${group.name} chat`,
      visual: <AvatarStack people={group.students} />,
      text: (
        <>
          <b>{group.name} chat</b> ·{" "}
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
  if (notice) {
    items.push({
      key: "parents",
      icon: Mail,
      href: "/messages/parents/sent",
      action: "See",
      srAction: "your messages to parents",
      visual: notice.total > 0 ? <ProgressBar done={notice.seen} total={notice.total} label={`Seen by ${notice.seen} of ${notice.total}`} /> : undefined,
      text: (
        <>
          <b>Message to parents</b> · {notice.title}
        </>
      ),
    });
  }
  items.push({
    key: "post",
    icon: Users,
    href: "/community",
    action: post ? "See" : "Go",
    srAction: "Community",
    text: post ? (
      <>
        <b>Community</b> · New post from {post.author}
        {post.group ? ` in ${post.group}` : ""}
      </>
    ) : (
      <>
        <b>Community</b> · Cheer on students from every Bright Path group
      </>
    ),
  });

  return (
    <>
      <HomeGreeting label="Facilitator" name={profile.nickname || profile.first_name} />
      <div className="mt-6 grid gap-6 md:grid-cols-[3fr_2fr]">
        <NextSessionCard next={next} />
        <SideCard id="groups-heading" title="My Groups" edge="border-t-orchid" season={season}>
          {groups === null ? (
            <p role="alert" className="font-bold">
              Your groups couldn&rsquo;t load right now. Please refresh the page in a minute.
            </p>
          ) : groups.length === 0 ? (
            <p className="text-lg">You&rsquo;re not assigned to a group yet. An admin will add you.</p>
          ) : (
            <ul className="grid gap-3">
              {groups.map((g) => (
                <li key={g.id}>
                  <Link
                    href={`/my-programs/${g.id}`}
                    className={`flex items-center justify-between gap-3 rounded-lg border border-l-8 border-grey/40 ${fieldColor(g.field).left} p-4 hover:bg-cream`}
                  >
                    <span className="min-w-0">
                      <span className="block font-display text-xl font-black underline decoration-brand decoration-2 underline-offset-4">{g.name}</span>
                      {g.tier && (
                        <span className="mt-2 inline-block text-sm">
                          <Tag>{TIER_LABEL[g.tier as keyof typeof TIER_LABEL]}</Tag>
                        </span>
                      )}
                    </span>
                    <AvatarStack people={students.get(g.id) ?? []} size="md" />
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
          title="What’s New in Your Groups"
          subtitle={group ? `${group.name}: the chat, project and families you look after` : "The chats, projects and families you look after"}
          button={group ? { href: `/messages/group/${group.id}`, label: "Open Group Chat" } : undefined}
          items={items}
        >
          {group === undefined && (
            <p role="alert" className="mt-2 font-bold text-ink">
              Your groups couldn&rsquo;t load right now. Please refresh the page in a minute.
            </p>
          )}
        </WhatsNewCard>
      </div>
    </>
  );
}
