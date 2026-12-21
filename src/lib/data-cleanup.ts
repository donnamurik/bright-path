import { supabase as adminDb } from "@/lib/clients";
import { PHOTO_BUCKET } from "@/lib/photos";

/*
 * Keeping only what's needed, especially for minors. Server only.
 *  - runCleanup: once a day (/api/cleanup, Vercel's scheduler), deletes held or hidden posts and
 *    comments, moderation records, closed reports and staff action records older than CLEANUP_DAYS.
 *    A safety item waits until staff have marked it handled. The rules are in the database function
 *    public.clean_up_flagged (supabase/add-data-cleanup.sql).
 *  - deletePerson: an admin's "Delete this account" (People page). Everything about the person goes
 *    (public.delete_person_data), then their photo files and their login.
 */

/** Days flagged content is kept. The program director may choose 60 to 90; the database never goes below 30. */
export const CLEANUP_DAYS = 90;

/** Removes photo files, in batches (deleting the database rows doesn't remove the files themselves). How many went. */
async function removePhotos(paths: string[]): Promise<number> {
  let removed = 0;
  for (let i = 0; i < paths.length; i += 100) {
    const batch = paths.slice(i, i + 100);
    const { error } = await adminDb.storage.from(PHOTO_BUCKET).remove(batch);
    if (error) console.error("Removing photo files failed:", error.message);
    else removed += batch.length;
  }
  return removed;
}

/** The daily clean-up. Returns how many photo files went, or null if it failed (logged, no personal details). */
export async function runCleanup(): Promise<{ photos: number } | null> {
  const { data, error } = await adminDb.rpc("clean_up_flagged", { days: CLEANUP_DAYS });
  if (error) {
    console.error("The daily clean-up failed:", error.message);
    return null;
  }
  const photos = await removePhotos((data as string[] | null) ?? []);
  return { photos };
}

/**
 * ok: everything about the person is gone from the database. leftovers: their login or some photo
 * files couldn't be removed (nothing points to them any more), so the admin is told to report it.
 */
export type DeleteResult = { ok: true; leftovers: boolean } | { ok: false; reason: "not_found" | "admin" | "open_safety" | "failed" };

/** Deletes a person and everything about them. Only call it after checking the caller is an admin. */
export async function deletePerson(personId: string): Promise<DeleteResult> {
  const { data, error } = await adminDb.rpc("delete_person_data", { person: personId });
  if (error) {
    // The database function's own refusals, matched exactly ("delete_person:<reason>")
    const reason = /^delete_person:(not_found|admin|open_safety)$/.exec(error.message.trim())?.[1] as
      | "not_found"
      | "admin"
      | "open_safety"
      | undefined;
    if (reason) return { ok: false, reason };
    console.error("Deleting an account failed:", error.message);
    return { ok: false, reason: "failed" };
  }
  const result = (data ?? {}) as { user_id?: string | null; photos?: string[] };
  const photos = result.photos ?? [];
  const removed = await removePhotos(photos);
  // Their login last: the profile and everything in it is already gone
  let loginLeft = false;
  if (result.user_id) {
    const { error: loginError } = await adminDb.auth.admin.deleteUser(result.user_id);
    if (loginError) {
      console.error("Deleting an account's login failed:", loginError.message);
      loginLeft = true;
    }
  }
  return { ok: true, leftovers: loginLeft || removed < photos.length };
}
