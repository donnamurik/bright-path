"use client";

import { useActionState } from "react";
import { ConfirmTakeOff } from "@/app/admin/confirm-take-off";
import { linkButton, mainButton, removeButton } from "@/app/ui-styles";
import { PEER_NAME_LIMIT } from "@/lib/peer-group-limits";
import { addToPeerGroup, createPeerGroup, removeFromPeerGroup, renamePeerGroup, setPeerLeader, type PeerFormState } from "./actions";

const fresh: PeerFormState = { error: null, message: null, savedAt: 0 };
const field =
  "mt-1 block min-h-11 w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";

function Result({ state }: { state: PeerFormState }) {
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

/** Make a new peer group */
export function NewPeerGroupForm() {
  const [state, action, pending] = useActionState(createPeerGroup, fresh);
  return (
    <form action={action} className="mt-4 grid gap-3 rounded-lg border border-grey/40 bg-white p-4">
      <label className="font-bold text-ink">
        Group name
        <span className="block font-normal">For example, &ldquo;Morning Group A.&rdquo; The students see it on My Groups and their chat.</span>
        <input name="name" required maxLength={PEER_NAME_LIMIT} className={field} />
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={mainButton}>
          {pending ? "Making…" : "Make the Group"}
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}

/** Pick the group's peer leader (students with the Peer Leader tag) */
export function LeaderForm({ group, groupName, current, leaders }: { group: string; groupName: string; current: string | null; leaders: Option[] }) {
  const [state, action, pending] = useActionState(setPeerLeader, fresh);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="group" value={group} />
      <label className="font-bold text-ink">
        Peer leader
        <select name="leader" defaultValue={current ?? ""} className={field}>
          <option value="">No peer leader yet</option>
          {leaders.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={linkButton}>
          {pending ? "Saving…" : "Save Peer Leader"}
          <span className="sr-only">: {groupName}</span>
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}

/** Add a student who isn't in a peer group yet */
export function AddStudentForm({ group, groupName, students }: { group: string; groupName: string; students: Option[] }) {
  const [state, action, pending] = useActionState(addToPeerGroup, fresh);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="group" value={group} />
      <label className="font-bold text-ink">
        Add a student
        <select name="student" defaultValue="" className={field}>
          <option value="">Choose a student not in a peer group yet</option>
          {students.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={linkButton}>
          {pending ? "Adding…" : "Add to the Group"}
          <span className="sr-only">: {groupName}</span>
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}

/** Take a student out of the group */
export function RemoveStudentButton({ group, student, name }: { group: string; student: string; name: string }) {
  const [state, action, pending] = useActionState(removeFromPeerGroup, fresh);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="group" value={group} />
      <input type="hidden" name="student" value={student} />
      <ConfirmTakeOff label="Take Out" question={`Take ${name} out of this group?`} name={name} pending={pending}>
        <button type="submit" disabled={pending} className={removeButton}>
          {pending ? "Taking out…" : "Yes, Take Out"}
          <span className="sr-only">: {name}</span>
        </button>
      </ConfirmTakeOff>
      <Result state={state} />
    </form>
  );
}

/** Rename the group */
export function RenameForm({ group, name }: { group: string; name: string }) {
  const [state, action, pending] = useActionState(renamePeerGroup, fresh);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="group" value={group} />
      <label className="font-bold text-ink">
        Group name<span className="sr-only">: {name}</span>
        <input name="name" required maxLength={PEER_NAME_LIMIT} defaultValue={state.values?.name ?? name} className={field} />
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={linkButton}>
          {pending ? "Saving…" : "Save Name"}
          <span className="sr-only">: {name}</span>
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}
