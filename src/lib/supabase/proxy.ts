import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { fetchWithTimeLimit, LOGIN_CHECK_LIMIT_MS } from "@/lib/time-limits";
import { PATH_HEADER } from "@/lib/community-rules-text";

/**
 * The request's headers, plus which page is being opened: getCurrentProfile in
 * src/lib/roles.ts uses it to send anyone who hasn't agreed to the community rules to the
 * welcome steps (/welcome, then /rules), except on those two pages and logging in
 * (rulesExempt in src/lib/community-rules-text.ts). Always set here, so a browser can't send its own.
 * Built from request.headers each time, so it includes any renewed login cookie.
 */
function withPath(request: NextRequest): Headers {
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, request.nextUrl.pathname);
  return headers;
}

/**
 * Runs before every page (called from src/proxy.ts).
 * It checks the login cookie and quietly renews it when it's about to expire,
 * so people don't get logged out unexpectedly.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request: { headers: withPath(request) } });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          // Update the cookie for this request and for the browser
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request: { headers: withPath(request) } });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
          // Make sure no one else's browser is ever served this response
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
      // The login check gives up after 5 seconds, so a slow database never holds up a page
      //. The page then checks the login itself.
      global: { fetch: fetchWithTimeLimit(LOGIN_CHECK_LIMIT_MS, "Login check") },
    }
  );

  // Asking "who is logged in?" is what triggers the renewal. Don't remove it.
  // If it fails or times out, the page carries on: renewing can wait until the next visit.
  try {
    await supabase.auth.getUser();
  } catch (error) {
    console.error("The login check before the page failed:", error instanceof Error ? error.name : "unknown");
  }

  return response;
}

