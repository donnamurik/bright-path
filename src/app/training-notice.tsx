import { TRAINING_NOT_COMPLETE, type Profile } from "@/lib/roles";
import { SCREENING_LABEL } from "@/lib/people-labels";

/**
 * What a mentor sees where students or groups would be, until an admin confirms their clearance
 * (decided Nov 24: no contact with students before training; two steps from Nov 25).
 */
export function TrainingNotice() {
  return (
    <p role="status" className="mt-8 rounded-lg border border-grey/40 bg-cream p-4 text-ink">
      {TRAINING_NOT_COMPLETE}
    </p>
  );
}

/**
 * The mentor's own clearance steps, on their home page: which are done and which aren't yet.
 * Says only "done" or "not yet", never anything about a background check's result.
 */
export function ClearanceSteps({
  profile,
}: {
  profile: Pick<Profile, "mentor_kind" | "screening_complete" | "certificate_received">;
}) {
  const steps = [
    { label: SCREENING_LABEL, done: profile.screening_complete },
    { label: "Training certificate received", done: profile.certificate_received },
  ];
  return (
    <section aria-labelledby="clearance-heading" className="mt-6">
      <h2 id="clearance-heading" className="font-display text-2xl font-black text-ink">
        Your Clearance Steps
      </h2>
      <ul className="mt-3 grid gap-2">
        {steps.map((s) => (
          <li key={s.label} className="flex items-center gap-3 rounded-lg border border-grey/40 bg-white p-3 text-ink">
            <span
              aria-hidden="true"
              className={`inline-flex size-6 shrink-0 items-center justify-center rounded ${s.done ? "bg-teal" : "border-2 border-ink"}`}
            >
              {s.done && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12l5 5L20 7" />
                </svg>
              )}
            </span>
            <span>
              <span className="font-bold">{s.label}</span>
              <span className="block text-sm">{s.done ? "Done" : "Not yet"}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-ink">
        Email your training certificate to the Bright Path team. A staff member ticks each step when it&rsquo;s done.
      </p>
    </section>
  );
}
