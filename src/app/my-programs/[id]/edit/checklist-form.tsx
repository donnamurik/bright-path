"use client";

import { HelpNote } from "@/app/help-note";
import { linkButton, mainButton } from "@/app/ui-styles";
import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { HelpLinkText } from "@/app/help-link-text";
import { saveChecklist, type ChecklistState } from "@/app/tracking-actions";
import { ITEM_LIMIT, MAX_ITEMS, PHASE_LIMIT, shortDay, type ChecklistRow, type TrackKind } from "@/lib/tracking-limits";

const field =
  "mt-1 block w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";
const button = mainButton;
const small = "inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-ink underline decoration-brand decoration-2 underline-offset-4";

type Item = { key: number; id: string | null; title: string; kind: TrackKind; dueOn: string };
type Phase = { key: number; name: string; items: Item[] };

let next = 0;
const newKey = () => ++next;

/** The rows grouped into phases: runs of items in a row with the same phase (one empty item to start) */
function toPhases(rows: ChecklistRow[]): Phase[] {
  const out: Phase[] = [];
  for (const r of rows) {
    let phase = out[out.length - 1];
    if (!phase || phase.name !== r.phase) out.push((phase = { key: newKey(), name: r.phase, items: [] }));
    phase.items.push({ key: newKey(), id: r.id, title: r.title, kind: r.kind, dueOn: r.dueOn ?? "" });
  }
  return out.length ? out : [{ key: newKey(), name: "", items: [{ key: newKey(), id: null, title: "", kind: "each", dueOn: "" }] }];
}

/**
 * Editing a group's plan checklist (Dec 12): its phases, and in each the items, each with
 * its kind ("Each student does it" or "Whole group event") and the Saturday it's due or happens.
 * Sent as one list; the server keeps each item's ticks while it keeps its id.
 *  - saturdays: this season's Bright Path Saturdays, YYYY-MM-DD with a label ("Jan 9")
 */
export function ChecklistForm({
  classId,
  rows,
  saturdays,
}: {
  classId: string;
  rows: ChecklistRow[];
  saturdays: { day: string; label: string }[];
}) {
  const [state, action, pending] = useActionState<ChecklistState, FormData>(saveChecklist, { error: null, message: null, savedAt: 0 });
  const [phases, setPhases] = useState<Phase[]>(() => toPhases(rows));
  // After a save, start again from the list as saved, so new items have their ids
  const [seen, setSeen] = useState(0);
  if (state.savedAt !== seen) {
    setSeen(state.savedAt);
    if (state.rows) setPhases(toPhases(state.rows));
  }
  const count = phases.reduce((n, p) => n + p.items.length, 0);

  const updatePhase = (key: number, change: (p: Phase) => Phase) => setPhases((all) => all.map((p) => (p.key === key ? change(p) : p)));
  const updateItem = (phaseKey: number, itemKey: number, change: Partial<Item>) =>
    updatePhase(phaseKey, (p) => ({ ...p, items: p.items.map((i) => (i.key === itemKey ? { ...i, ...change } : i)) }));

  const flat = phases.flatMap((p) =>
    p.items.map((i) => ({ id: i.id, phase: p.name.trim(), title: i.title.trim(), kind: i.kind, dueOn: i.dueOn || null })),
  );

  return (
    <form action={action} className="mt-4 grid gap-5">
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="items" value={JSON.stringify(flat)} />
      {phases.map((p, pi) => {
        const phaseLabel = p.name.trim() || `Phase ${pi + 1}`;
        return (
          <fieldset key={p.key} className="rounded-lg border border-grey/40 bg-cream p-4">
            <legend className="px-1 font-display text-lg font-black text-ink">{phaseLabel}</legend>
            <label className="font-bold text-ink">
              Phase name
              <span className="block font-normal">
                For example &ldquo;Getting Started&rdquo;. Each phase needs its own name when there&rsquo;s more than one.
              </span>
              <input
                value={p.name}
                maxLength={PHASE_LIMIT}
                onChange={(e) => updatePhase(p.key, (x) => ({ ...x, name: e.target.value }))}
                className={field}
              />
            </label>
            <ol className="mt-4 grid gap-3">
              {p.items.map((item, ii) => (
                <li key={item.key} className="grid gap-2 rounded border border-grey/40 bg-white p-3 sm:grid-cols-[1fr_12rem_9rem_auto] sm:items-end">
                  <label className="font-bold text-ink">
                    Item {ii + 1}
                    <input
                      value={item.title}
                      maxLength={ITEM_LIMIT}
                      onChange={(e) => updateItem(p.key, item.key, { title: e.target.value })}
                      className={field}
                    />
                  </label>
                  <label className="font-bold text-ink">
                    Kind
                    <select
                      value={item.kind}
                      onChange={(e) => updateItem(p.key, item.key, { kind: e.target.value === "event" ? "event" : "each" })}
                      className={field}
                    >
                      <option value="each">Each student does it</option>
                      <option value="event">Whole group event</option>
                    </select>
                  </label>
                  <label className="font-bold text-ink">
                    By
                    <select value={item.dueOn} onChange={(e) => updateItem(p.key, item.key, { dueOn: e.target.value })} className={field}>
                      <option value="">No date</option>
                      {/* A date from an earlier season stays, shown as it is (from the code review) */}
                      {item.dueOn && !saturdays.some((s) => s.day === item.dueOn) && (
                        <option value={item.dueOn}>{shortDay(item.dueOn)} (earlier date)</option>
                      )}
                      {saturdays.map((s) => (
                        <option key={s.day} value={s.day}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => updatePhase(p.key, (x) => ({ ...x, items: x.items.filter((i) => i.key !== item.key) }))}
                    aria-label={`Remove item ${ii + 1} from ${phaseLabel}`}
                    className={small}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                    Remove
                  </button>
                </li>
              ))}
            </ol>
            <div className="mt-3 flex flex-wrap gap-x-6">
              <button
                type="button"
                disabled={count >= MAX_ITEMS}
                onClick={() => updatePhase(p.key, (x) => ({ ...x, items: [...x.items, { key: newKey(), id: null, title: "", kind: "each", dueOn: "" }] }))}
                aria-label={`Add an item to ${phaseLabel}`}
                className={small}
              >
                <Plus aria-hidden="true" className="size-4" />
                Add an item
              </button>
              {p.items.length === 0 && phases.length > 1 && (
                <button type="button" onClick={() => setPhases((all) => all.filter((x) => x.key !== p.key))} className={small}>
                  Remove this phase
                </button>
              )}
            </div>
          </fieldset>
        );
      })}
      <div>
        <button
          type="button"
          onClick={() => setPhases((all) => [...all, { key: newKey(), name: "", items: [{ key: newKey(), id: null, title: "", kind: "each", dueOn: "" }] }])}
          className={linkButton}
        >
          <Plus aria-hidden="true" className="size-5" />
          Add a phase
        </button>
      </div>
      <HelpNote>
        Each student ticks off their own &ldquo;Each student does it&rdquo; items; one is completed once every student has. A whole group
        event is completed for everyone once its Saturday has passed. Removing an item removes its ticks. Empty items aren&rsquo;t
        saved.
      </HelpNote>
      {state.error && (
        <p role="alert" className="font-bold text-cranberry">
          <HelpLinkText text={state.error} />
        </p>
      )}
      {state.message && (
        <p role="status" className="font-bold text-ink">
          {state.message}
        </p>
      )}
      <div>
        <button type="submit" disabled={pending} className={button}>
          {pending ? "Saving…" : "Save the Checklist"}
        </button>
      </div>
    </form>
  );
}
