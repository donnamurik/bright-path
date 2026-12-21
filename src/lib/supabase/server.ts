import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { DATABASE_LIMIT_MS, fetchWithTimeLimit } from "@/lib/time-limits";

/**
 * Supabase connection for SERVER code (pages, layouts, server actions).
 * It reads the login cookie, so Supabase knows who is logged in.
 *
 * Uses the PUBLIC (publishable) key: what a logged-in person can see is
 * controlled by the database's security rules, not by this key.
 * (Admin-level server work still uses src/lib/clients.ts with the secret key.)
 */
export async function createClient() {
  // Wait for a real visitor. Checking a login uses the current time, so Next.js
  // must never try to prepare it ahead of time.
  await connection();
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Pages can't change cookies while rendering. That's fine:
            // src/proxy.ts refreshes the login cookie on every visit.
          }
        },
      },
      // Gives up after 10 seconds instead of waiting forever
      global: { fetch: fetchWithTimeLimit(DATABASE_LIMIT_MS, "Database") },
    }
  );
}
