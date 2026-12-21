import { test, expect } from "@playwright/test";
import { demoAdminAllowed } from "../src/lib/demo-rules";

/**
 * The demo admin login (decided Nov 18): only on a developer's own computer (`pnpm dev`, which runs
 * in "development" mode). The live site and Vercel previews run in "production" mode and must
 * never offer it.
 */
test.describe("Demo admin login", () => {
  test("allowed only in development mode", () => {
    expect(demoAdminAllowed("development")).toBe(true);
    expect(demoAdminAllowed("production")).toBe(false);
    expect(demoAdminAllowed("test")).toBe(false);
    expect(demoAdminAllowed(undefined)).toBe(false);
  });
});
