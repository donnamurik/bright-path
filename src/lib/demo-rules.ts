/**
 * May the demo ADMIN be used with "Log in as a demo account"? Only while the app runs on
 * a developer's own computer with `pnpm dev` ("development" mode), so admin tools such as Review can
 * be tested there (decided Nov 18). The live site and Vercel previews always run in
 * "production" mode, so they never offer an admin demo login: on a public page it would let
 * anyone in as an admin (an admin can also send real texts and emails through Bird).
 * No server-only code here, so it's quick to test (tests/demo-rules.unit.spec.ts).
 */
export function demoAdminAllowed(mode: string | undefined = process.env.NODE_ENV): boolean {
  return mode === "development";
}
