import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Poppins } from "next/font/google";
import { IdleLogoutForLoggedIn } from "./account-nav";
import { HeaderShell } from "./header-shell";
import { HelpFooter } from "./help-footer";
import { RoleSidebar, RoleTabBar } from "./role-menu";
import { SiteHeader } from "./site-header";
import { ViewAsBanner } from "./view-as-banner";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["600", "700", "800", "900"], // 900 for headlines, 700 italic for quotes
  style: ["normal", "italic"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Bright Path · Example Youth Organization",
  description: "Bright Path: a community app prototype for a youth mentoring program",
  // "Add to Home Screen" on iPhones: opens full screen, named Bright Path.
  // The icons and the Android/Chrome install details are in manifest.ts, apple-icon.png
  // and icon.png.
  appleWebApp: { capable: true, title: "Bright Path", statusBarStyle: "default" },
};

/** The phone's top bar takes on the brand color. */
export const viewport: Viewport = {
  themeColor: "#4338CA",
};

/**
 * The frame around every page: skip link, header, the role's menu, then
 * the page. On computers the logo and account
 * button live in the sidebar, so the header only shows for parents (their menu is a row in it)
 * and logged-out visitors. On phones: the header (☰, logo, account) and the tab bar.
 * The login page has no header (see header-shell.tsx).
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={poppins.variable}>
      <body className="font-sans bg-cream text-ink antialiased">
        {/* First thing a keyboard user reaches: jumps past the header and menu to the page itself */}
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-ink focus:px-4 focus:py-2 focus:font-bold focus:text-white"
        >
          Skip to content
        </a>

        {/* HeaderShell reads the page address, so pages with an id in it (like /people/[id])
            need it inside Suspense */}
        <Suspense fallback={null}>
          <HeaderShell>
            <Suspense fallback={null}>
              <SiteHeader />
            </Suspense>
          </HeaderShell>
        </Suspense>
        {/* The "Still there?" warning before the automatic logout */}
        <Suspense fallback={null}>
          <IdleLogoutForLoggedIn />
        </Suspense>

        <div className="flex">
          {/* Computers only: the menu as a sidebar on the left */}
          <Suspense fallback={null}>
            <RoleSidebar />
          </Suspense>
          <div className="min-w-0 flex-1">
            {/* Admins only, while viewing as another role. In the page column, not
                above the sidebar, so the sidebar's bottom (account, Log out) stays on screen
                (from the code review) */}
            <Suspense fallback={null}>
              <ViewAsBanner />
            </Suspense>
            {children}
            {/* "Questions? Message your facilitator…" on every page */}
            <Suspense fallback={null}>
              <HelpFooter />
            </Suspense>
            {/* Phones only: the tab bar at the bottom, for every role */}
            <Suspense fallback={null}>
              <RoleTabBar />
            </Suspense>
          </div>
        </div>
      </body>
    </html>
  );
}
