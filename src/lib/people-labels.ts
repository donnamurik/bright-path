import { CAREER_FIELDS } from "@/lib/profile-fields";
import type { MentorKind, Role, Tier } from "@/lib/roles";

/**
 * Labels for the Bright Path tiers and mentor kinds (decided Nov 24 of
 * Oct 7). No server-only code here, so pages and the browser can use it.
 */
export const TIER_LABEL: Record<Tier, string> = {
  "9-10": "9th–10th Grade",
  "11-12": "11th–12th Grade",
};

export const MENTOR_KIND_LABEL: Record<MentorKind, string> = {
  industry: "Industry Mentor",
  college: "College Mentor",
};

/**
 * Who someone is, in words: "Industry Mentor" or "College Mentor" in
 * place of "mentor", "Peer Leader" in place of "student", and "Staff" in place of "admin" (Dec 3:
 * clearer for students and parents; exact job titles may come later). Null for
 * everyone else, so each page shows its usual role label. Admin-only screens (demo logins, the
 * account menu, action lines) keep "admin". Words, not only colors.
 */
export function personTag(person: { role: Role; mentor_kind?: MentorKind | null; is_peer_leader?: boolean | null }): string | null {
  if (person.role === "mentor" && person.mentor_kind) return MENTOR_KIND_LABEL[person.mentor_kind];
  if (person.role === "student" && person.is_peer_leader) return "Peer Leader";
  if (person.role === "admin") return "Staff";
  return null;
}

/**
 * The first mentor clearance step. The Bright Path site says every mentor, industry or
 * college, signs the affidavit ("Attestation of Good Moral Character"), with no paid background
 * check. The same for both kinds of mentor.
 */
export const SCREENING_LABEL = "Affidavit signed";

export const TIERS = Object.keys(TIER_LABEL) as Tier[];
export const MENTOR_KINDS = Object.keys(MENTOR_KIND_LABEL) as MentorKind[];

export function isTier(value: unknown): value is Tier {
  return typeof value === "string" && value in TIER_LABEL;
}

export function isMentorKind(value: unknown): value is MentorKind {
  return typeof value === "string" && value in MENTOR_KIND_LABEL;
}

/** A group's tier and cluster, for under its name: "11th–12th Grade · Technology & Innovation" */
export function groupLabel(group: { tier: Tier | null; cluster: string | null }): string | null {
  const parts = [
    group.tier ? TIER_LABEL[group.tier] : null,
    group.cluster ? (CAREER_FIELDS.find((f) => f.value === group.cluster)?.label ?? null) : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}
