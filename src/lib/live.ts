import { createHmac } from "node:crypto";

/**
 * Live updates (chosen Dec 19: the Realtime "nudge"). When something changes in a
 * chat or a parent inbox, the server sends that page's channel a nudge with NO message in it, only
 * "something changed". The open page then reloads through the same server checks as always (blocks,
 * removed messages, cleared mentors, other groups), so nobody is ever sent anything they couldn't
 * already see. No database rules change.
 *
 * Each channel's name is coded with a server secret, so it can't be worked out from a group's or
 * person's ID: only a page someone is allowed to open gives it to them. Even so a nudge says nothing
 * about who wrote what.
 *
 * Sending never holds up or breaks the action that called it: it gives up after 3 seconds and only
 * logs a failure. If it fails, the page still catches up on "Check for new messages" or a refresh.
 */

type Place =
  | { group: string }
  | { direct: string }
  /** A parent's inbox */
  | { parent: string }
  /** Staff's "Sent" page (who has seen and reacted) */
  | { parentsSent: true };

function placeKey(place: Place): string {
  if ("group" in place) return `group:${place.group}`;
  if ("direct" in place) return `direct:${place.direct}`;
  if ("parent" in place) return `parent:${place.parent}`;
  return "parents-sent";
}

/** The coded channel name for a page (given to the page only after its usual access checks) */
export function liveTopic(place: Place): string {
  const code = createHmac("sha256", process.env.SUPABASE_SECRET_KEY!).update(`live-nudge:${placeKey(place)}`).digest("hex");
  return `live-${code.slice(0, 40)}`;
}

/** Nudge one or more pages to reload. Never throws. */
export async function nudge(places: Place[]): Promise<void> {
  if (places.length === 0) return;
  try {
    const res = await fetch(`${process.env.SUPABASE_URL}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: process.env.SUPABASE_SECRET_KEY!,
        Authorization: `Bearer ${process.env.SUPABASE_SECRET_KEY!}`,
      },
      body: JSON.stringify({
        messages: places.map((p) => ({ topic: liveTopic(p), event: "changed", payload: {}, private: false })),
      }),
      signal: AbortSignal.timeout(3_000),
    });
    if (!res.ok) console.error("A live update nudge wasn't sent:", res.status);
  } catch (err) {
    console.error("A live update nudge wasn't sent:", String(err).slice(0, 120));
  }
}
