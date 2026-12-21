/**
 * Community limits, in one place for both the form (in the browser) and the server.
 * No server-only code here, so the browser can use it.
 */

/** The longest post */
export const POST_LIMIT = 2000;

/** The longest photo description (alt text) */
export const ALT_LIMIT = 300;

/** The largest photo people can choose. Vercel accepts at most 4.5 MB per request. */
export const PHOTO_MAX_BYTES = 4 * 1024 * 1024;
