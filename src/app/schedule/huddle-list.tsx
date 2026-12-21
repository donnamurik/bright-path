import { Video } from "lucide-react";
import { huddleDate, type Huddle, type HuddleWho } from "@/lib/huddles";

/**
 * Upcoming huddles on the Schedule (Dec 15): for mentors, peer leaders, facilitators and
 * admins, each person sees only the times they attend. Teal edge: a meeting, not a Saturday. No
 * note about how huddles work (Dec 16: they know this).
 */
export function HuddleList({ huddles, who }: { huddles: Huddle[]; who: HuddleWho[] }) {
  if (who.length === 0) return null;
  return (
    <section aria-labelledby="huddles-heading" className="mt-10">
      <h2 id="huddles-heading" className="font-display text-2xl font-black text-ink">
        Huddles
      </h2>
      {huddles.length === 0 ? (
        <p className="mt-4 text-ink">No huddles are planned right now.</p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {huddles.map((h) => (
            <li key={h.saturday} className="flex items-start gap-3 rounded-lg border border-grey/40 border-l-4 border-l-teal bg-white p-4 text-ink">
              <Video aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-teal" />
              <div>
                <p className="font-bold">
                  <time dateTime={h.day}>{huddleDate(h.day)}</time>, virtual
                </p>
                <ul className="mt-1">
                  {h.times.map((t) => (
                    <li key={t.who}>
                      {who.length > 1 ? <span className="font-bold">{t.who === "mentors" ? "Mentors" : "Peer leaders"}:</span> : null}{" "}
                      {t.time}
                    </li>
                  ))}
                </ul>
                <p className="mt-1">
                  Before <time dateTime={h.saturday}>{huddleDate(h.saturday)}</time>
                  {h.title ? `: ${h.title}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
