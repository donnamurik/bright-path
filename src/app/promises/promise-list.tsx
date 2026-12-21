import { Compass, Ear, HeartHandshake, Lock, PartyPopper, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import { PROMISES, PROMISE_LEAD } from "@/lib/community-rules-text";

/**
 * Each promise's icon and color. White icons on brand colors; the icon circles are decorative
 * (the words carry the meaning). Pink and orchid appear only as small circles (tertiary accents
 * stay small), and saffron's icon is white, never black.
 */
const LOOKS: { icon: LucideIcon; circle: string }[] = [
  { icon: Sparkles, circle: "bg-brand" },
  { icon: Ear, circle: "bg-teal" },
  { icon: Compass, circle: "bg-saffron" },
  { icon: ShieldCheck, circle: "bg-ink" },
  { icon: Lock, circle: "bg-magenta" },
  { icon: HeartHandshake, circle: "bg-hotpink" },
  { icon: PartyPopper, circle: "bg-orchid" },
];

/**
 * Our Promises as a numbered list (the text is in src/lib/community-rules-text.ts).
 *  - "full": the Our Promises page, a large card per promise with a big number
 *  - "compact": welcome step 1, one row per promise
 */
export function PromiseList({ variant }: { variant: "full" | "compact" }) {
  return (
    <ol className={variant === "full" ? "mt-6 grid gap-4" : "mt-6 grid gap-3"}>
      {PROMISES.map((words, i) => {
        const { icon: Icon, circle } = LOOKS[i % LOOKS.length];
        if (variant === "compact") {
          return (
            <li key={words} className="flex items-center gap-4 rounded-lg border border-grey/40 bg-white p-4 text-ink">
              <span aria-hidden="true" className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full ${circle}`}>
                <Icon className="size-5 text-white" strokeWidth={2.25} />
              </span>
              <span>
                {PROMISE_LEAD} <span className="font-display font-black">{words}</span>
              </span>
            </li>
          );
        }
        return (
          <li key={words} className="rounded-lg border border-grey/40 bg-white p-5 text-ink sm:p-6">
            <div className="flex items-center gap-4">
              <span aria-hidden="true" className={`inline-flex size-14 shrink-0 items-center justify-center rounded-full ${circle}`}>
                <Icon className="size-7 text-white" strokeWidth={2.25} />
              </span>
              <span aria-hidden="true" className="font-display text-5xl font-black leading-none">
                {i + 1}
              </span>
            </div>
            <p className="mt-4 text-sm font-bold">{PROMISE_LEAD}</p>
            <p className="mt-1 font-display text-2xl font-black leading-tight sm:text-3xl">{words}</p>
          </li>
        );
      })}
    </ol>
  );
}
