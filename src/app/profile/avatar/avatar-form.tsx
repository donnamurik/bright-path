"use client";

import { useActionState, useState } from "react";
import type { AvatarChoices } from "@/lib/avatar-options";
import { saveAvatar, type AvatarState } from "../actions";
import { AvatarBuilder } from "../avatar-builder";

const initialState: AvatarState = { message: null, error: null };

/**
 * The avatar builder with its own Save button (Nov 28): opened from the pen on their
 * picture, so My profile isn't taken up by every choice.
 * readOnly: an admin using "View as" sees the builder but can't change anything.
 */
export function AvatarForm({ initial, readOnly }: { initial: AvatarChoices; readOnly: boolean }) {
  const [state, formAction, pending] = useActionState(saveAvatar, initialState);
  const [avatar, setAvatar] = useState<AvatarChoices>(initial);
  // What was on screen when they pressed Save: "Saved!" disappears as soon as they change a choice
  const [submitted, setSubmitted] = useState<string | null>(null);
  const current = JSON.stringify(avatar);

  return (
    <form action={formAction} onSubmit={() => setSubmitted(current)} className="mt-6 grid gap-6">
      <AvatarBuilder value={avatar} onChange={setAvatar} disabled={readOnly} />
      <input type="hidden" name="avatar" value={current} />

      {state.error && (
        <p role="alert" className="font-bold text-cranberry">
          {state.error}
        </p>
      )}
      {state.message && submitted === current && (
        <p role="status" className="rounded border border-teal bg-cream p-3 font-bold text-ink">
          {state.message}
        </p>
      )}

      {!readOnly && (
        <button
          type="submit"
          disabled={pending}
          className="justify-self-start rounded bg-brand px-6 py-3 text-xl font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save my avatar"}
        </button>
      )}
    </form>
  );
}
