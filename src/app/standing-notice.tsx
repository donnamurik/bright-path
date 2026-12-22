import { pausedNotice } from "@/lib/consequences";
import type { Profile } from "@/lib/roles";
import { getPausedUntil } from "@/lib/standing";

/**
 * On the Community page, for a suspended student (part 2): that their posting is
 * paused, and until when. They can still read everything and use Report. Shown on the page,
 * not in the layout, because pages refresh on every visit, so a lifted pause never lingers.
 * The wording is a placeholder for the program director (src/lib/consequences.ts).
 */
export async function PausedNotice({ profile }: { profile: Profile }) {
  const pausedUntil = await getPausedUntil(profile);
  if (!pausedUntil) return null;
  const paused = pausedNotice(pausedUntil);
  return (
    <aside aria-labelledby="paused-notice" className="mt-6 rounded-lg border-2 border-ink/40 bg-cream p-4 text-ink">
      <h2 id="paused-notice" className="font-bold">
        {paused.title}
      </h2>
      <p className="mt-1">{paused.body}</p>
    </aside>
  );
}
