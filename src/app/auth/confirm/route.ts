import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Where the links in login (magic link) and invite emails land.
 * It checks the link with Supabase (real? not expired? not used already?),
 * logs the person in, and sends them on to the next page (usually /account).
 *
 * It understands both kinds of link Supabase can send:
 *  - ?code=…                      Supabase's standard emails (what we use now)
 *  - ?token_hash=…&type=…         our custom templates (supabase/templates/*.html)
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  // Only allow pages on THIS site (a path like "/account"), never another website.
  const nextParam = params.get("next") ?? "/account";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/account";

  const supabase = await createClient();

  if (code) {
    // Standard emails. Note: the link must be opened in the same browser
    // where the reset was requested.
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) redirect(next);
  } else if (tokenHash && type) {
    // Custom templates. These links work in any browser.
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) redirect(next);
  }

  // Missing, broken, expired or already-used link
  redirect("/auth/error");
}

