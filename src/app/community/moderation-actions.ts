"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActingAdmin } from "@/lib/admin";
import { blockedEitherWay, saveBlock } from "@/lib/blocks";
import { supabase as adminDb } from "@/lib/clients";
import { findVisiblePost } from "@/lib/community";
import { findVisibleMessage } from "@/lib/chat";
import { canBlock, canReport, isReportReason, REPORT_NOTE_LIMIT } from "@/lib/community-rules";
import { alertStaff } from "@/lib/moderate";
import { removePhoto } from "@/lib/photos";
import { getEditor, type Profile, type Role } from "@/lib/roles";
import { cleanText, isUuid } from "@/lib/text";

/**
 * Reports and admin moderation in Community.
 *  - Anyone logged in can report a post or comment they can see (not their own), once.
 *    "I'm worried someone isn't safe" emails the admins right away (no names or text).
 *  - A student reporting another student can also block them: saved with the report,
 *    so staff see it on Review. Then they go back to Community, where they no longer see
 *    each other's posts and comments, with a message at the top (block-notice.tsx).
 *  - Admins hide visible posts and comments, show hidden ones again, remove them for good,
 *    or mark a report "no action needed".
 *  - Every admin action is recorded in moderation_actions (the audit log), and only
 *    actions that really happened are recorded: if the record can't be saved, the action is
 *    undone (or, for a removal, not done); if the item already changed (two admins at once),
 *    nothing is recorded.
 *  - Items automatic moderation is checking ("held") wait for a staff decision in the review
 *    queue: Allow (published), Hide or Remove. Nothing held is ever published without
 *    a staff member choosing it, and the decision is also saved on the automatic check.
 *  - Removing a post also removes its photo from storage, and its comments.
 *  - Saved with the secret key, after checking who's asking. "View as" is read-only.
 */

type Kind = "post" | "comment";

function isKind(value: unknown): value is Kind {
  return value === "post" || value === "comment";
}

const table = (kind: Kind) => (kind === "post" ? "posts" : "comments");

/**
 * The item, if this person can see it: a visible post, or a visible comment on one, with no
 * block between them and its writer, either way.
 */
async function findVisibleItem(profile: Profile, kind: Kind, id: string) {
  if (!isUuid(id)) return null;
  if (kind === "post") {
    const post = await findVisiblePost(profile, id);
    return post
      ? { postId: post.id, commentId: null, authorId: post.authorId, authorRole: post.authorRole, content: post.body }
      : null;
  }
  const { data: comment } = await adminDb
    .from("comments")
    .select("id, post_id, author_id, body, status")
    .eq("id", id)
    .maybeSingle();
  if (!comment || comment.status !== "visible") return null;
  const post = await findVisiblePost(profile, comment.post_id as string);
  if (!post) return null;
  const { data: author } = await adminDb.from("profiles").select("role").eq("id", comment.author_id).maybeSingle();
  const authorRole = ((author?.role as Role | undefined) ?? "student") as Role;
  if (await blockedEitherWay(profile, { id: comment.author_id as string, role: authorRole })) return null;
  return {
    postId: comment.post_id as string,
    commentId: comment.id as string,
    authorId: comment.author_id as string,
    authorRole,
    content: comment.body as string,
  };
}

export type ReportState = { message: string | null; error: string | null; done: boolean };

/**
 * The page the Report form was on, to come back to after a block: Community (with its group
 * filter), a group chat or a one-on-one conversation.
 */
function communityPage(value: FormDataEntryValue | null): string {
  if (typeof value !== "string") return "/community";
  if (/^\/community(\?group=[0-9a-f-]{36})?$/i.test(value)) return value;
  if (/^\/messages\/(group|direct)\/[0-9a-f-]{36}$/i.test(value)) return value;
  return "/community";
}

/** A chat message they can see, as a reportable item */
async function findVisibleChatItem(profile: Profile, id: string) {
  if (!isUuid(id)) return null;
  const message = await findVisibleMessage(profile, id);
  if (!message || !message.authorId) return null;
  // If the writer's role can't be read, nothing is reported (never guess "student": that would
  // let a student block an adult, code review Nov 25)
  const { data: author, error } = await adminDb.from("profiles").select("role").eq("id", message.authorId).maybeSingle();
  if (error || !author) return null;
  return {
    messageId: message.id,
    authorId: message.authorId,
    authorRole: author.role as Role,
    content: message.body,
  };
}

/**
 * Someone reports a post or comment. A copy of the text is kept with the report.
 * A student reporting another student can also block them ("block" ticked in the form).
 */
