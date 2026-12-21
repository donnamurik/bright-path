"use client";

import { mainButton } from "@/app/ui-styles";
import { useActionState } from "react";
import { PROGRAM_LINK_INFO, PROGRAM_LINK_KEYS, PROGRAM_LINK_LIMIT, type ProgramLinks } from "@/lib/program-link-info";
import { saveProgramLinks, type ProgramLinksFormState } from "./program-links-actions";

const field =
  "mt-1 block min-h-11 w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";

/** Bright Path Links, on the admin home page */
export function ProgramLinksForm({ links }: { links: ProgramLinks }) {
  const [state, action, pending] = useActionState(saveProgramLinks, { error: null, message: null } as ProgramLinksFormState);
  return (
    <form action={action} className="mt-4 grid gap-4">
      {PROGRAM_LINK_KEYS.map((k) => {
        const info = PROGRAM_LINK_INFO[k];
        return (
          <label key={k} className="font-bold text-ink">
            {info.adminLabel}
            <span className="block font-normal">
              {info.adminHint}
            </span>
            <input
              name={k}
              type="url"
              inputMode="url"
              maxLength={PROGRAM_LINK_LIMIT}
              placeholder="https://…example.org/…"
              defaultValue={state.values?.[k] ?? links[k] ?? ""}
              className={field}
            />
          </label>
        );
      })}
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className={mainButton}
        >
          {pending ? "Saving…" : "Save the Bright Path links"}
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
