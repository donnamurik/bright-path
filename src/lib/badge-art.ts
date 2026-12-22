/**
 * Skill badges. Each badge is drawn by the badge grid as a plain circle with the skill name,
 * so no image files are needed. badgeImage stays as the place to plug in artwork later
 * (return a path under public/ for a skill). No server-only code here.
 */

/** The button image for a skill, or null to show the skill name in a circle */
export function badgeImage(skill: string): string | null {
  void skill;
  return null;
}

export type Badge = {
  /** The Saturday, "2026-10-03" */
  day: string;
  skill: string;
  /** The button image, or null for a skill without one */
  image: string | null;
  /** The Saturday hasn't happened yet */
  upcoming: boolean;
  /** Earned: the link to it on the sign-up system (where students 16 and older can add it to LinkedIn) */
  earned: { verifyUrl: string | null; earnedAt: string } | null;
};

/** "Oct 3", for a Saturday written "2026-10-03" */
export function badgeDate(day: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(new Date(`${day}T12:00:00Z`));
}
