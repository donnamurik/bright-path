"use client";

import { linkButton } from "@/app/ui-styles";
import { useActionState, useState, useTransition } from "react";
import { Flag } from "lucide-react";
import { REPORT_NOTE_LIMIT, REPORT_REASONS } from "@/lib/community-rules";
import { allowItem, dismissReport, hideItem, removeItem, reportItem, showItem, type ReportState } from "./moderation-actions";



const noReport: ReportState = { message: null, error: null, done: false };

/**
 * Report a post or comment. Opens a short form on the page: what's wrong, and an
 * optional note. Nobody else sees who reported what.
 * offerBlock: a student reporting another student can also block them. Then the
 * page comes back to `back` without that student's posts and comments.
 */
export function ReportButton({
  kind,
  id,
  offerBlock = false,
  back = "/community",
}: {
  kind: "post" | "comment" | "message";
  id: string;
  offerBlock?: boolean;
  back?: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(reportItem, noReport);
  const what = kind;

  if (state.done) {
    return (
      <p role="status" className="text-sm font-bold text-ink">
        {state.message}
      </p>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={linkButton}>
        <Flag aria-hidden="true" className="size-4" />
        Report<span className="sr-only"> this {what}</span>
      </button>
    );
  }

  return (
    <form action={formAction} className="mt-2 grid w-full gap-3 rounded border border-grey/40 bg-cream p-3">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <fieldset className="grid gap-2">
        <legend className="font-bold text-ink">What&rsquo;s wrong with this {what}?</legend>
        {REPORT_REASONS.map((r) => (
          <label key={r.reason} className="flex min-h-11 items-center gap-3 text-ink">
            <input type="radio" name="reason" value={r.reason} required className="size-5 accent-brand" />
            {r.label}
          </label>
        ))}
      </fieldset>
      <label className="font-bold text-ink">
        Anything else staff should know? (optional)
        <textarea
          name="note"
          rows={2}
          maxLength={REPORT_NOTE_LIMIT}
          className="mt-1 block w-full rounded border border-grey bg-white px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal"
        />
      </label>
      {offerBlock && (
        <div className="flex items-start gap-3 text-ink">
          <input
            type="checkbox"
            id={`block-${kind}-${id}`}
            name="block"
            aria-describedby={`block-${kind}-${id}-about`}
            className="mt-1 size-5 shrink-0 accent-brand"
          />
          <div>
            <label htmlFor={`block-${kind}-${id}`} className="font-bold">
              Also block this student while staff look into it
            </label>
            <p id={`block-${kind}-${id}-about`} className="text-sm">
              You won&rsquo;t see each other&rsquo;s posts, comments and messages. The other student isn&rsquo;t told, and you can
              unblock any time.
            </p>
          </div>
        </div>
      )}
      <p className="text-sm text-ink">Only staff see reports. Nobody else will know you sent one.</p>
      {state.error && (
        <p role="alert" className="font-bold text-cranberry">
          {state.error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={linkButton}>
          {pending ? "Sending…" : "Send report"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={linkButton}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * Admin: Hide, Show again and Remove on a post or comment. Remove asks first,
 * on the page (no pop-up window), because it can't be undone.
 *  - visible: Hide and Remove
 *  - hidden (by staff): Show again and Remove
 *  - held (being checked by automatic moderation): Allow, Hide and Remove (the review queue).
 *    Allow publishes it, so it's always a staff member's choice.
 */
export function AdminControls({
  kind,
  id,
  status,
}: {
  kind: "post" | "comment";
  id: string;
  status: "visible" | "hidden" | "held";
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const what = kind === "post" ? "post" : "comment";

  const run = (action: () => Promise<string | null>) =>
    start(async () => {
      const problem = await action();
      setError(problem);
      setConfirming(false);
    });

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {confirming ? (
        <div role="group" aria-label={`Remove this ${what}?`} className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-bold text-ink">Remove this {what} for good?</p>
          <button type="button" disabled={pending} onClick={() => run(() => removeItem(kind, id))} className={linkButton}>
            {pending ? "Removing…" : "Yes, remove"}
          </button>
          <button type="button" onClick={() => setConfirming(false)} className={linkButton}>
            Cancel
          </button>
        </div>
      ) : (
        <>
          {status === "hidden" && (
            <button type="button" disabled={pending} onClick={() => run(() => showItem(kind, id))} className={linkButton}>
              Show again<span className="sr-only"> this {what}</span>
            </button>
          )}
          {status === "held" && (
            <button type="button" disabled={pending} onClick={() => run(() => allowItem(kind, id))} className={linkButton}>
              Allow<span className="sr-only"> this {what}</span>
            </button>
          )}
          {(status === "visible" || status === "held") && (
            <button type="button" disabled={pending} onClick={() => run(() => hideItem(kind, id))} className={linkButton}>
              Hide<span className="sr-only"> this {what}</span>
            </button>
          )}
          <button type="button" onClick={() => setConfirming(true)} className={linkButton}>
            Remove<span className="sr-only"> this {what}</span>
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm font-bold text-cranberry">
          {error}
        </p>
      )}
    </div>
  );
}

/** Admin, on the Review tab: a report needs no action. The item stays as it is. */
export function DismissReportButton({ reportId }: { reportId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setError(await dismissReport(reportId)))}
        className={linkButton}
      >
        No action needed<span className="sr-only"> for this report</span>
      </button>
      {error && (
        <p role="alert" className="text-sm font-bold text-cranberry">
          {error}
        </p>
      )}
    </>
  );
}
