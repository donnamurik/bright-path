"use client";

import { useState, useTransition } from "react";
import { SmilePlus } from "lucide-react";
import { CHAT_REACTIONS, type ChatReactionSummary } from "@/lib/chat-limits";
import { reactToChatMessage } from "./chat-reaction-actions";

const chip =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded border-2 px-2.5 text-base font-bold text-ink disabled:cursor-not-allowed";

/**
 * Reactions under a chat message. On their own message (isAuthor): the ones
 * people used, with counts, and "Who reacted". On anyone else's (Dec 12): only their own
 * reaction, with no count, so nobody compares. Both have a
 * "React" button that shows the four to choose from. Pressing theirs again takes it back; one per
 * person per message. "Who reacted" lists the names. canReact false (View as, a paused student, a
 * closed conversation, staff reading a one-on-one): the counts and names only, except that they
 * can still take back their own (canTakeBack, like Community, not for "View as").
 *  - about: which message, for screen readers ("Jada Demo, Dec 11 at 3:45 PM")
 */
export function ChatReactions({
  messageId,
  about,
  reactions,
  canReact,
  canTakeBack,
  isAuthor,
}: {
  messageId: string;
  about: string;
  reactions: ChatReactionSummary[];
  canReact: boolean;
  canTakeBack: boolean;
  /** They wrote this message, so they see the counts and who reacted */
  isAuthor: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!canReact && reactions.length === 0) return null;

  const react = (kind: string) =>
    start(async () => {
      const problem = await reactToChatMessage(messageId, kind);
      setError(problem);
      if (!problem) setOpen(false);
    });
  const info = (kind: string) => CHAT_REACTIONS.find((r) => r.kind === kind)!;

  return (
    <div className="mt-2">
      <div role="group" aria-label={`Reactions to ${about}`} className="flex flex-wrap items-center gap-2">
        {reactions.map((r) => {
          const { emoji, label } = info(r.kind);
          const name = isAuthor ? `${label}, ${r.count}${r.mine ? ", including you" : ""}` : `${label}, you reacted`;
          return canReact || (canTakeBack && r.mine) ? (
            <button
              key={r.kind}
              type="button"
              aria-pressed={r.mine}
              aria-label={name}
              disabled={pending}
              onClick={() => react(r.kind)}
              className={chip + " " + (r.mine ? "border-brand bg-cream" : "border-grey/50 bg-white hover:bg-cream")}
            >
              <span aria-hidden="true">{emoji}</span>
              {isAuthor && <span aria-hidden="true">{r.count}</span>}
            </button>
          ) : (
            <span key={r.kind} className={chip + " border-grey/50 bg-white"}>
              <span aria-hidden="true">{emoji}</span>
              {isAuthor && <span aria-hidden="true">{r.count}</span>}
              <span className="sr-only">{name}</span>
            </span>
          );
        })}
        {canReact && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className={chip + " border-grey/50 bg-white text-sm hover:bg-cream"}
          >
            <SmilePlus aria-hidden="true" className="size-5" />
            React
          </button>
        )}
      </div>
      {canReact && open && (
        <div role="group" aria-label="Choose a reaction" className="mt-2 flex flex-wrap gap-2">
          {CHAT_REACTIONS.map((k) => {
            const mine = reactions.some((r) => r.kind === k.kind && r.mine);
            return (
              <button
                key={k.kind}
                type="button"
                aria-pressed={mine}
                disabled={pending}
                onClick={() => react(k.kind)}
                className={chip + " text-xl " + (mine ? "border-brand bg-cream" : "border-grey/50 bg-white hover:bg-cream")}
              >
                <span aria-hidden="true">{k.emoji}</span>
                <span className="sr-only">{k.label}</span>
              </button>
            );
          })}
        </div>
      )}
      {isAuthor && reactions.length > 0 && (
        <details className="mt-1 text-sm text-ink">
          <summary className="inline-flex min-h-11 cursor-pointer items-center underline decoration-brand decoration-2 underline-offset-4">
            Who reacted
          </summary>
          <ul className="mt-1 grid gap-1">
            {reactions.map((r) => (
              <li key={r.kind}>
                <span aria-hidden="true">{info(r.kind).emoji}</span>
                <span className="sr-only">{info(r.kind).label}:</span> {r.names.join(", ")}
              </li>
            ))}
          </ul>
        </details>
      )}
      {error && (
        <p role="alert" className="mt-1 text-sm font-bold text-cranberry">
          {error}
        </p>
      )}
    </div>
  );
}
