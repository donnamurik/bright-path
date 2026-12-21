import { LoaderCircle } from "lucide-react";

/**
 * The one loading indicator for the whole app (NN/g guideline #124):
 * a spinning icon plus words, so everyone can tell the page is working.
 * role="status" makes screen readers announce it. The icon stops spinning for
 * people who have turned off motion in their device settings.
 * The tests wait for the word "Loading…" to disappear, so keep it in `label`.
 */
export function LoadingStatus({ label = "Loading…", className = "" }: { label?: string; className?: string }) {
  return (
    <p role="status" className={"flex items-center gap-2 text-ink " + className}>
      <LoaderCircle aria-hidden="true" className="size-5 shrink-0 animate-spin text-brand motion-reduce:animate-none" />
      {label}
    </p>
  );
}