export async function reportItem(_previous: ReportState, formData: FormData): Promise<ReportState> {
  const fail = (error: string): ReportState => ({ message: null, error, done: false });
  const kind = formData.get("kind");
  const id = String(formData.get("id") ?? "");
  const reason = formData.get("reason");
  const note = cleanText(formData.get("note"));
  const wantsBlock = formData.get("block") === "on";

  const editor = await getEditor();
  if ("error" in editor) return fail(editor.error);
  const { profile } = editor;

  if (!isKind(kind) && kind !== "message") return fail("Something went wrong. Please try again.");
  if (!isReportReason(reason)) return fail("Please choose what's wrong.");
  if (note.length > REPORT_NOTE_LIMIT) return fail(`The note needs to be ${REPORT_NOTE_LIMIT} characters or fewer.`);

  // A chat message or a Community post or comment
  const chat = kind === "message" ? await findVisibleChatItem(profile, id) : null;
  const found = kind === "message" ? null : await findVisibleItem(profile, kind, id);
  const item = chat
    ? { postId: null, commentId: null, messageId: chat.messageId, authorId: chat.authorId, authorRole: chat.authorRole, content: chat.content }
    : found
      ? { ...found, messageId: null }
      : null;
  if (!item) return fail("That isn't available any more.");
  if (!canReport(profile.id, item.authorId)) return fail("You can't report your own post, comment or message.");
  // Only student to student (the form offers it only then; checked again here)
  const block = wantsBlock && canBlock(profile.role, item.authorRole);

  const { data, error } = await adminDb
    .from("reports")
    .insert({
      reporter_id: profile.id,
      kind,
      post_id: item.postId,
      comment_id: item.commentId,
      message_id: item.messageId,
      author_id: item.authorId,
      content: item.content,
      reason,
      note: note || null,
      also_blocked: block,
    })
    .select("id")
    .single();

  if (error && error.code !== "23505") {
    console.error("Saving a report failed:", error.message);
    return fail("Something went wrong, and your report wasn't sent. Please try again.");
  }
  // 23505: this person already reported this item (one report each)
  const already = !!error;
  const thanks = already
    ? "You already reported this. A staff member will look at it."
    : "Thank you. A staff member will look at this.";

  if (!already) {
    if (reason === "safety") await alertStaff(data!.id as string, "reported");
    revalidatePath("/admin/review");
  }
  if (!block) return { message: thanks, error: null, done: true };

  let reportId: string;
  if (already) {
    // They're adding a block to their earlier report. If staff already closed it, it opens again
    // (with the block), so staff see the new information on Review.
    const { data: earlier } = await adminDb
      .from("reports")
      .select("id")
      .eq("reporter_id", profile.id)
      .eq("kind", kind)
      .eq(
        kind === "message" ? "message_id" : kind === "post" ? "post_id" : "comment_id",
        item.messageId ?? item.commentId ?? item.postId,
      )
      .maybeSingle();
    if (!earlier) return { message: thanks, error: null, done: true };
    reportId = earlier.id as string;
  } else {
    reportId = data!.id as string;
  }

  if (!(await saveBlock(profile.id, item.authorId, reportId))) {
    // No block after all: the report mustn't say there is one
    if (!already) await adminDb.from("reports").update({ also_blocked: false }).eq("id", reportId);
    return { message: `${thanks} Blocking didn't work this time. Please talk to a staff member.`, error: null, done: true };
  }
  if (already) {
    const { error: reopenError } = await adminDb
      .from("reports")
      .update({ also_blocked: true, status: "open", resolved_at: null, resolved_by: null })
      .eq("id", reportId);
    if (reopenError) console.error("Reopening a report with a block failed:", reopenError.message);
    revalidatePath("/admin/review");
  }
  revalidatePath("/community");
  revalidatePath("/blocked");
  const back = communityPage(formData.get("back"));
  revalidatePath(back.split("?")[0]);
  redirect(`${back}${back.includes("?") ? "&" : "?"}done=blocked`);
}

// ---------------------------------------------------------------------------------------
// Admin actions
// ---------------------------------------------------------------------------------------

const TRY_AGAIN = "Something went wrong, and nothing was changed. Please try again.";

/** The admin who's asking, or null (not an admin, or using "View as"). */
const getAdmin = getActingAdmin;

async function loadItem(kind: Kind, id: string) {
  if (!isUuid(id)) return null;
  const { data } =
    kind === "post"
      ? await adminDb.from("posts").select("id, author_id, body, status, image_url, moderation_check_id").eq("id", id).maybeSingle()
      : await adminDb.from("comments").select("id, author_id, body, status, moderation_check_id").eq("id", id).maybeSingle();
  if (!data) return null;
  return {
    id: data.id as string,
    authorId: data.author_id as string,
    content: data.body as string,
    status: data.status as string,
    imagePath: ((data as { image_url?: string | null }).image_url ?? null) as string | null,
    /** The automatic check that held it, if any (moderation_checks) */
    checkId: (data.moderation_check_id as string | null) ?? null,
  };
}

