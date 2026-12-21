/**
 * A small count on a menu item, such as "3" on Review (decided Nov 18).
 *  - A dark badge with a white number (contrast 18:1), so it's easy to read and doesn't
 *    compete with the the brand color used across the app.
 *  - urgent: a bright red ring around it, for example when a report about someone's safety
 *    is waiting, so red always means "please look now". The ring is a shape, not text, so the
 *    bright red passes contrast against white (4.35, needs 3).
 *  - Shows "9+" above 9.
 * The badge is for sighted people; screen readers hear the item's own wording instead, such
 * as "Review (3 to review, 1 about safety)" (see srText in src/lib/nav.ts), so it's hidden here.
 */
export function CountBadge({ count, urgent = false, className = "" }: { count: number; urgent?: boolean; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      aria-hidden="true"
      className={
        "inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1.5 text-xs font-black leading-none text-white " +
        (urgent ? "ring-2 ring-brand ring-offset-1 ring-offset-white " : "") +
        className
      }
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}
