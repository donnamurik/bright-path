/**
 * The kinds of News post. Plain values only, so both server and browser
 * code can use this file (src/lib/news.ts uses the secret-key database, so the
 * browser can't import that one).
 */

export const NEWS_KINDS = ["announcement", "story", "closure", "reminder"] as const;
export type NewsKind = (typeof NEWS_KINDS)[number];

export function isNewsKind(value: unknown): value is NewsKind {
  return typeof value === "string" && (NEWS_KINDS as readonly string[]).includes(value);
}

/**
 * The kinds Send an Announcement can post to News as (Nov 28): an announcement, a closure
 * (Bright Path isn't happening that day) or a reminder. Stories are posted from News itself.
 */
export const SENDABLE_NEWS_KINDS = ["announcement", "closure", "reminder"] as const satisfies readonly NewsKind[];
export type SendableNewsKind = (typeof SENDABLE_NEWS_KINDS)[number];

export function isSendableNewsKind(value: unknown): value is SendableNewsKind {
  return typeof value === "string" && (SENDABLE_NEWS_KINDS as readonly string[]).includes(value);
}

/** Singular for the tag on a post, plural for the filter buttons. */
export const KIND_LABEL: Record<NewsKind, { one: string; many: string }> = {
  announcement: { one: "Announcement", many: "Announcements" },
  story: { one: "Story", many: "Stories" },
  closure: { one: "Closure", many: "Closures" },
  reminder: { one: "Reminder", many: "Reminders" },
};

/**
 * The colored dot on each tag (brand palette). The tag's words stay dark, because
 * small colored text doesn't pass color contrast. Saffron never sits on black.
 */
export const KIND_DOT: Record<NewsKind, string> = {
  announcement: "bg-brand",
  story: "bg-teal",
  closure: "bg-ink",
  reminder: "bg-saffron",
};

/**
 * News A (Dec 2): the selected filter's bar and each card's top edge are the tag's color,
 * so Stories is teal, not red. Whole class names, so Tailwind finds them.
 */
export const KIND_BAR: Record<NewsKind, string> = {
  announcement: "shadow-[inset_0_-4px_0_var(--color-brand)]",
  story: "shadow-[inset_0_-4px_0_var(--color-teal)]",
  closure: "shadow-[inset_0_-4px_0_var(--color-ink)]",
  reminder: "shadow-[inset_0_-4px_0_var(--color-saffron)]",
};

export const KIND_TOP: Record<NewsKind, string> = {
  announcement: "border-t-brand",
  story: "border-t-teal",
  closure: "border-t-ink",
  reminder: "border-t-saffron",
};
