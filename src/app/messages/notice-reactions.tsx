"use client";

import { useActionState } from "react";
import { NOTICE_REACTIONS, type NoticeReaction } from "@/lib/parent-notice-limits";
import { reactToNotice, type NoticeReactionState } from "./reaction-actions";

/**
 * The reaction buttons under a staff message, for the parent it went to (Dec 10). One
 * reaction at a time; pressing it again takes it back. Only staff see who reacted.
 * readOnly: an admin using "View as" sees them, but can't press them. Give it key={reaction}, so
 * a newer value from the server (another tab) replaces what this one last showed.
 */
export function NoticeReactions({
  noticeId,
  title,
  reaction,
  readOnly = false,
}: {
  noticeId: string;
  title: string;
  reaction: NoticeReaction | null;
  readOnly?: boolean;
}) {
  // The page passes key={reaction}, so a newer value from the server starts this fresh
  const [state, action, pending] = useActionState<NoticeReactionState, FormData>(reactToNotice, { error: null, reaction });
  const current = state.reaction;
  return (
    <form action={action} className="mt-3">
      <input type="hidden" name="noticeId" value={noticeId} />
      <div role="group" aria-label={`React to ${title}`} className="flex flex-wrap items-center gap-2">
        {NOTICE_REACTIONS.map((r) => (
          <button
            key={r.kind}
            type="submit"
            name="kind"
            value={r.kind}
            aria-pressed={current === r.kind}
            disabled={readOnly || pending}
            className={
              "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded border-2 px-2.5 text-xl disabled:cursor-not-allowed " +
              (current === r.kind ? "border-brand bg-cream" : "border-grey/50 bg-white hover:bg-cream")
            }
          >
            <span aria-hidden="true">{r.emoji}</span>
            <span className="sr-only">{r.label}</span>
          </button>
        ))}
        <span className="text-sm text-ink">
          {readOnly
            ? "Parents can react here. Only the Bright Path team sees their reactions."
            : `${current ? "You reacted. " : ""}Only the Bright Path team sees your reaction.`}
        </span>
      </div>
      {state.error && (
        <p role="alert" className="mt-2 font-bold text-cranberry">
          {state.error}
        </p>
      )}
    </form>
  );
}
