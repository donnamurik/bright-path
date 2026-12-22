"use server";

import { revalidatePath } from "next/cache";
import { supabase as adminDb } from "@/lib/clients";
import { findVisiblePost, recentCommentsOn } from "@/lib/community";
import { myChildren } from "@/lib/connections";
import { canComment, canReact, COMMENT_LIMIT, isReactionKind } from "@/lib/community-rules";
import { moderate } from "@/lib/moderate";
import { heldNotice, PATTERN_WINDOW, REASONS } from "@/lib/moderation";
import { getEditor, type Profile, mentorCleared, TRAINING_NOT_COMPLETE } from "@/lib/roles";
import { PAUSED_ERROR } from "@/lib/consequences";
import { postingState } from "@/lib/standing";
import { cleanText, isUuid } from "@/lib/text";

/**
 * Comments, reactions and "turn comments off" in Community.
 *  - Who can do what is in src/lib/community-rules.ts (parents never comment; which posts they
 *    can react to is PARENT_REACTIONS, Nov 28)
 *  - Everything is checked again here, on the server: the page hiding a button isn't enough
 *  - Comments go through automatic moderation, together with the last few visible
 *    comments on the same post: sent → visible; held → only the writer sees it; blocked →
 *    not saved, with the reason
 *  - People edit and delete only their own comments (admins get more through Reports and Review).
 *    Editing follows the same rules as adding. A comment that's being checked can't be
 *    edited (only deleted), and one staff have hidden can't be edited or deleted, so nothing
 *    gets past a staff review or disappears before it
 *  - Saved with the secret key: comments are only ever added by our server, after the check
 *  - "View as" is read-only
 */

export type CommentState = {
  message: string | null;
  error: string | null;
  /** Kept when the comment isn't saved, so the writer doesn't lose what they wrote */
  body: string;
  /** Changes after each saved comment, so the box starts empty again */
  savedAt: number;
};

function checkLength(body: string): string | null {
  if (!body) return "Please write a comment first.";
  if (body.length > COMMENT_LIMIT) return `Comments need to be ${COMMENT_LIMIT.toLocaleString("en-US")} characters or fewer.`;
  return null;
}

/** What the writer sees after a held comment: the safety message, or "being checked" with the rules reminder. */
const heldMessage = heldNotice;

/**
 * May this person write on this post (add a comment, or change their own)? The post must be
 * visible to them, comments must be on, and their role must be allowed to comment there.
 * Returns the post, or why not.
 */
type OpenPost = NonNullable<Awaited<ReturnType<typeof findVisiblePost>>>;

async function postOpenForComments(
  profile: Profile,
  postId: string,
): Promise<{ post: OpenPost; error?: undefined } | { error: string; post?: undefined }> {
  const post = await findVisiblePost(profile, postId);
  if (!post) return { error: "That post isn't available any more." };
  if (post.commentsOff) return { error: "Comments are turned off for this post." };
  if (!canComment(profile.role, post.authorRole)) return { error: "You can read comments here but not write them." };
  return { post };
}

/** Adds a comment to a post. The post id comes from the form. */
export async function addComment(previous: CommentState, formData: FormData): Promise<CommentState> {
  const body = cleanText(formData.get("body"));
  const postId = String(formData.get("postId") ?? "");
  const fail = (error: string): CommentState => ({ message: null, error, body, savedAt: previous.savedAt });

  const editor = await getEditor();
  if ("error" in editor) return fail(editor.error);
  const { profile } = editor;
  if (!mentorCleared(profile)) return fail(TRAINING_NOT_COMPLETE); // training first (Nov 24)
  // A suspended student can read but not post
  const standing = await postingState(profile);
  if (standing !== "ok") return fail(standing === "paused" ? PAUSED_ERROR : "Something went wrong, and nothing was saved. Please try again.");

  const tooLong = checkLength(body);
  if (tooLong) return fail(tooLong);

  const { post, error: closed } = await postOpenForComments(profile, postId);
  if (!post) return fail(closed);

  const check = await moderate({
    text: body,
    kind: "comment",
    authorId: profile.id,
    recent: await recentCommentsOn(post.id, PATTERN_WINDOW),
    where: `comment on post ${post.id}`,
  });
  if (check.outcome === "blocked") return fail(check.reason ?? REASONS.language);

  const { error } = await adminDb.from("comments").insert({
    post_id: post.id,
    author_id: profile.id,
    body,
    status: check.outcome === "sent" ? "visible" : "held",
    moderation_check_id: check.checkId,
  });
  if (error) {
    console.error("Saving a Community comment failed:", error.message);
    return fail("Something went wrong, and your comment wasn't saved. Please try again.");
  }

  revalidatePath("/community");
  return {
    message: check.outcome === "held" ? heldMessage(check) : "Comment added.",
    error: null,
    body: "",
    savedAt: Date.now(),
  };
}

export type EditState = { error: string | null; message: string | null; body: string; savedAt: number };

/**
 * Changes the text of one of your own comments. It's checked again, like a new comment,
 * against the visible comments written before it.
 */
