/**
 * "Step 1 of 2" with a two-part bar, for the first-login welcome (Nov 27): step 1 is the
 * Our Promises (/welcome), step 2 the community rules (/rules). The words carry the
 * meaning; the bar is decorative.
 */
export function StepBar({ step }: { step: 1 | 2 }) {
  return (
    <div className="mb-6">
      <p className="text-sm font-bold text-ink">Step {step} of 2</p>
      <div aria-hidden="true" className="mt-2 grid grid-cols-2 gap-1.5">
        <span className="h-1.5 rounded bg-brand" />
        <span className={`h-1.5 rounded ${step === 2 ? "bg-brand" : "bg-grey/30"}`} />
      </div>
    </div>
  );
}
