import type { Role } from "@/lib/roles";

/**
 * Profile fields shared by the server and the browser.
 * Everything on a profile is optional: they decide what's on it.
 */

/** Bright Path's career fields, from the sign-up system registration (decided Nov 10). */
export const CAREER_FIELDS = [
  { value: "healthcare", label: "Healthcare & Life Sciences" },
  { value: "business", label: "Professional & Business Services" },
  { value: "tech", label: "Technology & Innovation" },
  { value: "creative", label: "Creative & Social Impact" },
  { value: "not_sure", label: "Not sure yet" },
] as const;

export type CareerField = (typeof CAREER_FIELDS)[number]["value"];

export function careerFieldLabel(value: string): string {
  return CAREER_FIELDS.find((f) => f.value === value)?.label ?? value;
}

/** Suggestions for the pronouns box (they can also type their own). */
export const PRONOUN_SUGGESTIONS = ["she/her", "she/they", "they/them", "he/him"];

export const LIMITS = { nickname: 30, pronouns: 30, bio: 300, interests: 200, askMeAbout: 100 } as const;

/** Only students have avatars; adults show their initials (decided Nov 10). */
export function usesAvatar(role: Role): boolean {
  return role === "student";
}

/**
 * The name shown to others: their nickname if they set one, otherwise their first name,
 * plus the last name as the database returns it ("R." for students seen by other students).
 */
export function displayName(p: { first_name: string; last_name: string; nickname?: string | null }): string {
  const first = p.nickname?.trim() || p.first_name;
  return `${first} ${p.last_name}`.trim();
}

/** "MA" for Maya Adams: shown for adults, and for students before they build an avatar. */
export function initials(p: { first_name: string; last_name: string; nickname?: string | null }): string {
  const first = (p.nickname?.trim() || p.first_name).charAt(0);
  return `${first}${p.last_name.charAt(0)}`.toUpperCase();
}

/**
 * LinkedIn links: mentors, facilitators and admins (Dec 6 and 12), and students 16 or
 * older, who tick "I'm 16 or older" first.
 * Never parents. Only a public LinkedIn profile page. The database checks the same pattern and
 * shows a student's link only with their tick (supabase/add-students-linkedin.sql).
 */
export function usesLinkedIn(role: Role): boolean {
  return role === "mentor" || role === "instructor" || role === "admin" || role === "student";
}

/** Students tick "I'm 16 or older" before adding a LinkedIn link (LinkedIn's own minimum age) */
export function needsAgeTick(role: Role): boolean {
  return role === "student";
}

/** A LinkedIn profile address, tidied to https://www.linkedin.com/in/<name>, or null if it isn't one */
export function cleanLinkedIn(value: string): string | null {
  const m = value.trim().match(/^(?:https?:\/\/)?(?:[a-z0-9-]{1,20}\.)?linkedin\.com\/in\/([A-Za-z0-9_%-]{3,100})(?:\/[a-z]{2})?\/?(?:[?#].*)?$/i);
  return m ? `https://www.linkedin.com/in/${m[1]}` : null;
}
