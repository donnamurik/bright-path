import sharp from "sharp";
import { PHOTO_MAX_BYTES } from "@/lib/community-limits";

/**
 * Prepares a photo for Community. Nothing is sent anywhere: this only changes the
 * file, on our server. Photos are never sent to Claude (organization rule).
 *
 *  - Removes the hidden data (location, camera details, dates) by saving a brand-new copy of
 *    the picture: sharp only copies hidden data when asked to, and we never ask (NTIA practice 5,
 *    added Nov 15)
 *  - Turns the picture the right way up first (phones store that in the hidden data)
 *  - Shrinks large photos to at most 1600 pixels on the longest side, so they load quickly on phones
 *  - Saves it as WebP, a small image type every current browser shows
 *
 * Checks what the file really is (not what its name or the browser says).
 * No database access, so it's quick to test (tests/photos.unit.spec.ts).
 */

export { PHOTO_MAX_BYTES } from "@/lib/community-limits";

export const PHOTO_MAX_SIDE = 1600;

const ACCEPTED = new Set(["jpeg", "png", "webp"]);

export type PreparedPhoto = { ok: true; data: Buffer } | { ok: false; error: string };

export async function preparePhoto(input: Buffer): Promise<PreparedPhoto> {
  if (input.length > PHOTO_MAX_BYTES) {
    return { ok: false, error: "That photo is too big. Please choose one that's 4 MB or smaller." };
  }

  let format: string | undefined;
  try {
    format = (await sharp(input).metadata()).format;
  } catch {
    return { ok: false, error: "That file couldn't be opened as a photo. Please choose a JPEG, PNG or WebP photo." };
  }
  if (format === "heif") {
    return {
      ok: false,
      error: "iPhone photos in HEIC format can't be used yet. Please choose a JPEG or PNG copy of the photo.",
    };
  }
  if (!format || !ACCEPTED.has(format)) {
    return { ok: false, error: "Please choose a JPEG, PNG or WebP photo." };
  }

  try {
    const data = await sharp(input, { limitInputPixels: 50_000_000 })
      .rotate() // the right way up, from the hidden data, before that data is dropped
      .resize({ width: PHOTO_MAX_SIDE, height: PHOTO_MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    return { ok: true, data };
  } catch {
    return { ok: false, error: "Something went wrong with that photo. Please try a different one." };
  }
}
