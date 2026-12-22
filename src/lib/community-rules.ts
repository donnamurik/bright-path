import type { Role } from "@/lib/roles";

/**
 * Who can do what in Community (Settled Plan of Nov 10), in one place.
 * No server-only code here, so pages and the browser can use it too.
 */

// ---------------------------------------------------------------------------------------
// PARENT SETTINGS: waiting on the program director. To change one, change it here: nothing
// else needs to change. Parents never post (the Nov 4 and Nov 10 rule).
// ---------------------------------------------------------------------------------------

/**
 * Which posts parents can react to (❤️ 👏 ⭐), never comment on (Nov 28):
 *  - "off": none. Parents read only (the Nov 10 rule).
 *  - "child-and-staff": their own child's posts and posts by staff (facilitators and
 * admins, such as group photos and shout-outs), not other students' or mentors' posts. The
 *    middle ground, on for the demo until the program director decides.
 * - "all": every post they can see. Chosen on Dec 11.
 */
export type ParentReactions = "off" | "child-and-staff" | "all";
export const PARENT_REACTIONS: ParentReactions = "all";

/**
 * Parents can comment on posts written by staff (facilitators and admins), such as an
 * award announcement, but never on students' own posts. Off until the program director decides.
 */
export const PARENTS_CAN_COMMENT_ON_STAFF_POSTS = false;

// ---------------------------------------------------------------------------------------

/** Staff: Staff facilitators and admins (mentors are volunteers, not staff). */
export function isStaff(role: Role): boolean {
  return role === "instructor" || role === "admin";
}

/** Everyone except parents can post (parents read only). */
export function canPost(role: Role): boolean {
  return role !== "parent";
}

/**
 * Who can add a photo to a Community post. Mentors, facilitators and admins always.
 * Students (Dec 9) only once an admin has ticked their photo permission (from the organization's media
 * release), and each student's photo waits for a staff member before anyone else sees it.
 *  - "adult": add a photo, shown right away (after the text check)
 *  - "student": add a photo, held for a staff member
 *  - "ask": a student without photo permission: the form says who to ask
 *  - null: no photos (parents can't post)
 */
export type PhotoMode = "adult" | "student" | "ask" | null;

export function photoMode(profile: { role: Role; photo_permission?: boolean | null }): PhotoMode {
  if (profile.role === "mentor" || profile.role === "instructor" || profile.role === "admin") return "adult";
  if (profile.role === "student") return profile.photo_permission ? "student" : "ask";
  return null;
}

/**
 * Can this person comment on a post written by someone with postAuthorRole?
 * (The post must also be one they can see, and the poster mustn't have turned comments off.)
 */
export function canComment(role: Role, postAuthorRole: Role): boolean {
  if (role !== "parent") return true;
  return PARENTS_CAN_COMMENT_ON_STAFF_POSTS && isStaff(postAuthorRole);
}

/** The post someone wants to react to: who wrote it, and whether it's by one of the viewer's own children */
export type ReactTarget = { authorRole: Role; byMyChild: boolean };

/** Can this person react to this post? (It must also be one they can see.) */
export function canReact(role: Role, post: ReactTarget, setting: ParentReactions = PARENT_REACTIONS): boolean {
  if (role !== "parent") return true;
  if (setting === "all") return true;
  if (setting === "child-and-staff") return post.byMyChild || isStaff(post.authorRole);
  return false;
}

/**
 * The line parents see under the Community heading, worded positively (Nov 28): it's the
 * students' space, and what they can do there depends on PARENT_REACTIONS.
 */
export function parentCommunityNote(setting: ParentReactions = PARENT_REACTIONS): string {
  const start = "Community is the students’ space to share and cheer each other on. You can read every post.";
  if (setting === "child-and-staff")
    return `${start} Show your support with a reaction on your child’s posts and on posts from the Bright Path team.`;
  if (setting === "all") return `${start} Show your support with a reaction on any post.`;
  return start;
}

/** The reactions, in the order they're shown. Saved in the database by name. */
export const REACTIONS = [
  { kind: "heart", emoji: "❤️", label: "Heart" },
  { kind: "clap", emoji: "👏", label: "Clap" },
  { kind: "star", emoji: "⭐", label: "Star" },
] as const;

export type ReactionKind = (typeof REACTIONS)[number]["kind"];

export function isReactionKind(value: unknown): value is ReactionKind {
  return REACTIONS.some((r) => r.kind === value);
}

/** The longest comment (the database allows 1,000 characters) */
export const COMMENT_LIMIT = 1000;

/**
 * Report reasons, in the order they're shown. Saved in the database by name.
 * "safety" also emails the admins right away, like a safety alert.
 */
export const REPORT_REASONS = [
  // label: the choice in the Report form (a sentence); title: the heading on Review (title case)
  { reason: "unkind", label: "It's unkind or bullying", title: "Unkind or Bullying" },
  { reason: "safety", label: "I'm worried someone isn't safe", title: "Worried Someone Isn't Safe" },
  { reason: "personal", label: "Someone shared personal information", title: "Personal Information Shared" },
  { reason: "other", label: "Something else", title: "Something Else" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["reason"];

export function isReportReason(value: unknown): value is ReportReason {
  return REPORT_REASONS.some((r) => r.reason === value);
}

/** The longest note on a report (the database allows 500 characters) */
export const REPORT_NOTE_LIMIT = 500;

/** Anyone logged in can report, parents included (it's about safety), except their own items. */
export function canReport(viewerId: string, authorId: string): boolean {
  return viewerId !== authorId;
}

/**
 * Block, as part of Report. There's no Mute: Bright Path is a small
 * community, so we don't add quiet ways to tune people out. When a student reports another
 * student's post or comment, they can also block that student while staff look into it.
 * A block works both ways (they no longer see each other's posts and comments, so neither can
 * reply), nobody is told, and staff see it with the report on the Review tab.
 * Nobody can block staff or mentors: adults' posts always reach every student, and a concern
 * about an adult goes through Report.
 */
export function canBlock(role: Role, otherRole: Role): boolean {
  return role === "student" && otherRole === "student";
}
