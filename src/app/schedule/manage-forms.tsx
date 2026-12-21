"use client";

import { mainButton, linkButton } from "@/app/ui-styles";
import { HelpLinkText } from "@/app/help-link-text";
import { useActionState, useState, useTransition } from "react";
import { LOCATION_LIMIT, NOTE_LIMIT, SESSION_KINDS } from "@/lib/group-limits";
import { addSession, cancelSession, moveSession, saveProgramDay, type SessionFormState } from "./manage-actions";
import { PROGRAM_DAY_LIMITS, type ProgramDay } from "@/lib/program-day-limits";
import { PROJECT_FIELDS } from "@/lib/project-limits";

const input =
  "mt-1 block w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";
const button = mainButton;

const fresh: SessionFormState = { error: null, message: null, savedAt: 0 };

function Result({ state }: { state: SessionFormState }) {
  if (state.error) {
    return (
      <p role="alert" className="font-bold text-cranberry">
        <HelpLinkText text={state.error} />
      </p>
    );
  }
  if (state.message) {
    return (
      <p role="status" className="font-bold text-ink">
        <HelpLinkText text={state.message} />
      </p>
    );
  }
  return null;
}

/**
 * Admins manage sessions on the Schedule (decided Nov 23; folded into the Schedule Nov 24).
 *
 * Add a session (admins only, decided Nov 23): for one group, or for every group at once. The
 * date and times use the browser's own date and time pickers, in Eastern time. Bright Path usually
 * meets 10:00 a.m. to 2:30 p.m., so those are filled in.
 */
