"use client";

import { isTeamRole, teamRoleLabel } from "@/lib/project-limits";
import { useState, useTransition } from "react";
import { CalendarDays, Check, RotateCcw } from "lucide-react";
import { shortDay, type TrackView, type TrackedItem } from "@/lib/tracking-limits";
import { markForGroup, tickItem } from "@/app/tracking-actions";
import { celebrate } from "@/app/celebrate";


/**
 * A checklist (Dec 12): a group plan phase's items, or a project's steps.
 *  - student: their own checkbox on each "each student does it" item, the Saturday it's due, and
 *    "Completed" once every student has done it. Never a count or names. Confetti when they tick one,
 *    a bigger burst when they finish the list, and "Nice work!" (also for screen readers, and
 *    instead of confetti when their device asks for less motion).
 *  - staff and mentor: "3 of 4 done · Still working on it: …" (never "behind"); staff can mark an
 *    item completed for the whole group, or undo it.
 *  - other (a parent): the items and "Completed" only.
 * Whole-group events have no checkbox: "Happens Jan 9", then "Completed Jan 9" once it has passed.
 *  - name: what the list is, for their "Nice work!" message ("Building It", "the project steps")
 */
export function TrackedList({
  which,
  items,
  view,
  readOnly,
  name,
}: {
  which: "plan" | "step";
  items: TrackedItem[];
  view: TrackView;
  readOnly: boolean;
  name: string;
}) {
  const [cheer, setCheer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fromServer = items.filter((i) => i.mine).map((i) => i.id);
  const [mineNow, setMineNow] = useState(() => new Set(fromServer));
  // When the page's data changes (a tick on another device, a checklist edit), follow it, unless
  // a tick of theirs is still saving (from the code review)
  const signature = items.map((i) => `${i.id}:${i.mine ? 1 : 0}`).join(",");
  const [seenSignature, setSeenSignature] = useState(signature);
  if (signature !== seenSignature && !pending) {
    setSeenSignature(signature);
    setMineNow(new Set(fromServer));
  }

  const tick = (item: TrackedItem, done: boolean) => {
    const next = new Set(mineNow);
    if (done) next.add(item.id);
    else next.delete(item.id);
    setMineNow(next);
    setError(null);
    start(async () => {
      const problem = await tickItem(which, item.id, done);
      if (problem) {
        setError(problem);
        setMineNow(new Set(mineNow)); // put it back
        return;
      }
      if (!done) return setCheer(null);
      const mineToDo = items.filter((i) => i.kind === "each" && !i.completed);
      const all = mineToDo.length > 0 && mineToDo.every((i) => next.has(i.id));
      setCheer(all ? `Nice work! You finished everything in ${name}.` : "Nice work!");
      void celebrate(all);
    });
  };

  const mark = (item: TrackedItem, done: boolean) =>
    start(async () => setError(await markForGroup(which, item.id, done)));

  return (
    <div>
      <ul className="grid gap-3">
        {items.map((item) => {
          const due = item.dueOn ? shortDay(item.dueOn) : null;
          const canTick = view === "student" && item.kind === "each" && !readOnly && item.forMe !== false;
          const roleTag = item.role && isTeamRole(item.role) ? teamRoleLabel(item.role) : null;
          const passed = item.pastDue && !item.completed && (view === "staff" || view === "mentor");
          return (
            // Plan option A (Dec 14): a colored edge by kind (red: each student does it; teal: whole group event)
            <li
              key={item.id}
              className={
                "rounded-lg border border-l-4 border-grey/40 bg-white px-4 py-2 text-ink " +
                (item.kind === "event" ? "border-l-teal" : "border-l-brand")
              }
            >
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                {canTick ? (
                  <label className="flex min-h-11 flex-1 cursor-pointer items-start gap-3 py-2">
                    <input
                      type="checkbox"
                      checked={mineNow.has(item.id)}
                      disabled={pending}
                      onChange={(e) => tick(item, e.target.checked)}
                      className="mt-0.5 size-6 shrink-0 accent-brand"
                    />
                    <span>
                      <span className="text-lg font-bold">{item.title}</span>
                      {roleTag && <RoleTag label={roleTag} />}
                      {due && <DueTag text={`Due ${due}`} />}
                    </span>
                  </label>
                ) : (
                  <p className="flex flex-1 items-start gap-3 py-2">
                    {item.kind === "event" && <CalendarDays aria-hidden="true" className="mt-1 size-5 shrink-0 text-teal" />}
                    <span>
                      <span className="text-lg font-bold">{item.title}</span>
                      {roleTag && <RoleTag label={view === "student" && item.forMe === false ? `For the ${roleTag}` : roleTag} />}
                      {item.kind === "event"
                        ? due && <DueTag text={item.completed ? `Whole group event, ${due}` : `Whole group event · Happens ${due}`} />
                        : due && <DueTag text={`Due ${due}${passed ? " (date passed)" : ""}`} passed={passed} />}
                    </span>
                  </p>
                )}
                {item.completed && (
                  <span className="inline-flex min-h-11 items-center gap-2 font-bold">
                    <span aria-hidden="true" className="inline-flex size-7 items-center justify-center rounded-full bg-teal">
                      <Check className="size-4 text-white" strokeWidth={3} />
                    </span>
                    Completed{item.kind === "event" && due && !item.marked ? ` ${due}` : ""}
                  </span>
                )}
              </div>
              {item.progress && !item.completed && (
                <div className="pb-2">
                  <p>
                    {item.progress.done} of {item.progress.total} done
                    {item.progress.stillWorking.length > 0 && <> · Still working on it: {item.progress.stillWorking.join(", ")}</>}
                  </p>
                  {item.progress.total > 0 && (
                    <div aria-hidden="true" className="mt-1.5 h-2 max-w-xs rounded-full bg-grey/25">
                      <div
                        className="h-2 rounded-full bg-brand"
                        style={{ width: `${Math.round((item.progress.done / item.progress.total) * 100)}%` }}
                      />
                    </div>
                  )}
                </div>
              )}
              {view === "staff" && !readOnly && (item.marked || !item.completed) && (
                // Mark completed option C (Dec 14): a round icon with the words beside it
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => mark(item, !item.marked)}
                  aria-label={`${item.marked ? "Undo completed for the whole group" : "Mark completed for the whole group"}: ${item.title}`}
                  className="mb-1 inline-flex min-h-11 items-center gap-3 font-bold text-ink disabled:opacity-50"
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-brand bg-white hover:bg-cream"
                  >
                    {item.marked ? <RotateCcw className="size-5" /> : <Check className="size-5" strokeWidth={3} />}
                  </span>
                  {item.marked ? "Undo completed for the whole group" : "Mark completed for the whole group"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p role="status" className="mt-2 min-h-6 font-bold text-ink">
        {cheer}
      </p>
      {error && (
        <p role="alert" className="mt-1 font-bold text-cranberry">
          {error}
        </p>
      )}
    </div>
  );
}

/** The date line under an item, as a small tag (plan option A, Dec 14) */
function DueTag({ text, passed = false }: { text: string; passed?: boolean }) {
  return (
    <span
      className={
        "mt-1 block w-fit rounded px-2 py-0.5 text-base " + (passed ? "border border-brand bg-white font-bold" : "bg-cream")
      }
    >
      {text}
    </span>
  );
}

/** A project team step's role (Dec 17): a small black-outlined tag */
function RoleTag({ label }: { label: string }) {
  return <span className="ml-2 inline-block rounded border-2 border-ink px-2 py-0.5 align-middle text-xs font-bold text-ink">{label}</span>;
}
