import { useId } from "react";
import { portfolioLine } from "@/lib/portfolio-progress";

/**
 * Their portfolio progress as a black card with one electric-lemon square per finished piece
 * (color pass). Lemon only ever sits on black (brand rule). The sentence carries the
 * meaning; the squares are extra, so screen readers skip them.
 */
export function PortfolioCard({
  done,
  total,
  title,
  level,
  className = "",
}: {
  done: number;
  total: number;
  title: string;
  /** Heading level, so the card fits the page's outline (h3 inside My Path's portfolio section) */
  level: 2 | 3;
  className?: string;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={`rounded-lg bg-ink p-5 text-white ${className}`}>
      {/* A real heading, so title case, not all caps (organization writing rule) */}
      <Heading id={headingId} className="text-sm font-bold text-lemon">
        {title}
      </Heading>
      <p className="mt-2 font-display text-2xl font-black">{portfolioLine(done, total)}</p>
      {total > 0 && (
        <div aria-hidden="true" className="mt-3 flex gap-1">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`h-3 flex-1 rounded-sm ${i < done ? "bg-lemon" : "bg-white/30"}`} />
          ))}
        </div>
      )}
    </section>
  );
}
