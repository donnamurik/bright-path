import type { Role } from "../src/lib/roles";

/**
 * The demo logins the accessibility tests use, one per role.
 * Emails are demo addresses from supabase/seed.sql. There are no passwords:
 * tests/auth.setup.ts logs in with a one-time link made with the Supabase secret key.
 */
export type TestAccount = {
  role: Role;
  email: string | undefined;
};

function account(role: Role, defaultEmail?: string): TestAccount {
  const key = role.toUpperCase();
  return { role, email: process.env[`A11Y_${key}_EMAIL`] ?? defaultEmail };
}

export const ACCOUNTS: TestAccount[] = [
  account("student", "delivered+studenta@messagebird.dev"),
  account("parent", "delivered+parent1@messagebird.dev"),
  account("instructor", "delivered+instructor1@messagebird.dev"), // shown as "facilitator"
  account("mentor", "delivered+mentor1@messagebird.dev"),
  account("admin", "delivered+admin1@messagebird.dev"), // "Avery Admin", demo only
];

/** Where each role's saved login goes (ignored by Git). */
export const authFile = (role: Role) => `playwright/.auth/${role}.json`;

/** Why a role is skipped, or null if it can run. */
export function skipReason(a: TestAccount): string | null {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    return "SUPABASE_URL and SUPABASE_SECRET_KEY are needed to log in (set them in .env.local)";
  }
  if (!a.email) return `A11Y_${a.role.toUpperCase()}_EMAIL is not set in .env.local`;
  return null;
}
