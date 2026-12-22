import type { Role } from "./roles";

/**
 * Staff sign-in with Google (decided Nov 8 and again Nov 28: staff only).
 * Students, families and mentors keep the email login link. Whether students should ever have
 * Google sign-in is an open question.
 *
 * No server-only code here, so it's quick to test (tests/staff-google.unit.spec.ts).
 */

/** The organization's Google Workspace domain (change it to your own) */
export const STAFF_EMAIL_DOMAIN = "example.org";

/** Staff roles: admins and facilitators ("instructor" inside the code). Mentors are volunteers. */
export const STAFF_ROLES: readonly Role[] = ["admin", "instructor"];

/** Is this an @example.org address? (Not a look-alike such as example.org.example.com) */
export function isStaffEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const parts = email.trim().toLowerCase().split("@");
  return parts.length === 2 && parts[0] !== "" && parts[1] === STAFF_EMAIL_DOMAIN;
}

/**
 * May this Google login into the app? Only if:
 *  - the address is @example.org,
 *  - Google says the account belongs to the example.org Workspace (`hd`, its "hosted
 *    domain"), so a personal Google account made with a work address doesn't count, and
 *  - it belongs to an account that already exists with a staff role (invitation only).
 * `role` is null when the login has no account.
 */
export function staffGoogleAllowed(
  email: string | null | undefined,
  role: Role | null,
  hostedDomain: unknown,
): boolean {
  return (
    isStaffEmail(email) &&
    typeof hostedDomain === "string" &&
    hostedDomain.toLowerCase() === STAFF_EMAIL_DOMAIN &&
    role !== null &&
    STAFF_ROLES.includes(role)
  );
}

/** The login page's ?google= value when a Google login was turned away */
export const GOOGLE_REFUSED = "staff-only";
/** The login page's ?google= value when Google itself didn't finish (cancelled, or an error) */
export const GOOGLE_FAILED = "failed";
