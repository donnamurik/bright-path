"use server";

import { LIMITS, overLimit, SLOW_DOWN } from "@/lib/rate-limit";
import { revalidatePath } from "next/cache";
import { supabase as adminDb } from "@/lib/clients";
import { ALT_LIMIT, canPost, communityClassIds, getGroupsFor, photoMode, POST_LIMIT, recentPostsBy } from "@/lib/community";
import { moderate, type ModerationResult } from "@/lib/moderate";
import { heldNotice, PATTERN_WINDOW, REASONS } from "@/lib/moderation";
import { preparePhoto } from "@/lib/photo-processing";
import { removePhoto, savePhoto } from "@/lib/photos";
import { getEditor, mentorCleared, TRAINING_NOT_COMPLETE } from "@/lib/roles";
import { PAUSED_ERROR } from "@/lib/consequences";
import { postingState } from "@/lib/standing";
import { cleanText } from "@/lib/text";

export type NewPostState = {
  message: string | null;
  error: string | null;
  /** Kept when the post isn't saved, so the writer doesn't lose what they wrote */
  body: string;
  groupId: string;
  alt: string;
  /** Changes after each saved post, so the form starts fresh */
  savedAt: number;
};

/**
 * Someone adds a Community post.
 *  - Parents never post (they can react as PARENT_REACTIONS allows), and "View as" is read-only
 *  - The group must be one of the poster's own groups (or everyone in Bright Path)
 *  - Photos: mentors, facilitators and admins, and students an admin gave photo permission (Dec 9),
 *    whose photos always wait for a staff member on Review. A photo needs a description (alt text)
 *    and the photo-permission checkbox. Its hidden data is removed before it's stored
 *    (src/lib/photo-processing.ts). The photo itself is never sent to Claude.
 *  - The text and the photo description go through automatic moderation first:
 *      sent → visible to everyone it's for
 *      held → saved but only the poster sees it, marked "being checked"
 *      blocked → not saved (and the photo isn't stored); the poster sees the reason
 *  - Saved with the secret key: posts are only ever added by our server, after the check
 */
