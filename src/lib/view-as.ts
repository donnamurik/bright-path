import type { Role } from "@/lib/roles";

/**
 * "View as" for admins: an admin can see the app the way a parent, student,
 * facilitator or mentor sees it, using a demo person's data, read-only.
 * Plain values only, so both server and browser code can use this file.
 */

/** The cookie that holds which role an admin is viewing as. Only honored for real admins. */
export const VIEW_AS_COOKIE = "view_as";

/** The roles an admin can view as, in the order the dropdown shows them. */
export const VIEWABLE_ROLES = ["parent", "student", "instructor", "mentor"] as const satisfies readonly Role[];

export type ViewableRole = (typeof VIEWABLE_ROLES)[number];

export function isViewableRole(value: unknown): value is ViewableRole {
  return typeof value === "string" && (VIEWABLE_ROLES as readonly string[]).includes(value);
}
