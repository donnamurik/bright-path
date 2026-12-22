"use client";

import { useEffect } from "react";
import { markCommunitySeenHere } from "@/app/community-seen";

/**
 * Tells the menu they have seen Community, so its "new" number goes away on the pages
 * they open next (src/app/community-seen.ts). Changes nothing on this page.
 */
export function CommunitySeenRefresh() {
  useEffect(() => {
    markCommunitySeenHere();
  }, []);
  return null;
}
