/**
 * The program's mission line, shown as a quote (bold italic), not a heading.
 */
export const MISSION = "Every student, on their own path.";

/** hideCaption: no visible "Our mission" (the login page); screen readers still hear it */
export function Mission({ className = "", hideCaption = false }: { className?: string; hideCaption?: boolean }) {
  return (
    <figure className={className}>
      <blockquote>
        <p className="font-display text-lg font-bold italic text-ink">{MISSION}</p>
      </blockquote>
      <figcaption className={hideCaption ? "sr-only" : "mt-1 text-sm text-ink/80"}>Our mission</figcaption>
    </figure>
  );
}
