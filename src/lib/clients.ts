import { createClient } from "@supabase/supabase-js";
import { BirdClient, BirdConnectionError, BirdTimeoutError } from "@messagebird/sdk";
import { BIRD_LIMIT_MS, DATABASE_LIMIT_MS, fetchWithTimeLimit } from "@/lib/time-limits";

// One shared Bird connection and one shared Supabase connection,
// so every route doesn't have to set them up again.
// Each request gives up after a time limit instead of waiting forever.

/**
 * Bird: each request gives up after 15 seconds (instead of 60) and tries once more. Retrying a
 * send is safe: Bird gives each send one "send once" key and reuses it on the retry, so a family
 * is never texted twice by a retry.
 */
export const bird = new BirdClient({ apiKey: process.env.BIRD_API_KEY!, timeout: BIRD_LIMIT_MS, maxRetries: 1 });

/**
 * What to save and show when a send fails. If Bird didn't answer in time, or the connection
 * dropped, it may still have gone out: "not confirmed", never "sent", and check before resending.
 */
export function sendFailure(err: unknown): string {
  return err instanceof BirdTimeoutError || err instanceof BirdConnectionError
    ? "Not confirmed as sent: Bird didn't answer in time. Check the Message Log before sending again."
    : String(err);
}

export const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
  global: { fetch: fetchWithTimeLimit(DATABASE_LIMIT_MS, "Database") },
});
