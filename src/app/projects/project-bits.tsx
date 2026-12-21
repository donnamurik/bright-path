import { progressText, projectFieldLabel } from "@/lib/project-limits";
import { fieldColor } from "@/lib/field-colors";

/** A project's career field, as a small tag in the field's color */
export function FieldTag({ field }: { field: string }) {
  const color = fieldColor(field);
  return (
    <span
      className={`inline-flex items-center gap-2 rounded border-2 ${color.border} px-2 py-0.5 text-xs font-bold uppercase tracking-[0.14em] text-ink`}
    >
      <span aria-hidden="true" className={`size-2.5 rounded-full ${color.dot}`} />
      {projectFieldLabel(field)}
    </span>
  );
}

/**
 * "2 of 5 steps done. Keep going!" with a bar in the field's color (the words carry the
 * meaning; the bar is extra)
 */
export function Progress({ done, total, field }: { done: number; total: number; field?: string }) {
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div className="mt-3">
      <p className="text-sm font-bold text-ink">{progressText(done, total)}</p>
      {total > 0 && (
        <div aria-hidden="true" className="mt-1 h-2.5 w-full overflow-hidden rounded bg-cream ring-1 ring-grey/40">
          <div className={`h-full ${fieldColor(field).bar}`} style={{ width: `${percent}%` }} />
        </div>
      )}
    </div>
  );
}
