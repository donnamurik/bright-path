import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

/**
 * Settings for the accessibility tests (run with `pnpm test:a11y`).
 * The tests open each page in a hidden browser and scan it with axe,
 * the same engine the axe DevTools browser extension uses.
 */

// Demo passwords for the tests live in .env.local (never in the code).
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PORT = 3000;

export default defineConfig({
  testDir: "tests",
  // Pages can take a while the first time the dev server builds them
  timeout: 60_000,
  // After a click or a save, wait up to 10 seconds for the page to change. The dev server can
  // take a little over 5 seconds (the usual limit) when every test is running at once.
  expect: { timeout: 10_000 },
  workers: process.env.CI ? 1 : 2,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
  },
  projects: [
    // Logs in once per role and saves the login for the scans
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    // Quick checks that don't need a browser or a login (for example automatic moderation)
    { name: "unit", testMatch: /\.unit\.spec\.ts/ },
    {
      name: "computer",
      testMatch: /a11y\.spec\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // Phone size too, because the phone menu is different
      name: "phone",
      testMatch: /a11y\.spec\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Pixel 7"] },
    },
  ],
  // Starts the app (or uses the one already running on port 3000)
  webServer: {
    command: "pnpm dev",
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
