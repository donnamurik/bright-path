import { Suspense } from "react";
import Link from "next/link";
import { AccountNav } from "./account-nav";
import { BrandMark } from "./brand-mark";
import { Wordmark } from "./wordmark";
import { headerHiddenOnComputers, RoleMobileMenu, RoleTopNav } from "./role-menu";

/**
 * The header: the Bright Path mark and "Bright Path" over a
 * solid brand-color line, and the account button or "Log in". Phones always show it (with the ☰ menu).
 * On computers it shows only for parents (their menu is a row in it) and logged-out visitors;
 * everyone else has the logo and account button in the sidebar.
 */
export async function SiteHeader() {
  const hideOnComputers = await headerHiddenOnComputers();
  return (
    <header className={"sticky top-0 z-30 border-b-4 border-brand bg-white " + (hideOnComputers ? "md:hidden" : "")}>
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-2">
        <div className="flex items-center gap-3">
          {/* Phones only: the ☰ menu button */}
          <Suspense fallback={null}>
            <RoleMobileMenu />
          </Suspense>
          {/* The logo; links to the home page */}
          <Link href="/" className="flex items-center gap-3 rounded">
            <BrandMark decorative />
            <Wordmark className="text-2xl" />
          </Link>
          <Suspense fallback={null}>
            <RoleTopNav />
          </Suspense>
        </div>

        <nav aria-label="Account" className="flex items-center gap-3 text-sm">
          {/* Checking who's logged in happens per visit, so it loads in its own slot */}
          <Suspense fallback={null}>
            <AccountNav />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}