export async function editComment(previous: EditState, formData: FormData): Promise<EditState> {
  const body = cleanText(formData.get("body"));
  const commentId = String(formData.get("commentId") ?? "");
  const fail = (error: string): EditState => ({ error, message: null, body, savedAt: previous.savedAt });

  const editor = await getEditor();
  if ("error" in editor) return fail(editor.error);
  const { profile } = editor;
  if (!mentorCleared(profile)) return fail(TRAINING_NOT_COMPLETE); // training first (Nov 24)
  // A suspended student can read but not post
  const standing = await postingState(profile);
  if (standing !== "ok") return fail(standing === "paused" ? PAUSED_ERROR : "Something went wrong, and nothing was saved. Please try again.");

  const tooLong = checkLength(body);
  if (tooLong) return fail(tooLong);
  if (!isUuid(commentId)) return fail("You can only edit your own comments.");

  const { data: comment } = await adminDb
    .from("comments")
    .select("id, post_id, author_id, status, created_at")
    .eq("id", commentId)
    .maybeSingle();
  if (!comment || comment.author_id !== profile.id) return fail("You can only edit your own comments.");
  // Being checked: a staff member decides first. They can delete it and write a new one.
  if (comment.status === "held") return fail("This comment is being checked, so it can't be edited. You can delete it instead.");
  if (comment.status === "hidden") return fail("This comment was hidden by staff, so it can't be edited.");

  // The same rules as a new comment: comments still on, and they can still comment here
  const open = await postOpenForComments(profile, comment.post_id as string);
  if (!open.post) return fail(open.error);

  const check = await moderate({
    text: body,
    kind: "comment",
    authorId: profile.id,
    recent: await recentCommentsOn(comment.post_id as string, PATTERN_WINDOW, {
      id: comment.id as string,
      createdAt: comment.created_at as string,
    }),
    where: `edited comment on post ${comment.post_id}`,
  });
  if (check.outcome === "blocked") return fail(check.reason ?? REASONS.language);

  const { error } = await adminDb
    .from("comments")
    .update({
      body,
      status: check.outcome === "sent" ? "visible" : "held",
      moderation_check_id: check.checkId,
      edited_at: new Date().toISOString(),
    })
    .eq("id", comment.id)
    .eq("author_id", profile.id)
    .eq("status", "visible"); // only a visible comment can be edited
  if (error) {
    console.error("Editing a Community comment failed:", error.message);
    return fail("Something went wrong, and your change wasn't saved. Please try again.");
  }

  revalidatePath("/community");
  return {
    error: null,
    message: check.outcome === "held" ? heldMessage(check) : null,
    body: "",
    savedAt: Date.now(),
  };
}

/**
 * Deletes one of your own comments (visible, or being checked). A comment staff have hidden
 * stays, so it's there when staff review it. Returns an error message, or null when it worked.
 */
export async function deleteComment(commentId: string): Promise<string | null> {
  const editor = await getEditor();
  if ("error" in editor) return editor.error;
  if (!isUuid(commentId)) return "That comment couldn't be deleted. Please try again.";

  const { data, error } = await adminDb
    .from("comments")
    .delete()
    .eq("id", commentId)
    .eq("author_id", editor.profile.id)
    .in("status", ["visible", "held"])
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("Deleting a Community comment failed:", error.message);
    return "That comment couldn't be deleted. Please try again.";
  }
  revalidatePath("/community");
  return null;
}

/** The poster turns comments on their own post off or on (NTIA recommendation). */
export async function setCommentsOff(postId: string, off: boolean): Promise<void> {
  const editor = await getEditor();
  if ("error" in editor || !isUuid(postId)) return;
  const { error } = await adminDb
    .from("posts")
    .update({ comments_off: off })
    .eq("id", postId)
    .eq("author_id", editor.profile.id);
  if (error) console.error("Turning comments off or on failed:", error.message);
  revalidatePath("/community");
}

/**
 * Adds a reaction, or takes it back if they already gave it. Done safely in one step each way,
 * so a double tap can't cause an error: remove it if it's there; if nothing was removed, add it
 * (and if the same tap already added it, nothing happens). A suspended student can
 * take back a reaction they gave earlier, but not add one.
 */
export async function toggleReaction(postId: string, kind: string): Promise<void> {
  if (!isReactionKind(kind)) return;
  const editor = await getEditor();
  if ("error" in editor) return;
  const { profile } = editor;
  if (!mentorCleared(profile)) return;
  const [standing, post] = await Promise.all([postingState(profile), findVisiblePost(profile, postId)]);
  const suspended = standing !== "ok";
  if (!post) return;
  // Which posts a parent can ADD a reaction to depends on who wrote it (PARENT_REACTIONS in
  // community-rules.ts). Taking one back is always allowed, so a reaction from before a setting
  // change is never stuck (from the code review, Nov 28), like a suspended student's.
  const byMyChild = profile.role === "parent" && (await myChildren(profile.id)).includes(post.authorId);
  const mayAdd = canReact(profile.role, { authorRole: post.authorRole, byMyChild });

  const removed = await adminDb
    .from("reactions")
    .delete()
    .eq("post_id", post.id)
    .eq("profile_id", profile.id)
    .eq("kind", kind)
    .select("kind");
  if (removed.error) console.error("Taking back a reaction failed:", removed.error.message);

  if (!removed.error && (removed.data ?? []).length === 0 && !suspended && mayAdd) {
    const added = await adminDb
      .from("reactions")
      .upsert({ post_id: post.id, profile_id: profile.id, kind }, { onConflict: "post_id,profile_id,kind", ignoreDuplicates: true });
    if (added.error) console.error("Adding a reaction failed:", added.error.message);
  }
  revalidatePath("/community");
  revalidatePath("/projects/[id]", "page"); // the Notes and Discussion tab shows them too
}
