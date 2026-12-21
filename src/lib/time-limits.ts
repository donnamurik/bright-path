import { cache } from "react";

/**
 * Time limits for requests to the database (Supabase) and to Bird. Without them,
 * a request with no answer waits forever: on Nov 12 the Profile page hung for 8 minutes.
 * With them, the request gives up after a few seconds, it's logged for staff (only what timed
 * out and for how long: never names, emails or phone numbers), and the page shows
 * "This is taking longer than usual" with a Try Again button (src/app/error.tsx).
 */

/** Any database request (data, login) */
export const DATABASE_LIMIT_MS = 10_000;
/** The login check that runs before every page (src/lib/supabase/proxy.ts): then the page carries on */
export const LOGIN_CHECK_LIMIT_MS = 5_000;
/** Each request to Bird (texts and emails) */
export const BIRD_LIMIT_MS = 15_000;

/** The name of an error thrown when a page can't be shown because something timed out */
export const TOOK_TOO_LONG = "TOOK_TOO_LONG";

/**
 * A note for this page visit: did any request time out? (React's cache keeps one per visit on
 * the server.) Outside a page visit it's a fresh note each time, which is harmless.
 */
const visitNote = cache(() => ({ timedOut: false }));

function noteTimeout() {
  try {
    visitNote().timedOut = true;
  } catch {
    // Not during a page visit (for example the login check before every page): nothing to note
  }
}

/** Did any request time out during this page visit? */
export function timedOutThisVisit(): boolean {
  try {
    return visitNote().timedOut;
  } catch {
    return false;
  }
}

/**
 * Call after a page has loaded its data: if anything timed out, stop and show the
 * "taking longer than usual" page (src/app/error.tsx) instead of half-empty content, such as
 * "No posts here yet" when the posts simply didn't arrive.
 */
export function throwIfTimedOut(): void {
  if (timedOutThisVisit()) throw new Error(TOOK_TOO_LONG);
}

/** Where a request went, without the details (no names, ids or filters): "/rest/v1/posts" */
function describe(input: RequestInfo | URL): string {
  try {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    return url.pathname;
  } catch {
    return "unknown";
  }
}

/**
 * TESTS ONLY: makes database data requests act as if the database never answered, so the
 * "taking longer than usual" page can be tested (tests/a11y.spec.ts). Turned on by a cookie,
 * and only in development (a developer's computer, and GitHub's tests): never on the live site or
 * previews, which run in production mode.
 */
export const SLOW_DATABASE_TEST_COOKIE = "test-slow-database";

async function slowDatabaseTest(input: RequestInfo | URL): Promise<boolean> {
  if (process.env.NODE_ENV === "production") return false;
  if (!describe(input).startsWith("/rest/v1/")) return false;
  try {
    const { cookies } = await import("next/headers");
    return (await cookies()).get(SLOW_DATABASE_TEST_COOKIE)?.value === "on";
  } catch {
    return false; // not during a page visit
  }
}

/**
 * A fetch that gives up after `ms` milliseconds. Pass it to the Supabase and Bird clients.
 * `what` names the service in the log ("Database", "Login check").
 */
export function fetchWithTimeLimit(ms: number, what: string): typeof fetch {
  return async (input, init) => {
    const limit = AbortSignal.timeout(ms);
    const signal = init?.signal ? AbortSignal.any([init.signal, limit]) : limit;
    try {
      if (await slowDatabaseTest(input)) {
        throw new DOMException("The test switch made this request time out", "TimeoutError");
      }
      return await fetch(input, { ...init, signal });
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        console.error(`${what} took longer than ${ms / 1000} seconds and was stopped (${describe(input)})`);
        noteTimeout();
      }
      throw error;
    }
  };
}
