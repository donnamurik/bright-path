"use client";

import { mainButton } from "@/app/ui-styles";
import { useActionState } from "react";
import { CHAT_LINK_LIMIT } from "@/lib/group-limits";
import { saveProgramChatLinks, type ProgramLinksState } from "./chat-links-actions";

const field =
  "mt-1 block w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";

/** The program-wide Slack and WhatsApp links, on the admin home page */
export function ProgramChatLinksForm({ slack, whatsapp }: { slack: string; whatsapp: string }) {
  const [state, action, pending] = useActionState(saveProgramChatLinks, { error: null, message: null } as ProgramLinksState);
  return (
    <form action={action} className="mt-4 grid gap-4">
      <label className="font-bold text-ink">
        Bright Path Slack link
        <span className="block font-normal">For everyone in the program, like the #general channel.</span>
        <input
          name="slack"
          type="url"
          inputMode="url"
          maxLength={CHAT_LINK_LIMIT}
          placeholder="https://…slack.com/…"
          defaultValue={state.values?.slack ?? slack}
          className={field + " min-h-11"}
        />
      </label>
      <label className="font-bold text-ink">
        Bright Path WhatsApp group invite link
        <span className="block font-normal">Starts with https://chat.whatsapp.com/</span>
        <input
          name="whatsapp"
          type="url"
          inputMode="url"
          maxLength={CHAT_LINK_LIMIT}
          placeholder="https://chat.whatsapp.com/…"
          defaultValue={state.values?.whatsapp ?? whatsapp}
          className={field + " min-h-11"}
        />
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className={mainButton}
        >
          {pending ? "Saving…" : "Save the program's chat links"}
        </button>
        {state.error && (
          <p role="alert" className="font-bold text-cranberry">
            {state.error}
          </p>
        )}
        {state.message && (
          <p role="status" className="font-bold text-ink">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
