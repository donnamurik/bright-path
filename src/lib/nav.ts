import type { Role } from "@/lib/roles";

/** The icon shown next to each menu item (see ICONS in src/app/nav-links.tsx). */
export type NavIcon =
  | "students"
  | "home"
  | "programs"
  | "schedule"
  | "messages"
  | "community"
  | "profile"
  | "resources"
  | "children"
  | "demo"
  | "news"
  | "review"
  | "projects"
  | "path";

export type NavItem = {
  label: string;
  href: string;
  icon: NavIcon;
  /**
   * A count shown on the item, such as how many items are waiting on Review (admins only,
   * filled in on the server by src/app/role-menu.tsx). srText is what screen readers hear
   * after the label, in brackets: "Review (3 to review)". urgent adds a red ring (a safety
   * report is waiting), and srText then says so too.
   */
  /** hideOn: not shown on this page and the ones under it (the Community number) */
  badge?: { count: number; srText: string; urgent?: boolean; hideOn?: string };
};

/**
 * The cookie that remembers whether the computer sidebar is collapsed.
 * Set in the browser by src/app/sidebar.tsx, read on the server by src/app/role-menu.tsx.
 * (It lives here, not in sidebar.tsx, because the server can't read plain values from
 * a "use client" file.)
 */
export const SIDEBAR_COOKIE = "sidebar";

// The menu items every role shares, so each role's menu uses the same order (decided Nov 23):
// Home, News, Schedule, My Groups, Projects, Community, Messages, Resources, then
// the role's own items (My Path for students; My Child for parents; Review for admins). Each role sees
// only its items.
const HOME_ITEM = (href: string): NavItem => ({ label: "Home", href, icon: "home" });
const NEWS: NavItem = { label: "News", href: "/news", icon: "news" };
const SCHEDULE: NavItem = { label: "Schedule", href: "/schedule", icon: "schedule" };
const MY_GROUPS: NavItem = { label: "My Groups", href: "/my-programs", icon: "programs" };
const PROJECTS: NavItem = { label: "Projects", href: "/projects", icon: "projects" };
const COMMUNITY: NavItem = { label: "Community", href: "/community", icon: "community" };
const MESSAGES: NavItem = { label: "Messages", href: "/messages", icon: "messages" };
const RESOURCES: NavItem = { label: "Resources", href: "/resources", icon: "resources" };
const MY_STUDENTS: NavItem = { label: "My Students", href: "/my-students", icon: "students" };
// Our Promises is in everyone's account menu, next to Community rules, not here
// (Nov 28, src/app/account-menu.tsx)

/**
 * The menu each role sees: a sidebar on computers, a ☰ slide-out menu on phones.
 * With an icon next to each item.
 * Pages not built yet show a "Coming soon" page until their card is done.
 * To add, rename or reorder an item, change it here.
 * (Announcements are sent from Messages, so there's no separate "Send announcements" item.)
 * My profile is in the account menu at the top right for every role (decided Nov 9).
 */
export const MENU: Record<Role, NavItem[]> = {
  // My Path is the students' own item: private to each student
  student: [HOME_ITEM("/student"), NEWS, SCHEDULE, MY_GROUPS, PROJECTS, COMMUNITY, MESSAGES, RESOURCES, { label: "My Path", href: "/my-path", icon: "path" }],
  parent: [HOME_ITEM("/parent"), NEWS, COMMUNITY, MESSAGES, RESOURCES, { label: "My Child", href: "/my-child", icon: "children" }],
  // My Students: the students in their groups, with each student's direction
  instructor: [HOME_ITEM("/facilitator"), NEWS, SCHEDULE, MY_GROUPS, PROJECTS, COMMUNITY, MESSAGES, RESOURCES, MY_STUDENTS],
  mentor: [HOME_ITEM("/mentor"), NEWS, SCHEDULE, MY_GROUPS, PROJECTS, COMMUNITY, MESSAGES, RESOURCES],
  admin: [
    HOME_ITEM("/admin"),
    NEWS,
    SCHEDULE,
    // Admins can open and edit every Bright Path group
    { ...MY_GROUPS, label: "Groups" },
    // Every group's project, with a filter by career field
    PROJECTS,
    COMMUNITY,
    MESSAGES,
    RESOURCES,
    // Every student, with their stage, career choices and interests: the interests report
    MY_STUDENTS,
    // Review keeps its place in the menu for its count of items waiting. Admins add, move or
    // cancel sessions on the Schedule; People and Demo Logins are in the admin home page's
    // Tools list (decided Nov 24, a shorter menu)
    { label: "Review", href: "/admin/review", icon: "review" },
  ],
};

/** The three tabs every role has, always first and in this order (decided Nov 12). */
const SHARED_TABS = (home: string): NavItem[] => [
  { label: "Home", href: home, icon: "home" },
  { label: "Community", href: "/community", icon: "community" },
  { label: "Messages", href: "/messages", icon: "messages" },
];

/**
 * The bottom tab bar on phones (every role from Nov 12), so the app feels like
 * the apps the students already use and looks the same for every role:
 *   Student, mentor, facilitator:  Home | Community | Projects | Messages
 *   Parent:                        Home | Community | Messages | My Child (or My Children)
 *   Admin:                         Home | Community | Messages | Review
 * My profile stays in the avatar menu at the top right, and the ☰ menu still has everything.
 * Keep it to 5 tabs at most.
 * Projects is each group's project (built Nov 23).
 */
const withProjects = (home: string): NavItem[] => {
  const [homeTab, community, messages] = SHARED_TABS(home);
  return [homeTab, community, { label: "Projects", href: "/projects", icon: "projects" }, messages];
};

export const TABS: Record<Role, NavItem[]> = {
  student: withProjects("/student"),
  mentor: withProjects("/mentor"),
  instructor: withProjects("/facilitator"), // facilitators' own home page (decided Nov 23)
  // "My Child" becomes "My Children" for a parent with more than one (src/app/role-menu.tsx)
  parent: [...SHARED_TABS("/parent"), { label: "My Child", href: "/my-child", icon: "children" }],
  // Posts and messages held by automatic moderation, reports and safety alerts
  admin: [...SHARED_TABS("/admin"), { label: "Review", href: "/admin/review", icon: "review" }],
};

/** The parent's "My Child" item, worded for how many children are linked to them. */
export function childLabel(childCount: number): string {
  return childCount > 1 ? "My Children" : "My Child";
}
