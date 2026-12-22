"use client";

import { useActionState, useId } from "react";
import { linkButton, mainButton, removeButton } from "@/app/ui-styles";
import { ConfirmTakeOff } from "@/app/admin/confirm-take-off";
import { PEER_NAME_LIMIT } from "@/lib/peer-group-limits";
import { TIER_LABEL, TIERS } from "@/lib/people-labels";
import { PROJECT_FIELDS } from "@/lib/project-limits";
import { addToGroup, createGroup, removeFromGroup, saveGroupDetails, type GroupFormState } from "./actions";

const fresh: GroupFormState = { error: null, message: null, savedAt: 0 };
const field =
  "mt-1 block min-h-11 w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";

function Result({ state }: { state: GroupFormState }) {
  if (state.error) {
    return (
      <p role="alert" className="font-bold text-cranberry">
        {state.error}
      </p>
    );
  }
  if (state.message) {
    return (
      <p role="status" className="font-bold text-ink">
        {state.message}
      </p>
    );
  }
  return null;
}

type Option = { id: string; name: string };

/** The name, grade and career field boxes (new group, or an existing one's details) */
function DetailBoxes({ name, tier, cluster, groupName }: { name: string; tier: string; cluster: string; groupName?: string }) {
  // Labels tied to their boxes by id (not wrapped), so each box's name is only its label
  const id = useId();
  const forName = groupName ? <span className="sr-only">: {groupName}</span> : null;
  return (
    <>
      <div>
        <label htmlFor={`${id}-name`} className="font-bold text-ink">
          Group name{forName}
        </label>
        <input id={`${id}-name`} name="name" required maxLength={PEER_NAME_LIMIT} defaultValue={name} className={field} />
      </div>
      <div>
        <label htmlFor={`${id}-tier`} className="font-bold text-ink">
          Grade{forName}
        </label>
        <select id={`${id}-tier`} name="tier" defaultValue={tier} className={field}>
          <option value="">Not set</option>
          {TIERS.map((t) => (
            <option key={t} value={t}>
              {TIER_LABEL[t]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-field`} className="font-bold text-ink">
          Career field{forName}
        </label>
        <select id={`${id}-field`} name="field" defaultValue={cluster} className={field}>
          <option value="">Not set (for example, 9th–10th grade groups)</option>
          {PROJECT_FIELDS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}

/** Make a new career group */
export function NewGroupForm() {
  const [state, action, pending] = useActionState(createGroup, fresh);
  const v = state.values;
  return (
    <form action={action} className="mt-4 grid gap-3 rounded-lg border border-grey/40 bg-white p-4 sm:grid-cols-3">
      <DetailBoxes name={v?.name ?? ""} tier={v?.tier ?? ""} cluster={v?.field ?? ""} />
      <div className="flex flex-wrap items-center gap-4 sm:col-span-3">
        <button type="submit" disabled={pending} className={mainButton}>
          {pending ? "Making…" : "Make the Group"}
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}

/** A group's name, grade and career field */
export function GroupDetailsForm({ group, name, tier, cluster }: { group: string; name: string; tier: string; cluster: string }) {
  const [state, action, pending] = useActionState(saveGroupDetails, fresh);
  const v = state.values;
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-3">
      <input type="hidden" name="group" value={group} />
      <DetailBoxes name={v?.name ?? name} tier={v?.tier ?? tier} cluster={v?.field ?? cluster} groupName={name} />
      <div className="flex flex-wrap items-center gap-4 sm:col-span-3">
        <button type="submit" disabled={pending} className={linkButton}>
          {pending ? "Saving…" : "Save Details"}
          <span className="sr-only">: {name}</span>
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}

/** Add a student, facilitator or mentor */
export function AddToGroupForm({ group, groupName, label, people }: { group: string; groupName: string; label: string; people: Option[] }) {
  const [state, action, pending] = useActionState(addToGroup, fresh);
  const id = useId();
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="group" value={group} />
      <div>
        <label htmlFor={id} className="font-bold text-ink">
          {label}
          <span className="sr-only"> to {groupName}</span>
        </label>
        <select id={id} name="person" defaultValue="" className={field}>
          <option value="">Choose someone</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={mainButton}>
          {pending ? "Adding…" : "Add to the Group"}
          <span className="sr-only">: {label}, {groupName}</span>
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}

/** Take someone off the group (asks first) */
export function RemoveFromGroupButton({ group, person, name }: { group: string; person: string; name: string }) {
  const [state, action, pending] = useActionState(removeFromGroup, fresh);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="group" value={group} />
      <input type="hidden" name="person" value={person} />
      <ConfirmTakeOff question={`Take ${name} off this group?`} name={name} pending={pending}>
        <button type="submit" disabled={pending} className={removeButton}>
          {pending ? "Taking off…" : "Yes, Take Off"}
          <span className="sr-only">: {name}</span>
        </button>
      </ConfirmTakeOff>
      <Result state={state} />
    </form>
  );
}
