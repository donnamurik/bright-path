"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * The header's "Log in" button for logged-out visitors.
 * Hidden on the login page and on the home page, which has the login card.
 * (Runs in the browser so it can tell which page is open.)
 */
export function LoginButton() {
  const pathname = usePathname();
  if (pathname === "/login" || pathname === "/") return null;

  return (
    <Link
      href="/login"
      className="rounded bg-brand px-3 py-1.5 text-xl font-bold text-white hover:bg-ink"
    >
      Log in
    </Link>
  );
}
