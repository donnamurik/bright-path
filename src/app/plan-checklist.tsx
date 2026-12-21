import { Check } from "lucide-react";
import type { TrackView, TrackedItem } from "@/lib/tracking-limits";
import { TrackedList } from "@/app/tracked-list";

/**
 * A group's plan checklist (Dec 12, the plan mockup's Option A with B's folding phases):
 * a phase tracker across the top, with "We're here" on the first phase the group hasn't completed,
 * then each phase's items. Completed phases fold closed. Who sees what: TrackedList.
 */
export function PlanChecklist({ items, view, readOnly }: { items: TrackedItem[]; view: TrackView; readOnly: boolean }) {
  // Phases: runs of items in a row with the same phase, in order
  const phases: { name: string; items: TrackedItem[] }[] = [];
  for (const item of items) {
    const last = phases[phases.length - 1];
    if (last && last.name === item.phase) last.items.push(item);
    else phases.push({ name: item.phase, items: [item] });
  }
  const done = phases.map((p) => p.items.every((i) => i.completed));
  const here = done.indexOf(false);
  const named = phases.length > 1 || phases[0]?.name;

  if (!named) {
    return (
      <div className="mt-4">
        <TrackedList which="plan" items={items} view={view} readOnly={readOnly} name="the plan" />
      </div>
    );
  }
  return (
    <div className="mt-4">
      {/* The tracker: decorative for screen readers (each phase below says if it's completed) */}
      <ol aria-hidden="true" className="flex flex-wrap gap-x-6 gap-y-3">
        {phases.map((p, i) => (
          <li key={i} className="flex items-center gap-2">
            <span
              className={
                "flex size-9 shrink-0 items-center justify-center rounded-full border-2 font-bold " +
                (done[i] ? "border-teal bg-teal text-white" : i === here ? "border-brand bg-white text-ink" : "border-grey bg-white text-ink")
              }
            >
              {done[i] ? <Check className="size-5" /> : i + 1}
            </span>
            <span className="font-bold text-ink">
              {p.name || "The Plan"}
              {i === here && <span className="ml-2 rounded border-2 border-brand bg-white px-2 py-0.5 text-sm text-ink">We&rsquo;re here</span>}
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-5 grid gap-4">
        {phases.map((p, i) => (
          <details key={i} open={!done[i]} className="overflow-hidden rounded-lg border border-grey/40 bg-white">
            {/* Plan option A (Dec 14): a light colored band with the phase's number */}
            <summary className={`flex min-h-14 cursor-pointer flex-wrap items-center gap-x-3 px-4 py-3 font-display text-xl font-black text-ink ${BAND[i % BAND.length].band}`}>
              <span
                aria-hidden="true"
                className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full font-sans text-lg font-bold text-ink ${BAND[i % BAND.length].circle}`}
              >
                {done[i] ? <Check className="size-5" strokeWidth={3} /> : i + 1}
              </span>
              {p.name || "The Plan"}
              {done[i] && (
                <span className="inline-flex items-center gap-1.5 font-sans text-sm font-bold">
                  <Check aria-hidden="true" className="size-5 text-teal" />
                  Completed
                </span>
              )}
              {i === here && <span className="sr-only">(We&rsquo;re here)</span>}
            </summary>
            <div className="p-4">
              <TrackedList which="plan" items={p.items} view={view} readOnly={readOnly} name={p.name || "the plan"} />
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}

/**
 * Each phase's band (plan option A, Dec 14): a light tint with a solid circle in the same color.
 * The numbers stay black (white on these colors is too faint at this size). No red tint: the
 * brand's red is used at 100% only.
 */
const BAND = [
  { band: "bg-teal/10", circle: "bg-teal" },
  { band: "bg-saffron/15", circle: "bg-saffron" },
  // Black on orchid and magenta is too faint for these numbers, so a colored ring on white instead
  { band: "bg-orchid/10", circle: "border-4 border-orchid bg-white" },
  { band: "bg-magenta/10", circle: "border-4 border-magenta bg-white" },
] as const;
