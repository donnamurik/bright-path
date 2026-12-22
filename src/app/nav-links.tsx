"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  House,
  HouseHeart,
  KeyRound,
  Layers,
  Lightbulb,
  Compass,
  GraduationCap,
  MessageSquare,
  Newspaper,
  ShieldCheck,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { NavIcon, NavItem } from "@/lib/nav";
import { CountBadge } from "./count-badge";
import { useCommunitySeen } from "./community-seen";

/** The icon for each kind of menu item. Also used by the phone tab bar (tab-bar.tsx). */
export const ICONS: Record<NavIcon, LucideIcon> = {
  home: House,
  programs: Layers,
  schedule: CalendarDays,
  messages: MessageSquare,
  community: Users,
  profile: UserRound,
  resources: BookOpen,
  children: HouseHeart, // not two people, so it doesn't look like Community
  demo: KeyRound,
  news: Newspaper,
  review: ShieldCheck,
  projects: Lightbulb,
  path: Compass, // My Path
  students: GraduationCap, // My Students
};

/**
 * The item for the page you're on: the one whose address best matches the page
 * (so /admin/demo-accounts highlights "Demo Logins", not "Home").
 */
/**
 * The menu without the badges that hide on this page (the Community number on Community),
 * or once they have opened Community since the page loaded (communitySeen)
 */
export function withVisibleBadges(items: NavItem[], pathname: string, communitySeen = false): NavItem[] {
  return items.map((i) =>
    i.badge?.hideOn && (pathname.startsWith(i.badge.hideOn) || (communitySeen && i.badge.hideOn === "/community"))
      ? { ...i, badge: undefined }
      : i,
  );
}

export function currentItem(items: NavItem[], pathname: string): NavItem | undefined {
  return items
    .filter((i) => pathname === i.href || pathname.startsWith(i.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/**
 * The list of menu links, stacked vertically. Used by both the computer sidebar
 * and the phone slide-out menu. The page you're on is highlighted (cream, bold, red icon; the
 * Bright Path site's look) AND announced to screen readers (aria-current="page").
 * collapsed = icons only (the computer sidebar's Collapse button). The words stay
 * available to screen readers, and show as a tooltip on hover.
 */
export function NavLinks({
  items,
  onNavigate,
  collapsed = false,
}: {
  items: NavItem[];
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const pathname = usePathname();
  items = withVisibleBadges(items, pathname, useCommunitySeen());
  const current = currentItem(items, pathname);

  return (
    <ul className="grid gap-1">
      {items.map((item) => {
        const isCurrent = item === current;
        const Icon = ICONS[item.icon];
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={isCurrent ? "page" : undefined}
              title={collapsed ? item.label : undefined}
              className={
                "flex min-h-11 items-center gap-3 rounded-lg py-2 text-ink " +
                (collapsed ? "justify-center px-2 " : "px-3 ") +
                (isCurrent ? "bg-cream font-bold " + (collapsed ? "ring-2 ring-inset ring-brand" : "") : "hover:bg-cream")
              }
            >
              <span className="relative inline-flex shrink-0">
                <Icon aria-hidden="true" className={"size-5 " + (isCurrent ? "text-brand" : "text-ink/70")} />
                {/* Collapsed sidebar: the count sits on the icon */}
                {collapsed && item.badge && <CountBadge count={item.badge.count} urgent={item.badge.urgent} className="absolute -right-3 -top-2" />}
              </span>
              <span className={collapsed ? "sr-only" : undefined}>
                {item.label}
                {item.badge && <span className="sr-only"> ({item.badge.srText})</span>}
              </span>
              {!collapsed && item.badge && <CountBadge count={item.badge.count} urgent={item.badge.urgent} className="ml-auto" />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Parents on computers: a calm row of links across the header instead of the
 * sidebar. The page you're on is bold with a thick red underline, and announced
 * to screen readers (aria-current="page").
 */
export function NavRow({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  items = withVisibleBadges(items, pathname, useCommunitySeen());
  const current = currentItem(items, pathname);
  return (
    <ul className="flex flex-wrap items-center gap-1">
      {items.map((item) => {
        const isCurrent = item === current;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={isCurrent ? "page" : undefined}
              className={
                // Every link bold (Dec 6); the page you're on keeps the thick red underline
                "inline-flex min-h-11 items-center gap-2 rounded px-3 font-bold text-ink hover:bg-cream " +
                (isCurrent ? "underline decoration-brand decoration-[3px] underline-offset-8" : "")
              }
            >
              {item.label}
              {item.badge && <span className="sr-only"> ({item.badge.srText})</span>}
              {item.badge && <CountBadge count={item.badge.count} urgent={item.badge.urgent} />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
