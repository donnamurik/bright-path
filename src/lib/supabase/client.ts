import { createBrowserClient } from "@supabase/ssr";

/**
 * Supabase connection for BROWSER code (components marked "use client").
 * Not used yet — it's here for live features later, like class chat.
 * Only uses the two NEXT_PUBLIC_ values, which are safe in the browser.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    // Gives up after 10 seconds instead of waiting forever. A simple version, so no
    // server-only code (src/lib/time-limits.ts) ever ends up in the browser.
    {
      global: {
        fetch: (input, init) => {
          const limit = AbortSignal.timeout(10_000);
          return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit });
        },
      },
    }
  );
}

