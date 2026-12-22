"use client";

import { HelpLinkText } from "@/app/help-link-text";
import { useActionState, useState } from "react";
import { ImagePlus, Plus } from "lucide-react";
import { ALT_LIMIT, PHOTO_MAX_BYTES, POST_LIMIT } from "@/lib/community-limits";
import type { PhotoMode } from "@/lib/community-rules";
import { createPost, type NewPostState } from "./actions";

const initialState: NewPostState = { message: null, error: null, body: "", groupId: "", alt: "", savedAt: 0 };

const field =
  "mt-1 block w-full rounded border border-grey px-3 py-2 font-normal text-ink focus:outline-none focus:ring-2 focus:ring-teal";

/**
 * Add a Community post. Mentors, facilitators and admins can add a photo, and students
 * with photo permission (Dec 9), whose photos a staff member checks first.
 * Folded away under "New post" so the page stays about the feed, like News.
 * Says plainly that posts are checked (Nov 15 addition, NTIA).
 */
export function NewPostForm({
  groups,
  photos,
}: {
  groups: { id: string; name: string }[];
  /** Photos: adults; students with photo permission (checked first); students without it see who to ask */
  photos: PhotoMode;
}) {
  const [state, formAction, pending] = useActionState(createPost, initialState);
  // After each answer from the server, React empties the form back to what it started with,
  // which also empties the photo. Starting the photo fields over then hides the description
  // and checkbox, so a post can't go out without the photo by mistake.
  const [photoRound, setPhotoRound] = useState(0);

  return (
    <details className="mt-8 rounded-lg border border-grey/40 bg-cream">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-4 py-2 font-bold text-ink">
        <Plus aria-hidden="true" className="size-5 text-brand" />
        New post
      </summary>

      {/* key: a fresh, empty form after each saved post; the text stays if it wasn't saved */}
      <form key={state.savedAt} action={formAction} onReset={() => setPhotoRound((n) => n + 1)} className="grid gap-4 border-t border-grey/40 bg-white p-4">
        <label className="font-bold text-ink">
          What would you like to share?
          <textarea
            name="body"
            required
            maxLength={POST_LIMIT}
            rows={5}
            defaultValue={state.body}
            aria-describedby="post-hint"
            className={field}
          />
          <span id="post-hint" className="mt-1 block font-normal text-ink/80">
            Every post is checked automatically to keep Community safe and kind. Please don&rsquo;t share phone
            numbers, addresses or other apps.
          </span>
        </label>

        {(photos === "adult" || photos === "student") && <PhotoFields key={photoRound} alt={state.alt} student={photos === "student"} />}
        {photos === "ask" && (
          <p className="flex items-start gap-2 rounded border border-grey/40 bg-cream p-3 text-ink">
            <ImagePlus aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand" />
            <span>Want to share photos? Ask the Bright Path team about photo permission.</span>
          </p>
        )}

        <label className="font-bold text-ink">
          Who is it for?
          <select name="groupId" defaultValue={state.groupId} className={field}>
            <option value="">Everyone in Bright Path</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} only
              </option>
            ))}
          </select>
        </label>

        {state.error && (
          <p role="alert" className="font-bold text-cranberry">
            <HelpLinkText text={state.error} />
          </p>
        )}
        {state.message && (
          <p role="status" className="rounded border border-teal bg-cream p-3 font-bold text-ink">
            <HelpLinkText text={state.message} />
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="justify-self-start rounded bg-brand px-6 py-3 text-xl font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "Posting…" : "Post"}
        </button>
      </form>
    </details>
  );
}

/**
 * Optional photo. Once a photo is chosen, a description (alt text) and the photo-permission
 * checkbox are required. Inside the form, so it starts fresh after each saved post.
 * The checkbox wording is a placeholder until the program director approves it.
 */
function PhotoFields({ alt, student }: { alt: string; student: boolean }) {
  const [chosen, setChosen] = useState(false);
  const [tooBig, setTooBig] = useState(false);

  // Checked here, as soon as a photo is chosen: a photo over Vercel's limit never reaches our
  // server, so the server can't explain it, and the post's text would be lost
  function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    const big = !!file && file.size > PHOTO_MAX_BYTES;
    if (big) input.value = "";
    setTooBig(big);
    setChosen(!!file && !big);
  }

  return (
    <fieldset className="grid gap-3 rounded border border-grey/40 p-4">
      <legend className="flex items-center gap-2 px-1 font-bold text-ink">
        <ImagePlus aria-hidden="true" className="size-5 text-brand" />
        Add a photo (optional)
      </legend>

      <label className="font-bold text-ink">
        Photo
        <input
          name="photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-describedby={tooBig ? "photo-hint photo-error" : "photo-hint"}
          aria-invalid={tooBig || undefined}
          onChange={(e) => choose(e.currentTarget)}
          className="mt-1 block w-full font-normal text-ink file:mr-3 file:min-h-11 file:rounded file:border file:border-ink file:bg-white file:px-4 file:font-bold file:text-ink hover:file:bg-cream"
        />
        <span id="photo-hint" className="mt-1 block font-normal text-ink/80">
          JPEG, PNG or WebP, up to 4 MB. Location and camera details are removed before anyone sees it.
          {student && " A staff member checks every photo before anyone else sees it."}
        </span>
      </label>

      {tooBig && (
        <p id="photo-error" role="alert" className="font-bold text-cranberry">
          That photo is too big. Please choose one that&rsquo;s 4 MB or smaller.
        </p>
      )}

      {chosen && (
        <>
          <label className="font-bold text-ink">
            Describe the photo
            <input
              name="alt"
              type="text"
              required
              maxLength={ALT_LIMIT}
              defaultValue={alt}
              aria-describedby="alt-hint"
              className={field}
            />
            <span id="alt-hint" className="mt-1 block font-normal text-ink/80">
              For people who can&rsquo;t see it. For example: &ldquo;Flyer for the Bright Path showcase on Saturday.&rdquo;
            </span>
          </label>

          {student && (
            // Photo rules for students: a DRAFT until the program director approves them
            <div className="rounded bg-cream p-3 text-sm text-ink">
              <p className="font-bold">Photo Rules</p>
              <ul className="mt-1 grid list-disc gap-1 pl-5">
                <li>Share photos of yourself, your work and Bright Path moments.</li>
                <li>Ask before sharing a photo of another student, and leave them out if they say no.</li>
                <li>Leave out things like home addresses, school names and license plates.</li>
              </ul>
            </div>
          )}
          <label className="flex items-start gap-3 font-normal text-ink">
            <input name="photoPermission" type="checkbox" value="yes" required className="mt-1 size-5 shrink-0 accent-brand" />
            <span>
              {student
                ? "This photo follows the photo rules, and everyone in it said it's OK to share."
                : "Everyone shown in this photo has photo permission on the consent form, or no participants are shown (for example, a flyer)."}
            </span>
          </label>
        </>
      )}
    </fieldset>
  );
}
