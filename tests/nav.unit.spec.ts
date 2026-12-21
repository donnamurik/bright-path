import { test, expect } from "@playwright/test";
import { MENU } from "../src/lib/nav";
import { HOME } from "../src/lib/roles";

/**
 * One menu order for every role (decided Nov 23): Home, News, Schedule, My Groups (admins:
 * Groups), Projects, Community, Messages, Resources, then the role's own items. Each role sees
 * only the items it has. Runs without a browser.
 */
const ORDER = ["/news", "/schedule", "/my-programs", "/projects", "/community", "/messages", "/resources"];

test.describe("menu order", () => {
  for (const [role, items] of Object.entries(MENU)) {
    test(`${role}: Home first, then the shared order, then its own items`, () => {
      expect(items[0]).toMatchObject({ label: "Home", href: HOME[role as keyof typeof HOME] });
      const shared = items.slice(1).filter((i) => ORDER.includes(i.href)).map((i) => ORDER.indexOf(i.href));
      expect(shared).toEqual([...shared].sort((a, b) => a - b));
      // The role's own items come after all the shared ones
      const firstOwn = items.findIndex((i, n) => n > 0 && !ORDER.includes(i.href));
      if (firstOwn > 0) expect(items.slice(firstOwn).every((i) => !ORDER.includes(i.href))).toBe(true);
    });
  }

  test("facilitators have their own home page", () => {
    expect(HOME.instructor).toBe("/facilitator");
  });
});
