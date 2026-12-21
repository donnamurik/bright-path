"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Plus } from "lucide-react";
import { KIND_LABEL, NEWS_KINDS } from "@/lib/news-kinds";
import { createNewsPost, type NewPostState } from "./actions";

const initialState: NewPostState = { message: null, error: null };

const field =
  "mt-1 block w-full rounded border border-grey px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";

/**
 * Admins only: add a post to News. Folded away under "New post" so the
 * page stays about the news. Includes a reminder to keep posts short (NN/g #92).
 */
export function NewPostForm({ programs }: { programs: { id: string; name: string }[] }) {
  const [state, formAction, pending] = useActionState(createNewsPost, initialState);

  return (
    <details className="mt-8 rounded-lg border border-grey/40 bg-cream">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-4 py-2 font-bold text-ink">
        <Plus aria-hidden="true" className="size-5 text-brand" />
        New post
      </summary>

      {/* key: a fresh, empty form after each successful post */}
      <form key={state.message ?? "form"} action={formAction} className="grid gap-4 border-t border-grey/40 bg-white p-4">
        <label className="font-bold text-ink">
          Kind of post
          <select name="kind" required defaultValue="announcement" className={field}>
            {NEWS_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k].one}
              </option>
            ))}
          </select>
        </label>

        <label className="font-bold text-ink">
          Title
          <input name="title" type="text" required maxLength={120} className={field} />
        </label>

        <label className="font-bold text-ink">
          Text
          <textarea name="body" required maxLength={2000} rows={6} aria-describedby="post-hint" className={field} />
          <span id="post-hint" className="mt-1 block font-normal text-ink/80">
            Keep it short: sentences under 20 words. Start a line with &ldquo;- &rdquo; to make a bullet point.
          </span>
        </label>

        <label className="font-bold text-ink">
          Who is it for?
          <select name="programId" defaultValue="" className={field}>
            <option value="">Everyone</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} only
              </option>
            ))}
          </select>
        </label>

        {state.error && (
          <p role="alert" className="font-bold text-cranberry">
            {state.error}
          </p>
        )}
        {state.message && (
          <p role="status" className="rounded border border-teal bg-cream p-3 font-bold text-ink">
            {state.message}
          </p>
        )}

        {/* Posting isn't sending (Nov 28): Messages is the one place to email or text people */}
        <p className="text-sm text-ink">
          This posts on the News page only. To also email or text people, use{" "}
          <Link href="/instructor" className="font-bold text-ink underline decoration-brand decoration-2 underline-offset-4">
            Send an Announcement
          </Link>{" "}
          in Messages.
        </p>

        <button
          type="submit"
          disabled={pending}
          className="justify-self-start rounded bg-brand px-6 py-3 text-xl font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "Posting…" : "Post to News"}
        </button>
      </form>
    </details>
  );
}
