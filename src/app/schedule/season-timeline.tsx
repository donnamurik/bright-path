import type { CSSProperties } from "react";
import { Check } from "lucide-react";

/**
 * The season at a glance (Nov 30 design): a row of dots, one per Bright Path Saturday.
 * Done (teal with a check), next (red, with a red ring; never a tint of red, brand rule), upcoming (white with a black outline).
 * Each also says it in words ("Done", "Next"), so it never relies on color alone, and screen
 * readers hear the full date and theme. On a phone the dots wrap into rows of four, and on a
 * computer into rows of eight.
 */
export function SeasonTimeline({ days, today }: { days: { day: string; theme: string | null }[]; today: string }) {
  if (days.length === 0) return null;
  const nextIndex = days.findIndex((d) => d.day >= today);
  const label = (i: number, theme: string | null) =>
    i === 0 ? "Kickoff" : i === days.length - 1 && theme?.toLowerCase().includes("celebration") ? "Celebration" : `Session ${i + 1}`;
  const date = (day: string, month: "short" | "long") =>
    new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month, day: "numeric", ...(month === "long" ? { weekday: "long" } : {}) }).format(
      new Date(`${day}T12:00:00Z`),
    );

  return (
    <section aria-labelledby="season-heading" className="mt-8 rounded-lg border border-grey/40 bg-white p-4 md:p-5">
      <h2 id="season-heading" className="font-display text-xl font-black text-ink">
        This Season
      </h2>
      <div className="mt-4">
        <ol
          className="grid grid-cols-4 gap-y-5 text-center text-ink md:[grid-template-columns:repeat(var(--season-cols),minmax(0,1fr))]"
          style={{ "--season-cols": Math.min(days.length, 8) } as CSSProperties}
        >
          {days.map((d, i) => {
            const done = nextIndex === -1 || i < nextIndex;
            const next = i === nextIndex;
            // On a Bright Path Saturday it says "Today", matching the list below (from the code review)
            const word = next && d.day === today ? "Today" : "Next";
            return (
              <li key={d.day} aria-current={next ? "step" : undefined} className="flex flex-col items-center gap-1 whitespace-nowrap text-sm md:px-1">
                {done ? (
                  <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-full bg-teal">
                    <Check className="size-4 text-ink" strokeWidth={3} />
                  </span>
                ) : next ? (
                  <span aria-hidden="true" className="size-6 rounded-full bg-brand ring-2 ring-brand ring-offset-2" />
                ) : (
                  <span aria-hidden="true" className="size-6 rounded-full border-2 border-ink bg-white" />
                )}
                <span aria-hidden="true" className="font-bold">
                  {date(d.day, "short")}
                </span>
                <span aria-hidden="true">{label(i, d.theme)}</span>
                {(done || next) && (
                  <span aria-hidden="true" className={"text-xs " + (next ? "font-bold" : "")}>
                    {next ? word : "Done"}
                  </span>
                )}
                <span className="sr-only">
                  {date(d.day, "long")}, {label(i, d.theme)}
                  {d.theme ? `: ${d.theme}` : ""}. {next ? `${word}.` : done ? "Done." : "Coming up."}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
