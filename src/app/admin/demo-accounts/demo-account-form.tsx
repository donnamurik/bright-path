"use client";

import { useActionState } from "react";
import { createDemoAccount, type DemoState } from "./actions";

export type ProfileOption = { id: string; label: string };

const initialState: DemoState = { message: null, error: null };

const field =
  "mt-1 block w-full rounded border border-grey px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";

/** Pick a demo person and create their demo login (no password, no email). */
export function DemoAccountForm({ profiles }: { profiles: ProfileOption[] }) {
  const [state, formAction, pending] = useActionState(createDemoAccount, initialState);

  if (profiles.length === 0) {
    return <p className="mt-6 text-ink">Every demo person already has a login.</p>;
  }

  return (
    <form action={formAction} className="mt-6 grid gap-5">
      <label className="font-bold text-ink">
        Person
        <select name="profileId" required defaultValue="" className={field}>
          <option value="" disabled>
            Choose someone…
          </option>
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>

      {state.error && (
        <p role="alert" className="font-bold text-cranberry">
          {state.error}
        </p>
      )}
      {state.message && (
        <p role="status" className="rounded border border-teal bg-cream p-3 font-bold text-ink">
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="justify-self-start rounded bg-brand px-6 py-3 text-xl font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Creating…" : "Create demo login"}
      </button>
    </form>
  );
}
