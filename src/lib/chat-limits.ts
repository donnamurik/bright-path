import type { NoticeReaction } from "@/lib/parent-notice-limits";

/**
 * Group chat limits, the same as the database's. No server-only code here,
 * so the message box in the browser can use it too.
 */
export const CHAT_LIMIT = 1000;

/**
 * Reactions on chat messages: the same four as on staff notices to parents,
 * saved by name in chat_reactions.kind (supabase/add-chat-reactions.sql).
 */
export { NOTICE_REACTIONS as CHAT_REACTIONS, isNoticeReaction as isChatReaction } from "@/lib/parent-notice-limits";
export type { NoticeReaction as ChatReactionKind } from "@/lib/parent-notice-limits";

/**
 * One reaction on a message: how many, whether they're one of them, and who (names, "You" first).
 * The count and names are only filled in on their own messages (Dec 12): on anyone else's they get
 * only their own reaction, with count 0 and no names.
 */
export type ChatReactionSummary = {
  kind: NoticeReaction;
  count: number;
  mine: boolean;
  names: string[];
};

/** The emoji button beside the message box: a short, friendly set, with names for screen readers */
export const CHAT_EMOJIS = [
  { emoji: "😀", label: "Smiling face" },
  { emoji: "😂", label: "Laughing face" },
  { emoji: "😊", label: "Happy face" },
  { emoji: "😍", label: "Heart eyes" },
  { emoji: "🤔", label: "Thinking face" },
  { emoji: "😮", label: "Surprised face" },
  { emoji: "😢", label: "Sad face" },
  { emoji: "🙌", label: "Raised hands" },
  { emoji: "👍", label: "Thumbs up" },
  { emoji: "👏", label: "Clapping hands" },
  { emoji: "🙏", label: "Thank you" },
  { emoji: "💪", label: "Strong arm" },
  { emoji: "❤️", label: "Red heart" },
  { emoji: "✨", label: "Sparkles" },
  { emoji: "🎉", label: "Party popper" },
  { emoji: "🔥", label: "Fire" },
  { emoji: "⭐", label: "Star" },
  { emoji: "💡", label: "Light bulb" },
  { emoji: "📚", label: "Books" },
  { emoji: "✅", label: "Check mark" },
] as const;
