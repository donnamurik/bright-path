import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { PHOTO_MAX_BYTES, PHOTO_MAX_SIDE, preparePhoto } from "../src/lib/photo-processing";

/**
 * Community photos: hidden data is removed before a photo is stored (NTIA practice 5).
 * Uses made-up test pictures (plain colored rectangles), never photos of people.
 * These run without a browser, so they're quick.
 */

/** A plain teal rectangle saved as a JPEG with hidden data: a camera name, a place and "turn it sideways". */
async function testPhotoWithHiddenData(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: "#00818a" } })
    .withExif({
      IFD0: { Make: "TestCamera", Model: "Demo 1", Copyright: "Demo" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "25/1 46/1 0/1", GPSLongitudeRef: "W", GPSLongitude: "80/1 11/1 0/1" },
    })
    .withMetadata({ orientation: 6 }) // "turn 90 degrees", as phones do
    .jpeg()
    .toBuffer();
}

test.describe("Community photos", () => {
  test("the test photo really has hidden data to start with", async () => {
    const meta = await sharp(await testPhotoWithHiddenData(400, 200)).metadata();
    expect(meta.exif, "the test picture should start with hidden data").toBeDefined();
    expect(meta.exif!.toString("latin1")).toContain("TestCamera");
  });

  test("removes the hidden data (place, camera) and saves as WebP", async () => {
    const result = await preparePhoto(await testPhotoWithHiddenData(400, 200));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const meta = await sharp(result.data).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(meta.iptc).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
    expect(result.data.toString("latin1")).not.toContain("TestCamera");
  });

  test("turns the photo the right way up before removing the hidden data", async () => {
    const result = await preparePhoto(await testPhotoWithHiddenData(400, 200));
    if (!result.ok) throw new Error(result.error);
    const meta = await sharp(result.data).metadata();
    // 400 wide x 200 tall, marked "turn 90 degrees", becomes 200 wide x 400 tall
    expect([meta.width, meta.height]).toEqual([200, 400]);
  });

  test("shrinks large photos, and leaves small ones their size", async () => {
    const big = await preparePhoto(await sharp({ create: { width: 3200, height: 2000, channels: 3, background: "#fff" } }).png().toBuffer());
    if (!big.ok) throw new Error(big.error);
    const bigMeta = await sharp(big.data).metadata();
    expect(Math.max(bigMeta.width!, bigMeta.height!)).toBe(PHOTO_MAX_SIDE);

    const small = await preparePhoto(await sharp({ create: { width: 300, height: 200, channels: 3, background: "#fff" } }).png().toBuffer());
    if (!small.ok) throw new Error(small.error);
    expect((await sharp(small.data).metadata()).width).toBe(300);
  });

  test("refuses files that aren't photos, and photos over 4 MB", async () => {
    const notPhoto = await preparePhoto(Buffer.from("this is not a picture"));
    expect(notPhoto).toEqual({ ok: false, error: expect.stringContaining("couldn't be opened as a photo") });

    const gif = await preparePhoto(await sharp({ create: { width: 10, height: 10, channels: 3, background: "#fff" } }).gif().toBuffer());
    expect(gif).toEqual({ ok: false, error: "Please choose a JPEG, PNG or WebP photo." });

    const tooBig = await preparePhoto(Buffer.alloc(PHOTO_MAX_BYTES + 1));
    expect(tooBig).toEqual({ ok: false, error: expect.stringContaining("4 MB or smaller") });
  });
});
