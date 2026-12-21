"use client";

import { useState } from "react";
import Link from "next/link";
import { LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { SIDEBAR_COOKIE, type NavItem } from "@/lib/nav";
import { logout } from "./login/actions";
import { NavLinks } from "./nav-links";
import { AccountMenu, type AccountMenuProps } from "./account-menu";
import { BrandMark } from "./brand-mark";
import { Wordmark } from "./wordmark";

const bottomButton =
  "flex min-h-11 w-full items-center gap-3 rounded py-2 font-bold text-ink hover:bg-cream ";

/**
 * Computers only: the menu on the left (the Bright Path site's look, with
 * a collapse button). At the top, the Bright Path mark and "Bright Path"
 * over a solid brand-color line; then the role's menu; at the bottom, the
 * account button (it opens upward: profile, settings, View as, Log out), Log out and Collapse.
 * Collapse shrinks it to icons only, saved in a cookie so the next page opens the same way.
 * The page header is hidden on computers when this shows (layout.tsx).
 */
export function Sidebar({
  items,
  initialCollapsed,
  account,
}: {
  items: NavItem[];
  initialCollapsed: boolean;
  account: Omit<AccountMenuProps, "panelId" | "placement" | "compact" | "compactOnPhones"> | null;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
  }

  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside className={"hidden shrink-0 border-r border-grey/30 bg-white md:block " + (collapsed ? "w-20" : "w-64")}>
      {/* Stays in view while the page scrolls */}
      <div className="sticky top-0 flex h-screen flex-col">
        <Link
          href="/"
          className={"flex items-center gap-3 border-b-4 border-brand py-4 " + (collapsed ? "justify-center px-2" : "px-4")}
        >
          <BrandMark size={40} decorative />
          <Wordmark className={collapsed ? "sr-only" : "text-2xl"} />
        </Link>
        <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto p-3">
          <NavLinks items={items} collapsed={collapsed} />
        </nav>
        <div className="grid gap-1 border-t border-grey/30 p-3">
          {account && <AccountMenu {...account} panelId="account-panel-sidebar" placement="up" compact={collapsed} />}
          {/* Log out is easy to find (NN/g guideline #13): teens often share computers */}
          <form action={logout}>
            <button
              type="submit"
              title={collapsed ? "Log out" : undefined}
              className={bottomButton + (collapsed ? "justify-center px-2" : "px-3")}
            >
              <LogOut aria-hidden="true" className="size-5 shrink-0 text-ink/70" />
              <span className={collapsed ? "sr-only" : undefined}>Log out</span>
            </button>
          </form>
          <button
            type="button"
            onClick={toggle}
            title={collapsed ? "Expand menu" : undefined}
            className={bottomButton + (collapsed ? "justify-center px-2" : "px-3")}
          >
            <ToggleIcon aria-hidden="true" className="size-5 shrink-0 text-ink/70" />
            <span className={collapsed ? "sr-only" : undefined}>{collapsed ? "Expand menu" : "Collapse menu"}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
