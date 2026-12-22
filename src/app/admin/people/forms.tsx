"use client";

import { mainButton } from "@/app/ui-styles";
import { useActionState, useState } from "react";
import { MENTOR_KIND_LABEL, MENTOR_KINDS, SCREENING_LABEL, TIER_LABEL, TIERS } from "@/lib/people-labels";
import type { MentorKind, Tier } from "@/lib/roles";
import { deleteAccount, saveStudent, saveMentor, type PersonFormState } from "./actions";

const select =
  "mt-1 block min-h-11 w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";
const button = mainButton;

const fresh: PersonFormState = { error: null, message: null, savedAt: 0 };

function Result({ state }: { state: PersonFormState }) {
  if (state.error) {
    return (
      <p role="alert" className="text-sm font-bold text-cranberry">
        {state.error}
      </p>
    );
  }
  if (state.message) {
    return (
      <p role="status" className="text-sm font-bold text-ink">
        {state.message}
      </p>
    );
  }
  return null;
}

/** One student: their tier (9th–10th or 11th–12th), and whether they're a peer leader */
export function StudentForm({
  id,
  name,
  tier,
  peerLeader,
  photos,
}: {
  id: string;
  name: string;
  tier: Tier | null;
  peerLeader: boolean;
  /** Photo permission (Dec 9) */
  photos: boolean;
}) {
  const [state, action, pending] = useActionState(saveStudent, fresh);
  return (
    <form action={action} aria-label={name} className="grid gap-3 rounded-lg border border-grey/40 bg-white p-4">
      <input type="hidden" name="id" value={id} />
      {/* What the page showed, so a save can tell if another admin changed something since */}
      <input type="hidden" name="was" value={`${tier ?? ""}|${peerLeader}|${photos}`} />
      <label className="font-bold text-ink">
        {name}
        <span className="block font-normal">Tier</span>
        <select name="tier" defaultValue={tier ?? ""} className={select}>
          <option value="">Not set yet</option>
          {TIERS.map((t) => (
            <option key={t} value={t}>
              {TIER_LABEL[t]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-h-11 flex-wrap items-center gap-x-3 text-ink">
        <input type="checkbox" name="peerLeader" defaultChecked={peerLeader} className="size-5" />
        <span className="font-bold">Peer Leader</span>
        <span className="basis-full pl-8 text-sm">Applied, was selected and trained. Shows as a tag on their profile.</span>
      </label>
      {/* Photo permission (Dec 9): from the organization's media release, until the consent form or the sign-up system supplies it */}
      <label className="flex min-h-11 flex-wrap items-center gap-x-3 text-ink">
        <input type="checkbox" name="photoPermission" defaultChecked={photos} className="size-5" />
        <span className="font-bold">Photo permission</span>
        <span className="basis-full pl-8 text-sm">Their family signed the organization&rsquo;s media release. They can post photos in Community; staff check each one first.</span>
      </label>
      <button type="submit" disabled={pending} className={`${button} justify-self-start`}>
        {pending ? "Saving…" : "Save"}
        <span className="sr-only"> {name}</span>
      </button>
      <Result state={state} />
    </form>
  );
}

/** One mentor: their kind, the two clearance steps, and whether they're also a student in the program */
export function MentorForm({
  id,
  name,
  kind,
  screening,
  certificate,
  participant,
}: {
  id: string;
  name: string;
  kind: MentorKind | null;
  screening: boolean;
  certificate: boolean;
  participant: boolean;
}) {
  const [state, action, pending] = useActionState(saveMentor, fresh);
  // The kind picked right now, to warn that saving a new kind clears the screening step
  const [picked, setPicked] = useState<string>(kind ?? "");
  const kindChanging = kind !== null && picked !== kind;
  return (
    <form action={action} aria-label={name} className="grid gap-3 rounded-lg border border-grey/40 bg-white p-4">
      <input type="hidden" name="id" value={id} />
      {/* What the page showed, so a save can tell if another admin changed something since */}
      <input type="hidden" name="was" value={`${kind ?? ""}|${screening}|${certificate}|${participant}`} />
      <p className="font-bold text-ink">{name}</p>
      <label className="font-bold text-ink">
        Kind of mentor
        <select name="kind" value={picked} onChange={(e) => setPicked(e.target.value)} className={select}>
          <option value="">Not set yet</option>
          {MENTOR_KINDS.map((k) => (
            <option key={k} value={k}>
              {MENTOR_KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="grid gap-1">
        <legend className="font-bold text-ink">Clearance</legend>
        <p className="text-sm text-ink">Until both are ticked, this mentor sees no students and can&rsquo;t contact them.</p>
        <label className="flex min-h-11 flex-wrap items-center gap-x-3 text-ink">
          <input type="checkbox" name="screening" defaultChecked={screening} disabled={kindChanging} className="size-5" />
          <span className="font-bold">{SCREENING_LABEL}</span>
          {kindChanging && (
            <span className="basis-full pl-8 text-sm">
              Saving a new kind of mentor clears this step. Tick it again once you&rsquo;ve checked the affidavit.
            </span>
          )}
        </label>
        <label className="flex min-h-11 items-center gap-x-3 text-ink">
          <input type="checkbox" name="certificate" defaultChecked={certificate} className="size-5" />
          <span className="font-bold">Training certificate received</span>
        </label>
      </fieldset>
      <label className="flex min-h-11 flex-wrap items-center gap-x-3 text-ink">
        <input type="checkbox" name="participant" defaultChecked={participant} className="size-5" />
        <span className="font-bold">Current Bright Path participant</span>
        <span className="basis-full pl-8 text-sm">Also a student in the program, so a student&rsquo;s protections apply.</span>
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={button}>
          {pending ? "Saving…" : "Save"}
          <span className="sr-only"> {name}</span>
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}

/**
 * Delete an account: choose the person, type their full name, then delete. Kept apart
 * at the bottom of the People page, so it's never pressed by mistake.
 */
export function DeleteAccountForm({ people }: { people: { id: string; name: string; role: string }[] }) {
  const [state, action, pending] = useActionState(deleteAccount, { error: null, message: null, savedAt: 0 });
  return (
    <form key={state.savedAt} action={action} aria-label="Delete an account" className="mt-4 grid gap-4 rounded-lg border-2 border-cranberry bg-white p-5">
      <label className="font-bold text-ink">
        Account to delete
        <select name="person" required defaultValue="" className={select}>
          <option value="" disabled>
            Choose a person
          </option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.role})
            </option>
          ))}
        </select>
      </label>
      <label className="font-bold text-ink">
        Type their full name to confirm
        <input name="confirm" type="text" required autoComplete="off" className={select} />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-11 items-center justify-self-start rounded border-2 border-cranberry bg-white px-4 font-bold text-cranberry hover:bg-cream disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Deleting…" : "Delete this account"}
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
    </form>
  );
}
