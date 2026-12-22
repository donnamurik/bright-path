"use client";

import { useActionState } from "react";
import { ConfirmTakeOff } from "@/app/admin/confirm-take-off";
import { linkButton, mainButton, removeButton } from "@/app/ui-styles";
import { PEER_NAME_LIMIT } from "@/lib/peer-group-limits";
import { TEAM_ROLES } from "@/lib/project-limits";
import {
  addTeamAdult,
  addToTeam,
  createTeam,
  removeFromTeam,
  removeTeamAdult,
  renameTeam,
  setTeamRole,
  type TeamFormState,
} from "./actions";

const fresh: TeamFormState = { error: null, message: null, savedAt: 0 };
const field =
  "mt-1 block min-h-11 w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";

function Result({ state }: { state: TeamFormState }) {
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

function RoleOptions() {
  return (
    <>
      <option value="">No role yet</option>
      {TEAM_ROLES.map((r) => (
        <option key={r.value} value={r.value}>
          {r.label}
        </option>
      ))}
    </>
  );
}

/** Make a new team */
export function NewTeamForm() {
  const [state, action, pending] = useActionState(createTeam, fresh);
  return (
    <form action={action} className="mt-4 grid gap-3 rounded-lg border border-grey/40 bg-white p-4">
      <label className="font-bold text-ink">
        Team name
        <span className="block font-normal">For example, &ldquo;Team Lantern.&rdquo; The students see it on My Groups and their chat.</span>
        <input name="name" required maxLength={PEER_NAME_LIMIT} defaultValue={state.values?.name ?? ""} className={field} />
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={mainButton}>
          {pending ? "Making…" : "Make the Team"}
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}

/** Rename a team */
export function RenameTeamForm({ team, name }: { team: string; name: string }) {
  const [state, action, pending] = useActionState(renameTeam, fresh);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="team" value={team} />
      <label className="font-bold text-ink">
        Team name<span className="sr-only">: {name}</span>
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

/** Add a student who isn't on a team yet, with their role */
export function AddTeamStudentForm({ team, teamName, students }: { team: string; teamName: string; students: Option[] }) {
  const [state, action, pending] = useActionState(addToTeam, fresh);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="team" value={team} />
      <label className="font-bold text-ink">
        Add a student<span className="sr-only"> to {teamName}</span>
        <select name="student" defaultValue="" className={field}>
          <option value="">Choose a student not on a team yet</option>
          {students.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </label>
      <label className="font-bold text-ink">
        Their role<span className="sr-only"> on {teamName}</span>
        <select name="role" defaultValue="" className={field}>
          <RoleOptions />
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={linkButton}>
          {pending ? "Adding…" : "Add to the Team"}
          <span className="sr-only">: {teamName}</span>
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}

/** A student on the team: their role, and taking them off */
export function TeamStudentRow({ team, student, name, role }: { team: string; student: string; name: string; role: string | null }) {
  const [state, action, pending] = useActionState(setTeamRole, fresh);
  const [offState, offAction, offPending] = useActionState(removeFromTeam, fresh);
  return (
    <div className="flex flex-wrap items-end gap-3">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="team" value={team} />
        <input type="hidden" name="student" value={student} />
        <label className="text-sm font-bold text-ink">
          Role<span className="sr-only"> for {name}</span>
          <select name="role" defaultValue={role ?? ""} className={field}>
            <RoleOptions />
          </select>
        </label>
        <button type="submit" disabled={pending} className={linkButton}>
          {pending ? "Saving…" : "Save Role"}
          <span className="sr-only">: {name}</span>
        </button>
        <Result state={state} />
      </form>
      <form action={offAction} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="team" value={team} />
        <input type="hidden" name="student" value={student} />
        <ConfirmTakeOff question={`Take ${name} off this team?`} name={name} pending={offPending}>
          <button type="submit" disabled={offPending} className={removeButton}>
            {offPending ? "Taking off…" : "Yes, Take Off"}
            <span className="sr-only">: {name}</span>
          </button>
        </ConfirmTakeOff>
        <Result state={offState} />
      </form>
    </div>
  );
}

/** Add the team's industry mentor or a facilitator */
export function AddTeamAdultForm({ team, teamName, people }: { team: string; teamName: string; people: Option[] }) {
  const [state, action, pending] = useActionState(addTeamAdult, fresh);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="team" value={team} />
      <label className="font-bold text-ink">
        Add an industry mentor or facilitator<span className="sr-only"> to {teamName}</span>
        <select name="person" defaultValue="" className={field}>
          <option value="">Choose a cleared mentor or a facilitator</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={linkButton}>
          {pending ? "Adding…" : "Add to the Team"}
          <span className="sr-only">: {teamName}</span>
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}

/** Take an adult off the team */
export function RemoveTeamAdultButton({ team, person, name }: { team: string; person: string; name: string }) {
  const [state, action, pending] = useActionState(removeTeamAdult, fresh);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="team" value={team} />
      <input type="hidden" name="person" value={person} />
      <ConfirmTakeOff question={`Take ${name} off this team?`} name={name} pending={pending}>
        <button type="submit" disabled={pending} className={removeButton}>
          {pending ? "Taking off…" : "Yes, Take Off"}
          <span className="sr-only">: {name}</span>
        </button>
      </ConfirmTakeOff>
      <Result state={state} />
    </form>
  );
}
