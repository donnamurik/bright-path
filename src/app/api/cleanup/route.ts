import { timingSafeEqual } from "node:crypto";
import { runCleanup } from "@/lib/data-cleanup";

/** Compares the secret without leaking how much of a guess was right (by how long it takes) */
function sameSecret(given: string | null, secret: string): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * The daily clean-up: Vercel's scheduler calls this once a day (vercel.json). Only
 * with the CRON_SECRET that Vercel sends ("Authorization: Bearer <CRON_SECRET>"); without it, or
 * if CRON_SECRET isn't set, nothing runs. Returns counts only, never anyone's details.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !sameSecret(request.headers.get("authorization"), secret)) {
    return Response.json({ error: "Not allowed" }, { status: 401 });
  }
  const result = await runCleanup();
  if (!result) return Response.json({ error: "The clean-up failed. See the server log." }, { status: 500 });
  return Response.json({ ok: true, photosRemoved: result.photos });
}