export async function createPost(previous: NewPostState, formData: FormData): Promise<NewPostState> {
  const body = cleanText(formData.get("body"));
  const groupId = String(formData.get("groupId") ?? "");
  const alt = String(formData.get("alt") ?? "").replace(/\s+/g, " ").trim();
  const photo = formData.get("photo");
  const hasPhoto = photo instanceof File && photo.size > 0;
  const keep = { body, groupId, alt, savedAt: previous.savedAt };
  const fail = (error: string): NewPostState => ({ ...keep, message: null, error });
  // The browser can't keep a chosen photo after a refusal, so say to choose it again
  const failWithPhoto = (error: string) => fail(hasPhoto ? `${error} Then choose the photo again.` : error);

  const editor = await getEditor();
  if ("error" in editor) return fail(editor.error);
  const { profile } = editor;
  if (!canPost(profile.role)) return fail("Parents can read Community but not post.");
  if (!mentorCleared(profile)) return fail(TRAINING_NOT_COMPLETE); // training first (Nov 24)
  // A suspended student can read but not post
  const standing = await postingState(profile);
  if (standing !== "ok") return failWithPhoto(standing === "paused" ? PAUSED_ERROR : "Something went wrong, and nothing was saved. Please try again.");

  if (!body) return failWithPhoto("Please write something to post.");
  if (body.length > POST_LIMIT) {
    return failWithPhoto(`Posts need to be ${POST_LIMIT.toLocaleString("en-US")} characters or fewer.`);
  }

  let classId: string | null = null;
  if (groupId) {
    // If the group lookup fails, the form says so and keeps the text (it throws)
    const classIds = await communityClassIds(profile).catch(() => undefined);
    if (classIds === undefined) return failWithPhoto("Something went wrong, and nothing was saved. Please try again.");
    const groups = await getGroupsFor(classIds);
    if (!groups.some((g) => g.id === groupId)) {
      return failWithPhoto("You can only post to your own groups. Please choose again.");
    }
    classId = groupId;
  }

  // Check the photo before anything is saved
  let prepared: Buffer | null = null;
  if (hasPhoto) {
    const mode = photoMode(profile);
    if (mode === "ask") return fail("To share photos, ask the Bright Path team about photo permission. Please post text only for now.");
    if (mode !== "adult" && mode !== "student") return fail("Photos can't be added here. Please post text only.");
    if (!alt) return failWithPhoto("Please describe the photo for people who can't see it.");
    if (alt.length > ALT_LIMIT) return failWithPhoto(`The photo description needs to be ${ALT_LIMIT} characters or fewer.`);
    if (formData.get("photoPermission") !== "yes") {
      return failWithPhoto("Please confirm that the photo follows the photo permission rules.");
    }
    const result = await preparePhoto(Buffer.from(await photo.arrayBuffer()));
    if (!result.ok) return fail(result.error);
    prepared = result.data;
  }

  const where = classId ? `community group ${classId}` : "community: everyone";
  const textCheck = await moderate({
    text: body,
    kind: "post",
    authorId: profile.id,
    recent: await recentPostsBy(profile.id, PATTERN_WINDOW),
    where,
  });
  const altCheck: ModerationResult | null = prepared
    ? await moderate({ text: alt, kind: "post", authorId: profile.id, where: `${where} (photo description)` })
    : null;
  const checks = altCheck ? [textCheck, altCheck] : [textCheck];

  // Say which part to change: the post text, or the photo description
  if (textCheck.outcome === "blocked") return failWithPhoto(textCheck.reason ?? REASONS.language);
  if (altCheck?.outcome === "blocked") return failWithPhoto(`Photo description: ${altCheck.reason ?? REASONS.language}`);
  // Held if either was held; a safety signal comes first
  let held: { checkId: string | null; category: string; reason: string | null } | undefined =
    checks.find((c) => c.category === "safety") ?? checks.find((c) => c.outcome === "held");
  // Rate limit, counted only once the post passes its checks (code review)
  if (await overLimit(`post:${profile.id}`, LIMITS.postPerPerson, profile.email)) return failWithPhoto(SLOW_DOWN);
  let imagePath: string | null = null;
  if (prepared) {
    imagePath = await savePhoto(profile.id, prepared);
    if (!imagePath) return fail("Something went wrong with the photo, and your post wasn't saved. Please try again.");
  }

  // A student's photo always waits for a staff member (Dec 9), with its own reason on Review. Written
  // only once the photo is saved. Moderation records can't be deleted (they're the audit trail), so
  // if the post then can't be saved, its check is marked reviewed: nothing is left waiting
  let photoCheckId: string | null = null;
  if (!held && imagePath && photoMode(profile) === "student") {
    const { data: check, error: checkError } = await adminDb
      .from("moderation_checks")
      .insert({ author_id: profile.id, kind: "post", location: `${where} (photo)`, outcome: "held", category: "photo", reason: REASONS.photo, text: body })
      .select("id")
      .single();
    if (checkError || !check) {
      console.error("Holding a student's photo for review failed:", checkError?.message);
      await removePhoto(imagePath);
      return failWithPhoto("Something went wrong, and your post wasn't saved. Please try again.");
    }
    photoCheckId = check.id as string;
    held = { checkId: photoCheckId, category: "photo", reason: REASONS.photo };
  }

  const { error } = await adminDb.from("posts").insert({
    author_id: profile.id,
    class_id: classId,
    body,
    image_url: imagePath,
    image_alt: imagePath ? alt : null,
    status: held ? "held" : "visible",
    moderation_check_id: (held ?? checks[0]).checkId,
  });

  if (error) {
    console.error("Saving a Community post failed:", error.message);
    if (imagePath) await removePhoto(imagePath);
    if (photoCheckId) await adminDb.from("moderation_checks").update({ reviewed_at: new Date().toISOString() }).eq("id", photoCheckId);
    return failWithPhoto("Something went wrong, and your post wasn't saved. Please try again.");
  }

  revalidatePath("/community");
  const fresh = { body: "", groupId: "", alt: "", savedAt: Date.now() };
  if (held) {
    // A safety signal shows its own message (who to call); a student's photo says it's being checked;
    // anything else says it's being checked, with the community rules reminder
    return { ...fresh, message: held.category === "photo" ? REASONS.photo : heldNotice(held), error: null };
  }
  return { ...fresh, message: "Posted! Your post is in the feed.", error: null };
}
