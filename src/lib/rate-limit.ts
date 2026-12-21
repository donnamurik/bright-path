import { headers } from "next/headers";
import { supabase as adminDb } from "@/lib/clients";
import { isDemoEmail } from "@/lib/demo";

/*
 * Rate limits: how often one network, login address or person can do
 * something that sends or posts. Counted in the database (private.rate_limits, through
 * public.rate_limit_hit), because the app runs on many servers at once. If the count can't be
 * checked, it lets the request through: a database hiccup shouldn't lock everyone out.
 * Server only.
 */

export const SLOW_DOWN = "You're sending a lot right now. Please wait a minute and try again.";

/** Limits: how many in how many seconds */
export const LIMITS = {
  // A whole Saturday room shares one Wi-Fi address, so this is only a ceiling against abuse
  // (Supabase also limits each email address itself) (code review)
  loginPerNetwork: { max: 100, seconds: 600 },
  chatPerPerson: { max: 20, seconds: 60 },
  postPerPerson: { max: 10, seconds: 600 },
  sendPerAdmin: { max: 10, seconds: 3600 },
} as const;

/**
 * Has this key gone over its limit? (counts this time too). Demo accounts (made-up
 * @messagebird.dev addresses) aren't limited: the automatic tests use them from one computer,
 * many times a minute. Pass their email as `demoEmail` to skip the count.
 */
export async function overLimit(key: string, limit: { max: number; seconds: number }, demoEmail?: string | null): Promise<boolean> {
  if (isDemoEmail(demoEmail ?? null)) return false;
  const { data, error } = await adminDb.rpc("rate_limit_hit", { p_key: key, p_max: limit.max, p_seconds: limit.seconds });
  if (error) {
    console.error("Checking a rate limit failed:", error.message);
    return false;
  }
  return data === false;
}

/** The visitor's network address (Vercel puts it first in x-forwarded-for), or "unknown" */
export async function networkKey(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
}
