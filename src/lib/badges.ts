import { supabase as adminDb } from "@/lib/clients";
import { createClient } from "@/lib/supabase/server";
import { localDay } from "@/lib/local-time";
import { badgeImage, type Badge } from "@/lib/badge-art";

export type { Badge } from "@/lib/badge-art";

/*
 * Badges. The sign-up system awards each Saturday's skill badge (attendance drives
 * it, about 2 hours after the session); the app only shows them and never awards one. The
 * season's badges are the Saturdays on the Schedule that have a skill (program_days), so if a
 * skill changes there (the Nov 21 skill is pending), the badge follows. Server only.
 */

/** The season's Saturdays that have a skill badge, in order. Throws if the database fails. */
async function seasonDays(): Promise<{ day: string; skill: string }[]> {
  const { data, error } = await adminDb.from("program_days").select("day, skill").not("skill", "is", null).order("day");
  if (error) {
    console.error("Loading the season's badges failed:", error.message);
    throw new Error("Loading the season's badges failed");
  }
  return (data ?? [])
    .filter((d) => typeof d.skill === "string" && d.skill.trim() !== "")
    .map((d) => ({ day: d.day as string, skill: (d.skill as string).trim() }));
}

type EarnedRow = { day: string; verify_url: string | null; earned_at: string };

/**
 * The season's badges, with what they have earned. An earned badge whose Saturday has no skill any
 * more (or if the season couldn't load) still shows, as "Bright Path badge" in a plain circle:
 * a badge they earned never quietly disappears (from the code review).
 */
function toBadges(days: { day: string; skill: string }[], earned: EarnedRow[]): Badge[] {
  const byDay = new Map(earned.map((e) => [e.day, e]));
  const today = localDay(new Date());
  const known = new Set(days.map((d) => d.day));
  const all = [
    ...days,
    ...earned.filter((e) => !known.has(e.day)).map((e) => ({ day: e.day, skill: "Bright Path badge" })),
  ].sort((a, b) => a.day.localeCompare(b.day));
  return all.map((d) => {
    const e = byDay.get(d.day);
    return {
      day: d.day,
      skill: d.skill,
      image: badgeImage(d.skill),
      upcoming: d.day > today,
      earned: e ? { verifyUrl: e.verify_url, earnedAt: e.earned_at } : null,
    };
  });
}

/**
 * Their season of badges for My Path: every Saturday's badge, earned or not yet. Only ever called
 * for the student themselves (or the demo student, for an admin using "View as"), so it reads with the
 * secret key. Throws if the database fails.
 */
export async function getMyBadges(studentId: string): Promise<{ badges: Badge[]; showOnProfile: boolean }> {
  const [days, earned, profile] = await Promise.all([
    seasonDays(),
    adminDb.from("earned_badges").select("day, verify_url, earned_at").eq("student_id", studentId),
    adminDb.from("profiles").select("show_badges").eq("id", studentId).maybeSingle(),
  ]);
  const error = earned.error ?? profile.error;
  if (error) {
    console.error("Loading their badges failed:", error.message);
    throw new Error("Loading their badges failed");
  }
  return {
    badges: toBadges(days, (earned.data ?? []) as EarnedRow[]),
    showOnProfile: !!profile.data?.show_badges,
  };
}

/**
 * The badges someone may see on a student's profile: read with the viewer's own login, so the
 * database decides (they and admins always; people who can see their profile only if they turned on
 * "Show my badges on my profile"). Only earned badges. [] if there are none to show or it fails.
 * viewingAs: an admin using "View as" another role. The admin's own login would show every badge,
 * so this follows the rule for the viewed role instead: only if they show them (the profile page
 * itself already decided who can be seen).
 */
export async function getProfileBadges(studentId: string, viewingAs: boolean): Promise<Badge[]> {
  let rows: EarnedRow[] | null = null;
  if (viewingAs) {
    const [shown, earned] = await Promise.all([
      adminDb.from("profiles").select("show_badges").eq("id", studentId).maybeSingle(),
      adminDb.from("earned_badges").select("day, verify_url, earned_at").eq("student_id", studentId),
    ]);
    if (shown.error || earned.error) {
      console.error("Loading profile badges failed:", (shown.error ?? earned.error)!.message);
      return [];
    }
    rows = shown.data?.show_badges ? ((earned.data ?? []) as EarnedRow[]) : [];
  } else {
    const supabase = await createClient();
    const { data, error } = await supabase.from("earned_badges").select("day, verify_url, earned_at").eq("student_id", studentId);
    if (error) {
      console.error("Loading profile badges failed:", error.message);
      return [];
    }
    rows = (data ?? []) as EarnedRow[];
  }
  if (rows.length === 0) return [];
  const days = await seasonDays().catch(() => []);
  return toBadges(days, rows).filter((b) => b.earned);
}
