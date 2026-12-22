import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Award, HouseHeart, Newspaper, Users } from "lucide-react";
import { getCurrentProfile, requireRole } from "@/lib/roles";
import { unseenNoticeCount, noticesForParent } from "@/lib/parent-notices";
import { getNewestPost, getNextSession } from "@/lib/student-home";
import { getFirstChild, getNewestNews, getSeasonProgress } from "@/lib/staff-home";
import { getProgramLinks } from "@/lib/program-links";
import { getProfileBadges } from "@/lib/badges";
import { KIND_DOT, KIND_LABEL } from "@/lib/news-kinds";
import { throwIfTimedOut } from "@/lib/time-limits";
import { LoadingStatus } from "@/app/loading-status";
import { NoticeReactions } from "@/app/messages/notice-reactions";
import { HomeGreeting, link, NextSessionCard, SideCard, WhatsNewCard, type HomeItem } from "@/app/home-cards";

export const metadata: Metadata = { title: "My Page · Bright Path" };

/**
 * Parents' home page (uniform home pages): the student home's
 * layout. "Welcome, [name]!", their child's next session (with RSVP and rides on the sign-up system)
 * beside a white From the Bright Path Team card (option A: the newest
 * message and This Season, in place of the black card), then What's New: My Children
 * first (Dec 10), then their newest badge (only if they show their badges, the same rule as their
 * profile), the newest Community post and the newest News post. Parents never see
 * projects or group chats. Only parents can see it.
 */
export default function ParentHomePage() {
  return (
    <main id="main" className="mx-auto max-w-5xl px-4 py-10">
      <Suspense fallback={<LoadingStatus />}>
        <ParentHome />
      </Suspense>
    </main>
  );
}

async function ParentHome() {
  const { profile } = await requireRole("parent");
  const [me, unseen, notices, child, next, post, news, links, season] = await Promise.all([
    getCurrentProfile(),
    unseenNoticeCount(profile.id),
    noticesForParent(profile.id, { markSeen: false }).catch(() => null),
    getFirstChild(profile.id),
    getNextSession(profile),
    getNewestPost(profile),
    getNewestNews(profile),
    getProgramLinks(),
    getSeasonProgress(),
  ]);
  // One child: their newest badge. Several: no single child's news here (My Children)
  const badges = child && child.children === 1 ? await getProfileBadges(child.id, !!me?.viewingAs) : [];
  throwIfTimedOut(); // a slow database shows "taking longer than usual", not empty content

  const childName = child ? child.nickname || child.first_name : null;
  const onlyChild = child && child.children === 1;
  const newest = [...badges].sort((a, b) => b.day.localeCompare(a.day))[0];

  const items: HomeItem[] = [];
  // My Children first (Dec 10): sessions, badges, group and messages, one tab per child
  if (child) {
    items.push({
      key: "children",
      icon: HouseHeart, // the same icon as My Child in the menu
      href: "/my-child",
      action: "Open",
      srAction: child.children > 1 ? "My Children" : "My Child",
      text: (
        <>
          <b>{child.children > 1 ? "My Children" : "My Child"}</b> · {onlyChild ? `${childName}’s` : "Each child’s"} sessions, badges and group
        </>
      ),
    });
  }
  if (onlyChild && newest) {
    items.push({
      key: "badge",
      icon: Award,
      href: `/people/${child.id}`,
      action: "See",
      srAction: `${childName}'s badges`,
      visual: newest.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={newest.image} alt="" width={44} height={44} className="size-11 rounded-full" />
      ) : undefined,
      text: (
        <>
          <b>{childName} earned a badge</b> · {newest.skill}
        </>
      ),
    });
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
  if (news) {
    items.push({
      key: "news",
      icon: Newspaper,
      href: "/news",
      action: "Read",
      srAction: "News",
      visual: (
        <span className="hidden items-center gap-1.5 rounded border border-grey/40 bg-cream px-2.5 py-1 text-sm text-ink sm:inline-flex">
          <span aria-hidden="true" className={`size-2 rounded-full ${KIND_DOT[news.kind]}`} />
          {KIND_LABEL[news.kind].one}
        </span>
      ),
      text: (
        <>
          <b>News</b> · {news.title}
        </>
      ),
    });
  }

  return (
    <>
      <HomeGreeting label="Your family" hi="Welcome" name={profile.nickname || profile.first_name} />
      <div className="mt-6 grid gap-6 md:grid-cols-[3fr_2fr]">
        <NextSessionCard
          next={next}
          heading={onlyChild && childName ? `${childName}’s Next Session` : undefined}
          scheduleLink={false}
          extra={
            links.signup ? (
              <p>
                <a href={links.signup} target="_blank" rel="noopener noreferrer" className={link + " inline-flex min-h-11 items-center"}>
                  RSVP and rides on the sign-up system
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </p>
            ) : undefined
          }
        />
        <SideCard
          id="team-heading"
          title="From the Bright Path Team"
          edge="border-t-magenta"
          season={season}
          intro={
            unseen > 0 ? (
              <p className="mt-1 text-sm font-bold">{unseen === 1 ? "1 new message" : `${unseen} new messages`}</p>
            ) : undefined
          }
        >
          <div>
            {notices === null ? (
              <p role="alert" className="font-bold">
                Messages couldn&rsquo;t load right now. Please refresh the page in a minute.
              </p>
            ) : notices[0] ? (
              <>
                <p className="font-display text-xl font-black">{notices[0].title}</p>
                <p className="mt-1 text-sm">From {notices[0].senderName}</p>
                <NoticeReactions key={notices[0].reaction ?? "none"} noticeId={notices[0].id} title={notices[0].title} reaction={notices[0].reaction} readOnly={!!me?.viewingAs} />
              </>
            ) : unseen === 0 ? (
              <p>You&rsquo;re all caught up.</p>
            ) : null}
            <p className="mt-2">
              <Link href="/messages" className={link + " inline-flex min-h-11 items-center"}>
                Open Messages
              </Link>
            </p>
          </div>
        </SideCard>
      </div>
      <div className="mt-6">
        <WhatsNewCard
          id="whats-new-heading"
          title={childName && onlyChild ? `What’s New for ${childName}` : "What’s New"}
          subtitle="Shared by the Bright Path team, and by your child when they choose to"
          button={onlyChild ? { href: `/people/${child.id}`, label: `See ${childName}’s Profile` } : undefined}
          items={items}
        >
          {items.length === 0 && <p className="mt-3 text-ink">Nothing new right now. Check back after the next Bright Path Saturday.</p>}
        </WhatsNewCard>
      </div>
    </>
  );
}
