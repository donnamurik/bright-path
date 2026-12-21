"use client";

import { linkButton } from "@/app/ui-styles";
import { HelpLinkText } from "@/app/help-link-text";
import { useActionState, useState, useTransition } from "react";
import { COMMENT_LIMIT } from "@/lib/community-rules";
import { addComment, deleteComment, editComment, type CommentState, type EditState } from "./comment-actions";

const field =
  "mt-1 block w-full rounded border border-grey px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";



const newComment: CommentState = { message: null, error: null, body: "", savedAt: 0 };

/**
 * "Write a comment" under a post. The comment is checked automatically first
 *. If it isn't saved, the text stays in the box.
 */
export function CommentForm({ postId }: { postId: string }) {
  const [state, formAction, pending] = useActionState(addComment, newComment);
  const boxId = `comment-${postId}`;

  return (
    <form key={state.savedAt} action={formAction} className="mt-4 grid gap-2">
      <input type="hidden" name="postId" value={postId} />
      <label htmlFor={boxId} className="font-bold text-ink">
        Write a comment
      </label>
      <textarea
        id={boxId}
        name="body"
        required
        rows={2}
        maxLength={COMMENT_LIMIT}
        defaultValue={state.body}
        className={field + " mt-0"}
      />
      {state.error && (
        <p role="alert" className="font-bold text-cranberry">
          <HelpLinkText text={state.error} />
        </p>
      )}
      {state.message && (
        <p role="status" className="font-bold text-ink">
          <HelpLinkText text={state.message} />
        </p>
      )}
      <button type="submit" disabled={pending} className={linkButton + " justify-self-start"}>
        {pending ? "Commenting…" : "Comment"}
      </button>
    </form>
  );
}

const noEdit: EditState = { error: null, message: null, body: "", savedAt: 0 };

/**
 * Edit and Delete on your own comment. Editing opens the text in a box;
 * deleting asks first, on the page (no pop-up window).
 */
export function OwnCommentControls({
  commentId,
  body,
  canEdit,
}: {
  commentId: string;
  body: string;
  /** false while the comment is being checked: it can only be deleted */
  canEdit: boolean;
}) {
  const [mode, setMode] = useState<"idle" | "editing" | "confirmDelete">("idle");
  const [state, formAction, saving] = useActionState(async (prev: EditState, formData: FormData) => {
    const next = await editComment(prev, formData);
    if (!next.error) setMode("idle");
    return next;
  }, noEdit);
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const boxId = `edit-${commentId}`;

  if (mode === "editing") {
    return (
      <form action={formAction} className="mt-2 grid gap-2">
        <input type="hidden" name="commentId" value={commentId} />
        <label htmlFor={boxId} className="text-sm font-bold text-ink">
          Edit your comment
        </label>
        <textarea
          id={boxId}
          name="body"
          required
          rows={2}
          maxLength={COMMENT_LIMIT}
          defaultValue={state.error ? state.body : body}
          className={field + " mt-0"}
        />
        {state.error && (
          <p role="alert" className="font-bold text-cranberry">
            <HelpLinkText text={state.error} />
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={saving} className={linkButton}>
            {saving ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={() => setMode("idle")} className={linkButton}>
            Cancel
          </button>
        </div>
      </form>
    );
  }

  if (mode === "confirmDelete") {
    return (
      <div role="group" aria-label="Delete this comment?" className="mt-2 flex flex-wrap items-center gap-2">
        <p className="font-bold text-ink">Delete this comment?</p>
        <button
          type="button"
          disabled={deleting}
          onClick={() =>
            startDelete(async () => {
              const error = await deleteComment(commentId);
              setDeleteError(error);
              if (error) setMode("idle");
            })
          }
          className={linkButton}
        >
          {deleting ? "Deleting…" : "Yes, delete"}
        </button>
        <button type="button" onClick={() => setMode("idle")} className={linkButton}>
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4">
      {canEdit && (
        <button type="button" onClick={() => setMode("editing")} className={linkButton}>
          Edit<span className="sr-only"> your comment</span>
        </button>
      )}
      <button type="button" onClick={() => setMode("confirmDelete")} className={linkButton}>
        Delete<span className="sr-only"> your comment</span>
      </button>
      {state.message && (
        <p role="status" className="text-sm font-bold text-ink">
          <HelpLinkText text={state.message} />
        </p>
      )}
      {deleteError && (
        <p role="alert" className="text-sm font-bold text-cranberry">
          {deleteError}
        </p>
      )}
    </div>
  );
}
