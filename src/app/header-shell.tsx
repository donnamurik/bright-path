"use client";

import { usePathname } from "next/navigation";

/** Pages that show without the header, like the login screen. */
const NO_HEADER = ["/login"];

/** Wraps the header so it can be hidden on some pages. (Runs in the browser to know the page.) */
export function HeaderShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (NO_HEADER.includes(pathname)) return null;
  return <>{children}</>;
}