/**
 * Records the staff decision on a held item's automatic check (allow, hide or remove), for
 * the moderation records. Only the first decision counts.
 */
async function markCheck(admin: Profile, checkId: string | null, decision: "allow" | "hide" | "remove") {
  if (!checkId) return;
  const { error } = await adminDb
    .from("moderation_checks")
    .update({ reviewed_at: new Date().toISOString(), reviewed_by: admin.id, review_action: decision })
    .eq("id", checkId)
    .is("reviewed_at", null);
  if (error) console.error("Recording a review decision failed:", error.message);
}

/** Saves the audit record. Returns its id, or null if it couldn't be saved. */
async function record(
  admin: Profile,
  action: "hide" | "show" | "remove" | "dismiss" | "allow",
  kind: Kind | "message",
  item: { id: string; authorId: string | null; content: string | null },
  reportId?: string,
): Promise<string | null> {
  const { data, error } = await adminDb
    .from("moderation_actions")
    .insert({
      admin_id: admin.id,
      action,
      kind,
      item_id: item.id,
      author_id: item.authorId,
      content: action === "show" || action === "dismiss" ? null : item.content,
      report_id: reportId ?? null,
    })
    .select("id")
    .single();
  if (error) {
    console.error("Recording an admin action failed:", error.message);
    return null;
  }
  return data.id as string;
}

/** Removes an audit record again, when the action it describes didn't happen. */
async function unrecord(recordId: string) {
  const { error } = await adminDb.from("moderation_actions").delete().eq("id", recordId);
  if (error) console.error("Removing an audit record failed:", error.message);
}

/**
 * Closes the OPEN reports about an item (hide or remove: "actioned"), or about the comments
 * of a removed post. The one place reports are closed, apart from dismissReport.
 */
async function closeReports(admin: Profile, about: { kind: Kind; id: string } | { commentIds: string[] }) {
  let query = adminDb
    .from("reports")
    .update({ status: "actioned", resolved_at: new Date().toISOString(), resolved_by: admin.id })
    .eq("status", "open");
  if ("commentIds" in about) {
    if (about.commentIds.length === 0) return;
    query = query.in("comment_id", about.commentIds);
  } else {
    query = query.eq("kind", about.kind).eq(about.kind === "post" ? "post_id" : "comment_id", about.id);
  }
  const { error } = await query;
  if (error) console.error("Closing reports failed:", error.message);
}

function refresh() {
  revalidatePath("/community");
  revalidatePath("/admin/review");
}

/**
 * Admin: hide a post or comment, visible or being checked ("held", from the review queue).
 * Its writer sees "Hidden by staff"; a photo is kept for review. Hiding a held
 * item is a staff decision on it, so "Show again" later is a staff decision too.
 */
export async function hideItem(kind: string, id: string): Promise<string | null> {
  const admin = await getAdmin();
  if (!admin || !isKind(kind)) return "Only admins can do this.";
  const item = await loadItem(kind, id);
  if (!item) return "That isn't there any more.";
  if (item.status !== "visible" && item.status !== "held") return "That's already hidden.";
  const was = item.status;

  const { data: changed, error } = await adminDb
    .from(table(kind))
    .update({ status: "hidden" })
    .eq("id", id)
    .eq("status", was)
    .select("id");
  if (error) {
    console.error("Hiding failed:", error.message);
    return TRY_AGAIN;
  }
  if (!changed?.length) return "That changed in the meantime. Please reload the page.";

  if (!(await record(admin, "hide", kind, item))) {
    // No record, no action: put it back as it was
    await adminDb.from(table(kind)).update({ status: was }).eq("id", id).eq("status", "hidden");
    return TRY_AGAIN;
  }
  if (was === "held") await markCheck(admin, item.checkId, "hide");
  await closeReports(admin, { kind, id });
  refresh();
  return null;
}

/**
 * Admin: allow a post or comment that automatic moderation held ("being checked"): it's
 * published, as its writer wrote it. Recorded in the audit log, with a copy of the
 * text, and on the automatic check.
 */
export async function allowItem(kind: string, id: string): Promise<string | null> {
  const admin = await getAdmin();
  if (!admin || !isKind(kind)) return "Only admins can do this.";
  const item = await loadItem(kind, id);
  if (!item) return "That isn't there any more.";
  if (item.status !== "held") return "Only posts and comments being checked can be allowed.";

  const { data: changed, error } = await adminDb
    .from(table(kind))
    .update({ status: "visible" })
    .eq("id", id)
    .eq("status", "held")
    .select("id");
  if (error) {
    console.error("Allowing failed:", error.message);
    return TRY_AGAIN;
  }
  // Already decided (another admin, or a second click): nothing happened, nothing to record
  if (!changed?.length) {
    refresh();
    return null;
  }

  if (!(await record(admin, "allow", kind, item))) {
    // No record, no action: back to being checked
    await adminDb.from(table(kind)).update({ status: "held" }).eq("id", id).eq("status", "visible");
    return TRY_AGAIN;
  }
  await markCheck(admin, item.checkId, "allow");
  refresh();
  return null;
}

