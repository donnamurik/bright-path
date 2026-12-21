import { supabase as adminDb } from "@/lib/clients";

/**
 * Community photos in Supabase storage. The folder is PRIVATE
 * (supabase/add-community-photos.sql): only our server reads and writes it, with the secret key.
 * The database stores where the photo is in the folder ("<poster's id>/<random id>.webp"),
 * not a link. People see a photo through a temporary link made for posts they're allowed to see.
 */

export const PHOTO_BUCKET = "community-photos";

/** How long a photo's link works, in seconds (one hour). */
const LINK_SECONDS = 60 * 60;

/** Saves a prepared photo (see photo-processing.ts). Returns where it is, or null if it failed. */
export async function savePhoto(authorId: string, data: Buffer): Promise<string | null> {
  const path = `${authorId}/${crypto.randomUUID()}.webp`;
  const { error } = await adminDb.storage.from(PHOTO_BUCKET).upload(path, data, {
    contentType: "image/webp",
    upsert: false,
  });
  if (error) {
    console.error("Saving a Community photo failed:", error.message);
    return null;
  }
  return path;
}

/** Removes a photo, for example when its post couldn't be saved. */
export async function removePhoto(path: string) {
  const { error } = await adminDb.storage.from(PHOTO_BUCKET).remove([path]);
  if (error) console.error("Removing a Community photo failed:", error.message);
}

/**
 * Temporary links for these photos, by where they are in the folder.
 * Only call it for posts the person is allowed to see.
 */
export async function photoLinks(paths: string[]): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map();
  const { data, error } = await adminDb.storage.from(PHOTO_BUCKET).createSignedUrls(paths, LINK_SECONDS);
  if (error) {
    console.error("Making Community photo links failed:", error.message);
    return new Map();
  }
  return new Map(
    (data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as [string, string]] : [])),
  );
}
