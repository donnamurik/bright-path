"use client";

import { linkButton } from "@/app/ui-styles";
import { useEffect, useRef, useState, useTransition } from "react";
import { SUSPENSION_LENGTHS } from "@/lib/consequences";
import { liftSuspension, suspendStudent } from "./standing-actions";



/**
 * Admin, on Review: Suspend the student who wrote a held item or a reported one (
 * part 2), at the admins' discretion: repeated problems or something especially harmful. Asks
 * first, on the page (no pop-up window), saying what they'll see. (There's no separate warning:
 * a rules reminder is shown to them automatically when something is held.)
 */
export function StandingControls({
  personId,
  name,
  reportId = null,
  checkId = null,
}: {
  personId: string;
  name: string;
  reportId?: string | null;
  checkId?: string | null;
}) {
  const [asking, setAsking] = useState<"suspend" | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const question = useRef<HTMLParagraphElement>(null);

  // Move to the question, so keyboard and screen reader users land on it
  useEffect(() => {
    if (asking) question.current?.focus();
  }, [asking]);

  const run = (action: () => Promise<string | null>, message: string) =>
    start(async () => {
      const problem = await action();
      setError(problem);
      if (!problem) setDone(message);
      setAsking(null);
    });

  if (done) {
    return (
      <p role="status" className="text-sm font-bold text-ink">
        {done}
      </p>
    );
  }

  return (
    <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-1">
      {asking === null && (
        <button type="button" onClick={() => setAsking("suspend")} className={linkButton}>
          Suspend<span className="sr-only"> {name}</span>
        </button>
      )}

      {asking === "suspend" && (
        <div role="group" aria-label={`Suspend ${name}?`} className="mt-2 grid w-full gap-2 rounded border border-grey/40 bg-cream p-3">
          <p ref={question} tabIndex={-1} className="font-bold text-ink focus:outline-none">
            Suspend {name}?
          </p>
          <p className="text-sm text-ink">
            They can still read everything and use Report, but can&rsquo;t post, comment or react until it ends. They see
            a notice saying until when. It&rsquo;s recorded in the audit log.
          </p>
          <div className="flex flex-wrap gap-2">
            {SUSPENSION_LENGTHS.map((l) => (
              <button
                key={l.key}
                type="button"
                disabled={pending}
                onClick={() =>
                  run(() => suspendStudent(personId, l.key, { reportId, checkId }), `${name} is suspended for ${l.label}.`)
                }
                className={linkButton}
              >
                For {l.label}
              </button>
            ))}
            <button type="button" onClick={() => setAsking(null)} className={linkButton}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm font-bold text-cranberry">
          {error}
        </p>
      )}
    </div>
  );
}

/** Admin, on Review: lift a suspension early. */
export function LiftButton({ suspensionId, name }: { suspensionId: string; name: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setError(await liftSuspension(suspensionId)))}
        className={linkButton}
      >
        {pending ? "Lifting…" : "Lift suspension"}
        <span className="sr-only"> for {name}</span>
      </button>
      {error && (
        <p role="alert" className="text-sm font-bold text-cranberry">
          {error}
        </p>
      )}
    </>
  );
}
