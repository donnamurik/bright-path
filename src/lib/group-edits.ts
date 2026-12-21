import { canEditGroup } from "@/lib/groups";
import { moderate } from "@/lib/moderate";
import { REASONS, type CheckAllowances } from "@/lib/moderation";
import { getEditor, type Profile } from "@/lib/roles";

/**
 * Shared by the group edits and the project edits, on the server only.
 * (Kept out of the "use server" files so these aren't actions the browser could call.)
 */

/**
 * The automatic check on one text, whoever wrote it (decided Nov 22). Recorded as kind
 * "group" with `where` starting "group <id>", so anything held shows on Review as a group plan
 * alert. null if the text is fine; otherwise why it wasn't saved.
 */
export async function checkGroupText(
  profile: Profile,
  text: string,
  where: string,
  allow: CheckAllowances,
): Promise<string | null> {
  if (!text) return null;
  const check = await moderate({ text, kind: "group", authorId: profile.id, where, allow });
  if (check.outcome === "sent") return null;
  if (check.category === "safety") return check.reason ?? REASONS.safety;
  if (check.outcome === "blocked") return check.reason ?? REASONS.language;
  return "This wasn't saved because part of it may be unkind. Please change it and save again.";
}

/**
 * The person saving, if they may change this group: its facilitators, its mentors and admins.
 * "View as" is read-only. Otherwise a plain reason.
 */
export async function groupEditor(classId: string, { teamProject = false } = {}): Promise<Profile | string> {
  const editor = await getEditor();
  if ("error" in editor) return editor.error;
  if (!(await canEditGroup(editor.profile, classId, { teamProject }))) return "Only this group's facilitators, mentors and admins can change it.";
  return editor.profile;
}
