import type { Role } from "./roles";

/**
 * Who gets new-message alerts by default. No server code here, so the
 * settings page and tests can use it (tests/quiet-hours.unit.spec.ts).
 * setting is the person's own choice; null means they haven't chosen, so their role's default applies:
 * OFF for students and mentors (they turn them on: no pull-back, teen guidelines), ON for facilitators
 * and admins. Parents are never alerted: they aren't in chats.
 */
export function alertsOn(role: Role, setting: boolean | null): boolean {
  if (role === "parent") return false;
  if (setting !== null) return setting;
  return role === "instructor" || role === "admin";
}

/**
 * Texts are off everywhere until the US carrier registration is done and the Notification Settings
 * page offers a text choice (from the code review, Nov 28: nobody should get texts they
 * can't turn off in the app). Change to true then, and add the text choice to /settings.
 */
export const TEXTS_READY = false;