export function AddSessionForm({
  groups,
  defaultGroup = "all",
}: {
  groups: { id: string; name: string }[];
  /** The group the Schedule is filtered to, or "all" */
  defaultGroup?: string;
}) {
  const [state, action, pending] = useActionState(addSession, fresh);
  const v = state.values;
  return (
    <form action={action} className="mt-4 grid gap-4 rounded-lg border border-grey/40 bg-white p-4 sm:grid-cols-3">
      <label className="font-bold text-ink sm:col-span-3">
        Group
        <select name="group" required defaultValue={v?.group ?? defaultGroup} className={input + " min-h-11"}>
          <option value="all">All groups</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </label>
      <label className="font-bold text-ink">
        Date
        <input type="date" name="date" required defaultValue={v?.date ?? ""} className={input + " min-h-11"} />
      </label>
      <label className="font-bold text-ink">
        Starts (Eastern time)
        <input type="time" name="start" required defaultValue={v?.start ?? "10:00"} className={input + " min-h-11"} />
      </label>
      <label className="font-bold text-ink">
        Ends (Eastern time)
        <input type="time" name="end" required defaultValue={v?.end ?? "14:30"} className={input + " min-h-11"} />
      </label>
      <label className="font-bold text-ink">
        What kind of day
        <select name="kind" defaultValue={v?.kind ?? "project"} className={input + " min-h-11"}>
          {SESSION_KINDS.map((k) => (
            <option key={k.kind} value={k.kind}>
              {k.label}
            </option>
          ))}
        </select>
      </label>
      <label className="font-bold text-ink sm:col-span-2">
        Where (if not the group&rsquo;s usual place)
        <input name="location" maxLength={LOCATION_LIMIT} defaultValue={v?.location ?? ""} className={input + " min-h-11"} />
      </label>
      <label className="font-bold text-ink sm:col-span-3">
        This week (optional)
        <textarea name="notes" rows={2} maxLength={NOTE_LIMIT} defaultValue={v?.notes ?? ""} className={input} />
      </label>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-3">
        <button type="submit" disabled={pending} className={button}>
          {pending ? "Adding…" : "Add the Session"}
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}

/** Move one session: a new date and times (Eastern time), with the browser's date and time pickers */
export function MoveSessionForm({
  sessionId,
  label,
  date,
  start,
  end,
}: {
  sessionId: string;
  /** "Coding Club, Saturday, Jan 9": for the form's name */
  label: string;
  date: string;
  start: string;
  end: string;
}) {
  const [state, action, pending] = useActionState(moveSession, fresh);
  const v = state.values;
  return (
    <form action={action} aria-label={`Move ${label}`} className="mt-3 grid gap-3 sm:grid-cols-4 sm:items-end">
      <input type="hidden" name="sessionId" value={sessionId} />
      <label className="text-sm font-bold text-ink">
        Date
        <input type="date" name="date" required defaultValue={v?.date ?? date} className={input + " min-h-11"} />
      </label>
      <label className="text-sm font-bold text-ink">
        Starts
        <input type="time" name="start" required defaultValue={v?.start ?? start} className={input + " min-h-11"} />
      </label>
      <label className="text-sm font-bold text-ink">
        Ends
        <input type="time" name="end" required defaultValue={v?.end ?? end} className={input + " min-h-11"} />
      </label>
      <div>
        <button type="submit" disabled={pending} aria-label={`Move: ${label}`} className={button}>
          {pending ? "Saving…" : "Move"}
        </button>
      </div>
      <div className="sm:col-span-4">
        <Result state={state} />
      </div>
    </form>
  );
}

/** Cancel a session in two steps (no pop-up): "Cancel this session", then "Yes, cancel it" */
export function CancelSessionButton({ sessionId, label }: { sessionId: string; label: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} aria-label={`Cancel this session: ${label}`} className={linkButton}>
        Cancel this session
      </button>
    );
  }
  return (
    <div role="group" aria-label={`Cancel ${label}?`} className="flex flex-wrap items-center gap-3">
      <p className="font-bold text-ink">Cancel this session for everyone in the group?</p>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setError(await cancelSession(sessionId)))}
        aria-label={pending ? `Cancelling: ${label}` : `Yes, cancel it: ${label}`}
        className={linkButton}
      >
        {pending ? "Cancelling…" : "Yes, cancel it"}
      </button>
      <button type="button" disabled={pending} onClick={() => setAsking(false)} className={linkButton}>
        Keep it
      </button>
      {error && (
        <p role="alert" className="font-bold text-cranberry">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * A Bright Path day's details (usually a Saturday), for every group's session that day: theme, session
 * name, skill of the day, spotlight field and a short "good to know" note. Admins only.
 */
export function ProgramDayForm({ day, label, current }: { day: string; label: string; current: ProgramDay | null }) {
  const [state, action, pending] = useActionState(saveProgramDay, fresh);
  const v = state.values;
  return (
    <form action={action} aria-label={`Details for ${label}`} className="mt-3 grid gap-3 rounded-lg border border-grey/40 bg-white p-4 sm:grid-cols-2">
      <input type="hidden" name="day" value={day} />
      <p className="font-bold text-ink sm:col-span-2">{label}</p>
      <label className="text-sm font-bold text-ink">
        Theme
        <input name="theme" maxLength={PROGRAM_DAY_LIMITS.theme} defaultValue={v?.theme ?? current?.theme ?? ""} className={input + " min-h-11"} />
      </label>
      <label className="text-sm font-bold text-ink">
        Session name
        <input
          name="sessionName"
          maxLength={PROGRAM_DAY_LIMITS.sessionName}
          defaultValue={v?.sessionName ?? current?.sessionName ?? ""}
          className={input + " min-h-11"}
        />
      </label>
      <label className="text-sm font-bold text-ink">
        Skill of the day
        <input name="skill" maxLength={PROGRAM_DAY_LIMITS.skill} defaultValue={v?.skill ?? current?.skill ?? ""} className={input + " min-h-11"} />
      </label>
      <label className="text-sm font-bold text-ink sm:col-span-2">
        Career field in the spotlight
        <select name="spotlight" defaultValue={v?.spotlight ?? current?.spotlight ?? ""} className={input + " min-h-11"}>
          <option value="">None (every field, or each team&rsquo;s own)</option>
          {PROJECT_FIELDS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-bold text-ink sm:col-span-2">
        Capstone Challenge (this Saturday&rsquo;s milestone for the project teams)
        <input
          name="challenge"
          maxLength={PROGRAM_DAY_LIMITS.challenge}
          defaultValue={v?.challenge ?? current?.challenge ?? ""}
          className={input + " min-h-11"}
        />
      </label>
      <label className="text-sm font-bold text-ink sm:col-span-2">
        Huddle date (virtual, the week before; peer leaders 6:00 PM, mentors 6:30 PM)
        <input
          type="date"
          name="huddleDay"
          max={dayBefore(day)}
          defaultValue={v?.huddleDay ?? current?.huddleDay ?? ""}
          className={input + " min-h-11"}
        />
      </label>
      <label className="text-sm font-bold text-ink sm:col-span-2">
        Good to know (arrival, what to bring or wear)
        <textarea
          name="goodToKnow"
          rows={2}
          maxLength={PROGRAM_DAY_LIMITS.goodToKnow}
          defaultValue={v?.goodToKnow ?? current?.goodToKnow ?? ""}
          className={input}
        />
      </label>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <button type="submit" disabled={pending} aria-label={`Save details: ${label}`} className={button}>
          {pending ? "Saving…" : "Save Details"}
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}

/** The day before a local day, "2027-01-08" for "2027-01-09" (the huddle is before the Saturday) */
function dayBefore(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return day;
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
