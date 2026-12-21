import { test as setup, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { ACCOUNTS, authFile, skipReason } from "./accounts";
import { RULES_VERSION } from "../src/lib/community-rules-text";

/**
 * Logs in once as each role and saves the login, so the scans don't log in on every page.
 * No passwords: we ask Supabase for a one-time login link with the secret key
 * (no email is sent) and open it, the same way a magic link from an email works.
 *
 * On GitHub, the computer and phone tests run on two machines at the same time, and each
 * logs in. Supabase keeps only the newest link per account, so one machine's request can
 * cancel the other's (decided Nov 19, from the code review). So: the login page is opened
 * first (the server is ready before a link exists), each link is used straight away, and a
 * cancelled link is retried with a fresh one, up to 3 times.
 */
const TRIES = 3;

for (const account of ACCOUNTS) {
  setup(`log in as ${account.role}`, async ({ page }) => {
    const reason = skipReason(account);
    setup.skip(reason !== null, reason ?? "");

    const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // The demo accounts have already agreed to the community rules, so the scans see
    // the pages themselves, not the rules page every login is sent to first. The first-login
    // flow has its own test, with its own temporary account ("Community rules" in a11y.spec.ts).
    const { error: rulesError } = await admin
      .from("profiles")
      .update({ rules_version: RULES_VERSION, rules_accepted_at: new Date().toISOString() })
      // "_" and "%" escaped, so this matches only this address (from the code review)
      .ilike("email", account.email!.replace(/[\\%_]/g, (c) => `\\${c}`));
    expect(rulesError, `Couldn't mark the ${account.role} demo account as agreeing to the rules`).toBeNull();

    // The first visit can take a while on a fresh server; do it before any link exists
    await page.goto("/login");

    for (let attempt = 1; attempt <= TRIES; attempt++) {
      const { data, error } = await admin.auth.admin.generateLink({
        type: "magiclink",
        email: account.email!,
      });
      expect(error, `Couldn't make a login link for the ${account.role} demo account`).toBeNull();

      const tokenHash = data.properties!.hashed_token;
      await page.goto(`/auth/confirm?token_hash=${encodeURIComponent(tokenHash)}&type=email&next=/account`);

      // A working link lands on /account; a cancelled or broken one goes to /auth/error
      await page.waitForURL(/\/(account|auth\/error)/, { timeout: 30_000 });
      if (/\/account/.test(page.url())) break;
      if (attempt === TRIES) {
        await expect(page, `Login failed for the ${account.role} demo account`).toHaveURL(/\/account/);
      }
      // Wait a moment (a different length on each machine), then try a fresh link
      await page.waitForTimeout(1_000 + Math.floor(Math.random() * 2_000));
    }

    await page.context().storageState({ path: authFile(account.role) });
  });
}
