/**
 * Limits for staff-to-parent messages, in their own file with no server code, so the
 * browser form can use them too (src/app/messages/parents/notice-form.tsx).
 */
export const NOTICE_TITLE_LIMIT = 120;
export const NOTICE_BODY_LIMIT = 2000;

export type AudienceOptions = {
  groups: { id: string; name: string }[];
  /** Students with at least one parent linked; label follows the profile_cards name rule */
  families: { studentId: string; label: string }[];
  canSendAll: boolean;
};

/**
 * Reactions on staff messages (Dec 10), in the order they're shown. Saved by name in
 * parent_notice_recipients.reaction (supabase/add-notice-reactions.sql). Only the parent themselves
 * and staff see a parent's reaction; other families never do.
 */
export const NOTICE_REACTIONS = [
  { kind: "thumbs_up", emoji: "👍", label: "Thumbs up" },
  { kind: "heart", emoji: "❤️", label: "Heart" },
  { kind: "clap", emoji: "👏", label: "Clap" },
  { kind: "thanks", emoji: "🙏", label: "Thank you" },
] as const;

export type NoticeReaction = (typeof NOTICE_REACTIONS)[number]["kind"];

export function isNoticeReaction(value: unknown): value is NoticeReaction {
  return NOTICE_REACTIONS.some((r) => r.kind === value);
}
