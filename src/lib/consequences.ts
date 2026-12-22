import type { Role } from "@/lib/roles";

/**
 * Suspensions (part 2), in one place. No server-only code here, so pages and the
 * browser can use it too.
 *
 * Decided Nov 19: there is no separate "warning" from staff. Anything held for a check shows
 * the writer a community rules reminder automatically (RULES_REMINDER in src/lib/moderation.ts),
 * and admins see it on Review. Admins suspend at their discretion, for repeated problems or
 * something especially harmful, and lift a suspension when they decide to reinstate them.
 *
 * ---------------------------------------------------------------------------------------
 * PLACEHOLDERS, waiting on the program director: the wording a suspended student sees, the
 * suspension lengths, and whether parents are told (for now they aren't). Change them here:
 * nothing else needs to change. Students only (decided Nov 19); adults are handled by staff.
 * ---------------------------------------------------------------------------------------
 */

/** How long a suspension can be (placeholder lengths) */
export const SUSPENSION_LENGTHS = [
  { key: "1d", label: "1 day", hours: 24 },
  { key: "1w", label: "1 week", hours: 24 * 7 },
] as const;

export type SuspensionLength = (typeof SUSPENSION_LENGTHS)[number]["key"];

export function isSuspensionLength(value: unknown): value is SuspensionLength {
  return SUSPENSION_LENGTHS.some((l) => l.key === value);
}

/**
 * What a suspended student sees on Community (placeholder wording). They can still read
 * everything and use Report; they can't post, comment or react until it ends.
 */
export function pausedNotice(endsAt: string): { title: string; body: string } {
  return {
    title: "Your Posting Is Paused for Now",
    body: `A staff member paused your posting in Community until ${formatEnd(endsAt)}. You can still read everything and use Report. If you have questions, email the Program Office at programs@example.org.`,
  };
}

/** Shown when a suspended student tries to post, comment or react anyway */
export const PAUSED_ERROR = "Your posting is paused for now, so this wasn't saved. You can still read and use Report.";

/** The Review section that lists suspensions (its heading, and named in messages that point to it) */
export const SUSPENDED_NOW = "Suspended Now";

/** Only students can be suspended in the app (decided Nov 19) */
export function canBeSuspended(role: Role): boolean {
  return role === "student";
}

/** "Nov 20, 3:00 PM" in Eastern time (project rule: times are shown in Eastern time) */
export function formatEnd(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}
