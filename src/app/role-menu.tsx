import { cache } from "react";
import { linkButton } from "@/app/ui-styles";
import { cookies, headers } from "next/headers";
import { supabase as adminDb } from "@/lib/clients";
import { getCurrentProfileOrHide, type Profile } from "@/lib/roles";
import { childLabel, MENU, SIDEBAR_COOKIE, TABS, type NavItem } from "@/lib/nav";
import { getReviewCounts } from "@/lib/review";
import { unseenNoticeCount } from "@/lib/parent-notices";
import { newCommunityPostCount } from "@/lib/community";
import { PATH_HEADER } from "@/lib/community-rules-text";
import { MobileMenu } from "./mobile-menu";
import { Sidebar } from "./sidebar";
import { TabBar } from "./tab-bar";
import { NavRow } from "./nav-links";
import { accountMenuProps } from "./account-nav";
import { logout } from "./login/actions";

/**
 * Looks up who's logged in and shows their role's menu.
 * Nobody logged in (or no profile linked yet) → no menu.
 * (Who's logged in is looked up once per page, however many places ask.)
 */

/** How many children are linked to this parent (looked up once per page). */
const countChildren = cache(async (parentId: string): Promise<number> => {
  const { count } = await adminDb
    .from("guardian_links")
    .select("student_id", { count: "exact", head: true })
    .eq("parent_id", parentId);
  return count ?? 0;
});

/**
 * Each role's menu, adjusted for this person:
 *  - a parent with more than one child sees "My Children" instead of "My Child" (decided Nov 8)
 *  - an admin sees how many items are waiting on Review (decided Nov 18). Not while using
 *    "View as": then the profile is the demo person's, who isn't an admin.
 *  - a parent sees how many messages from the Bright Path team they haven't read yet on Messages
 *   , the same black number as Review. Not on the Messages page itself,
 *    where opening it marks them read.
 */
async function worded(profile: Profile, items: NavItem[]): Promise<NavItem[]> {
  return withCommunityCount(profile, await wordedForRole(profile, items));
}

/**
 * A quiet number on Community for posts that arrived since they last
 * opened it. Never on the Community page itself (opening it resets the number), never an alert.
 */
async function withCommunityCount(profile: Profile, items: NavItem[]): Promise<NavItem[]> {
  if (profile.role === "admin" || (await headers()).get(PATH_HEADER) === "/community") return items;
  const count = await communityCount(profile);
  if (count === 0) return items;
  return items.map((item) =>
    item.href === "/community" && !item.badge
      ? { ...item, badge: { count, srText: `${count} new ${count === 1 ? "post" : "posts"}`, hideOn: "/community" } }
      : item,
  );
}

/** The new-post count, looked up once per page (the sidebar, phone menu and tab bar all ask) */
const communityCount = cache((profile: Profile) => newCommunityPostCount(profile));

async function wordedForRole(profile: Profile, items: NavItem[]): Promise<NavItem[]> {
  if (profile.role === "admin") {
    const { total, safety } = await getReviewCounts();
    if (total === 0) return items;
    // A safety report waiting: a red ring on the badge, and screen readers hear it too
    const srText = safety > 0 ? `${total} to review, ${safety} about safety` : `${total} to review`;
    return items.map((item) =>
      item.href === "/admin/review" ? { ...item, badge: { count: total, srText, urgent: safety > 0 } } : item,
    );
  }
  if (profile.role !== "parent") return items;
  const onMessages = (await headers()).get(PATH_HEADER) === "/messages";
  const [children, unseen] = await Promise.all([
    countChildren(profile.id),
    onMessages ? Promise.resolve(0) : unseenNoticeCount(profile.id),
  ]);
  const label = childLabel(children);
  return items.map((item) => {
    if (item.href === "/my-child") return { ...item, label };
    if (item.href === "/messages" && unseen > 0) return { ...item, badge: { count: unseen, srText: `${unseen} new` } };
    return item;
  });
}

/** Phones: the ☰ button in the header. */
export async function RoleMobileMenu() {
  const me = await getCurrentProfileOrHide();
  if (!me?.profile) return null;
  return <MobileMenu items={await worded(me.profile, MENU[me.profile.role])} email={me.user.email} />;
}

/**
 * Computers: the sidebar on the left, with the logo and the account button. It can
 * collapse to icons only. Parents get a calmer row of links in the header instead
 * (RoleTopNav).
 */
export async function RoleSidebar() {
  const me = await getCurrentProfileOrHide();
  if (!me?.profile || me.profile.role === "parent") return null;
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";
  return (
    <Sidebar
      items={await worded(me.profile, MENU[me.profile.role])}
      initialCollapsed={collapsed}
      account={accountMenuProps(me)}
    />
  );
}

/** Computers, parents only: the menu as a row of links in the header. */
export async function RoleTopNav() {
  const me = await getCurrentProfileOrHide();
  if (me?.profile?.role !== "parent") return null;
  return (
    <div className="hidden items-center gap-2 md:flex">
      <nav aria-label="Main">
        <NavRow items={await worded(me.profile, MENU.parent)} />
      </nav>
      {/* Log out stays easy to find on shared computers (NN/g guideline #13) */}
      <form action={logout}>
        {/* A secondary action, so a red-underlined link (Dec 14, Buttons option C) */}
        <button type="submit" className={linkButton}>
          Log out
        </button>
      </form>
    </div>
  );
}

/**
 * Whether the page header shows on computers: yes when logged out and for parents
 * (their menu is in it); no for everyone else, whose logo and account button are in the sidebar.
 * Phones always show the header.
 */
export async function headerHiddenOnComputers(): Promise<boolean> {
  const me = await getCurrentProfileOrHide();
  return !!me?.profile && me.profile.role !== "parent";
}

/** Phones: the tab bar at the bottom, for every role. */
export async function RoleTabBar() {
  const me = await getCurrentProfileOrHide();
  if (!me?.profile) return null;
  return <TabBar items={await worded(me.profile, TABS[me.profile.role])} />;
}
