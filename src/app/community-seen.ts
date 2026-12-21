import { useSyncExternalStore } from "react";

/**
 * Whether she has opened Community since this page was
 * loaded. The menu is part of the page layout, which isn't redrawn when she moves between pages,
 * so Community tells the menu directly (in the browser) to hide its "new" number. Reloading the
 * page's data instead raced with her reactions and comments. A full page load starts it fresh,
 * with the server's new count.
 */
let seen = false;
const listeners = new Set<() => void>();

export function markCommunitySeenHere(): void {
  if (seen) return;
  seen = true;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True once she has opened Community in this visit */
export function useCommunitySeen(): boolean {
  return useSyncExternalStore(subscribe, () => seen, () => false);
}
