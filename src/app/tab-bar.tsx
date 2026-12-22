"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "@/lib/nav";
import { currentItem, ICONS, withVisibleBadges } from "./nav-links";
import { CountBadge } from "./count-badge";
import { useCommunitySeen } from "./community-seen";

/**
 * Phones only: the tab bar fixed to the bottom of the screen, like the apps
 * the students already use. The tabs come from TABS in src/lib/nav.ts; the ☰ menu keeps
 * everything else.
 *  - Each tab has an icon AND a word, and is at least 56px tall (easy to tap)
 *  - The tab you're on has a red bar and red icon, and is announced to screen readers
 *    (aria-current="page")
 *  - An empty space the same height sits at the end of the page, so the bar never
 *    covers the last thing on it
 */
export function TabBar({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  items = withVisibleBadges(items, pathname, useCommunitySeen());
  const current = currentItem(items, pathname);

  return (
    <>
      <div aria-hidden="true" className="h-16 md:hidden" />
      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-grey/30 bg-white md:hidden"
      >
        <ul className="flex">
          {items.map((item) => {
            const isCurrent = item === current;
            const Icon = ICONS[item.icon];
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={isCurrent ? "page" : undefined}
                  className={
                    "flex h-16 flex-col items-center justify-center gap-1 border-t-4 px-1 text-xs font-bold text-ink " +
                    (isCurrent ? "border-brand" : "border-transparent hover:bg-cream")
                  }
                >
                  <span className="relative inline-flex shrink-0">
                    <Icon aria-hidden="true" className={"size-6 " + (isCurrent ? "text-brand" : "text-ink/70")} />
                    {item.badge && <CountBadge count={item.badge.count} urgent={item.badge.urgent} className="absolute -right-3 -top-2" />}
                  </span>
                  <span>
                    {item.label}
                    {item.badge && <span className="sr-only"> ({item.badge.srText})</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
