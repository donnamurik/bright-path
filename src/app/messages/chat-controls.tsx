"use client";

import { HelpNote } from "@/app/help-note";
import { mainButton, linkButton } from "@/app/ui-styles";
import { HelpLinkText } from "@/app/help-link-text";
import { useActionState, useRef, useState, useTransition } from "react";
import { Smile } from "lucide-react";
import { CHAT_EMOJIS, CHAT_LIMIT } from "@/lib/chat-limits";
import { removeChatMessage, sendChatMessage, setDirectMessages, type ChatFormState } from "./actions";

const button = mainButton;

/**
 * The message box at the bottom of a group chat or a one-on-one conversation. Text
 * only. A message the automatic check stops keeps its text in the box, with the reason, so they
 * can change it.
 *  - place: the group's id (groupId) or the conversation's id (conversationId)
 *  - label: who it goes to, for the form's name ("Coding Club", "Ava R.")
 */
export function ChatForm({ place, label }: { place: { groupId: string } | { conversationId: string }; label: string }) {
  const [state, action, pending] = useActionState<ChatFormState, FormData>(sendChatMessage, {
    error: null,
    body: "",
    savedAt: 0,
  });
  const box = useRef<HTMLTextAreaElement>(null);
  const [emojis, setEmojis] = useState(false);
  /** Puts the emoji where they're typing (or at the end), and goes back to the box */
  const addEmoji = (emoji: string) => {
    const el = box.current;
    if (!el) return;
    const at = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? at;
    if (el.value.length - (end - at) + emoji.length > CHAT_LIMIT) return;
    el.setRangeText(emoji, at, end, "end");
    el.focus();
  };
  return (
    <form action={action} aria-label={`Send a message to ${label}`} className="mt-6 grid gap-3">
      {"groupId" in place ? (
        <input type="hidden" name="groupId" value={place.groupId} />
      ) : (
        <input type="hidden" name="conversationId" value={place.conversationId} />
      )}
      <label className="font-bold text-ink">
        Message
        <textarea
          ref={box}
          key={state.savedAt}
          name="body"
          rows={3}
          required
          maxLength={CHAT_LIMIT}
          defaultValue={state.body}
          aria-describedby="chat-rules"
          className="mt-1 block w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal"
        />
      </label>
      <HelpNote id="chat-rules">
        Be kind. Please don&rsquo;t share phone numbers, addresses or social media.
      </HelpNote>
      {state.error && (
        <p role="alert" className="font-bold text-cranberry">
          <HelpLinkText text={state.error} />
        </p>
      )}
      {emojis && (
        <div role="group" aria-label="Emojis" className="flex flex-wrap gap-1">
          {CHAT_EMOJIS.map((e) => (
            <button
              key={e.emoji}
              type="button"
              onClick={() => addEmoji(e.emoji)}
              className="inline-flex size-11 items-center justify-center rounded border border-grey/50 bg-white text-xl hover:bg-cream"
            >
              <span aria-hidden="true">{e.emoji}</span>
              <span className="sr-only">Add {e.label}</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={button}>
          {pending ? "Sending…" : "Send"}
        </button>
        <button type="button" aria-expanded={emojis} onClick={() => setEmojis((o) => !o)} className={linkButton}>
          <Smile aria-hidden="true" className="size-5" />
          Emojis
        </button>
      </div>
    </form>
  );
}

/** Admins: remove a message for good, asking first on the page (no pop-up) */
export function RemoveMessageButton({ messageId, label }: { messageId: string; label: string }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const small = "inline-flex min-h-11 items-center text-sm font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} aria-label={`Remove: ${label}`} className={small}>
        Remove
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-x-4">
      <span className="text-sm font-bold text-ink">Remove this message for everyone? This can&rsquo;t be undone.</span>
      <button
        type="button"
        disabled={pending}
        aria-label={`Yes, remove it: ${label}`}
        onClick={() =>
          start(async () => {
            setError(await removeChatMessage(messageId));
          })
        }
        className={small}
      >
        {pending ? "Removing…" : "Yes, remove it"}
      </button>
      <button type="button" onClick={() => setConfirming(false)} className={small}>
        Keep it
      </button>
      {error && (
        <span role="alert" className="text-sm font-bold text-cranberry">
          {error}
        </span>
      )}
    </span>
  );
}

/**
 * A student turns one-on-one messages on or off. Says plainly what that means first
 * (NN/g teen guideline #106).
 */
export function DirectMessagesSwitch({ on }: { on: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="mt-3 grid gap-2">
      <p className="text-ink">
        {on
          ? "One-on-one messages are on. Students in Bright Path who also have them on can message you, and you can message them."
          : "One-on-one messages are off. Turn them on to message other students in Bright Path who have them on too. Staff can read these messages, and every message is checked to keep everyone safe."}
      </p>
      <div>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(await setDirectMessages(!on));
            })
          }
          className={button}
        >
          {pending ? "Saving…" : on ? "Turn off one-on-one messages" : "Turn on one-on-one messages"}
        </button>
      </div>
      {error && (
        <p role="alert" className="font-bold text-cranberry">
          {error}
        </p>
      )}
    </div>
  );
}
