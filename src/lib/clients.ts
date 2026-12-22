import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { BirdClient, BirdConnectionError, BirdTimeoutError } from "@messagebird/sdk";
import { BIRD_LIMIT_MS, DATABASE_LIMIT_MS, fetchWithTimeLimit } from "@/lib/time-limits";

// One shared connection each for Bird, Supabase and Claude,
// so every route doesn't have to set them up again.
// Each request gives up after a time limit instead of waiting forever.

/** How long the Claude moderation check may take, per try, before the message is held instead */
export const CLAUDE_LIMIT_MS = 8_000;

/**
 * Claude, for the moderation check in src/lib/moderate.ts. Null when ANTHROPIC_API_KEY isn't set,
 * which turns that check off. The key is passed in directly, so no other saved login on the
 * machine is ever picked up. One retry, so a brief hiccup doesn't hold a message.
 */
export const claude = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: CLAUDE_LIMIT_MS, maxRetries: 1 })
  : null;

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