/**
 * Admin: show a hidden post or comment again. It was hidden by staff, either while visible or
 * while being checked (then hiding it was the staff decision on it). Showing it again
 * publishes it, so it's a staff decision too: if it had been held, its automatic check is
 * updated to "allow", so the moderation records match what really happened.
 */
export async function showItem(kind: string, id: string): Promise<string | null> {
  const admin = await getAdmin();
  if (!admin || !isKind(kind)) return "Only admins can do this.";
  const item = await loadItem(kind, id);
  if (!item) return "That isn't there any more.";

  const { data: changed, error } = await adminDb
    .from(table(kind))
    .update({ status: "visible" })
    .eq("id", id)
    .eq("status", "hidden")
    .select("id");
  if (error) {
    console.error("Showing again failed:", error.message);
    return TRY_AGAIN;
  }
  // Already shown again (another admin, or a second click): nothing happened, nothing to record
  if (!changed?.length) {
    refresh();
    return null;
  }

  if (!(await record(admin, "show", kind, item))) {
    await adminDb.from(table(kind)).update({ status: "hidden" }).eq("id", id).eq("status", "visible");
    return TRY_AGAIN;
  }
  // Held, then hidden by staff, now published: the latest staff decision on its check is "allow"
  if (item.checkId) {
    const { error: checkError } = await adminDb
      .from("moderation_checks")
      .update({ review_action: "allow", reviewed_at: new Date().toISOString(), reviewed_by: admin.id })
      .eq("id", item.checkId)
      .eq("review_action", "hide");
    if (checkError) console.error("Updating a review decision failed:", checkError.message);
  }
  refresh();
  return null;
}

/**
 * Admin: remove a post or comment for good. A post's photo is removed from storage too,
 * and its comments go with it. The record keeps a copy of the text.
 * The record is saved first (it must exist before the text is gone); if the removal then
 * fails, the record is taken back and no reports are closed.
 */
export async function removeItem(kind: string, id: string): Promise<string | null> {
  const admin = await getAdmin();
  if (!admin || !isKind(kind)) return "Only admins can do this.";
  const item = await loadItem(kind, id);
  if (!item) return "That isn't there any more.";

  const recordId = await record(admin, "remove", kind, item);
  if (!recordId) return TRY_AGAIN;

  // A post's comments go with it: note them first, to close their reports afterwards
  let commentIds: string[] = [];
  if (kind === "post") {
    const { data: comments } = await adminDb.from("comments").select("id").eq("post_id", id);
    commentIds = (comments ?? []).map((c) => c.id as string);
  }

  const { data: removed, error } = await adminDb.from(table(kind)).delete().eq("id", id).select("id");
  if (error || !removed?.length) {
    if (error) console.error("Removing failed:", error.message);
    await unrecord(recordId);
    return error ? TRY_AGAIN : "That isn't there any more.";
  }

  await closeReports(admin, { kind, id });
  await closeReports(admin, { commentIds });
  if (item.status === "held") await markCheck(admin, item.checkId, "remove");
  if (item.imagePath) await removePhoto(item.imagePath);
  refresh();
  return null;
}

/** Admin: a report needs no action. The item stays as it is. Only open reports. */
export async function dismissReport(reportId: string): Promise<string | null> {
  const admin = await getAdmin();
  if (!admin) return "Only admins can do this.";
  if (!isUuid(reportId)) return "That report isn't there any more.";

  const { data: closed, error } = await adminDb
    .from("reports")
    .update({ status: "dismissed", resolved_at: new Date().toISOString(), resolved_by: admin.id })
    .eq("id", reportId)
    .eq("status", "open")
    .select("id, kind, post_id, comment_id, message_id, author_id");
  if (error) {
    console.error("Closing a report failed:", error.message);
    return TRY_AGAIN;
  }
  // Already dealt with (another admin, or the item was hidden or removed): nothing to record
  const report = closed?.[0];
  if (!report) {
    refresh();
    return null;
  }

  // A report about a group chat message is recorded as one
  const kind = report.kind as Kind | "message";
  const itemId = (kind === "message" ? report.message_id : kind === "post" ? report.post_id : report.comment_id) as string | null;
  if (!(await record(admin, "dismiss", kind, { id: itemId ?? report.id, authorId: report.author_id as string | null, content: null }, report.id as string))) {
    await adminDb.from("reports").update({ status: "open", resolved_at: null, resolved_by: null }).eq("id", reportId);
    return TRY_AGAIN;
  }
  refresh();
  return null;
}
