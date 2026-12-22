import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { MENU, TABS } from "../src/lib/nav";
import { PARENT_REACTIONS, parentCommunityNote } from "../src/lib/community-rules";
import type { Role } from "../src/lib/roles";
import { VIEW_AS_COOKIE, VIEWABLE_ROLES } from "../src/lib/view-as";
import { SLOW_DATABASE_TEST_COOKIE } from "../src/lib/time-limits";
import { ACCOUNTS, authFile, skipReason } from "./accounts";
import { formatDay, localDay } from "../src/lib/local-time";
import { RULES_VERSION } from "../src/lib/community-rules-text";

/**
 * Accessibility scan (project rule: every page must pass an axe scan).
 * Each role's pages come from the menu in src/lib/nav.ts, so new menu items are scanned
 * automatically. Pages that aren't in a menu are listed below.
 */

/** Pages anyone can open without logging in. */
const LOGGED_OUT_PAGES = ["/", "/login", "/auth/error"];

/** Pages a role can open that aren't in its menu. */
const EXTRA_PAGES: Partial<Record<Role, string[]>> = {
  // My profile is in the account menu for every role; Blocked for students
  // The audit log is linked from Review, the message log from the admin home page
  // People and Demo Logins are in the admin home page's Tools list (Nov 24)
  // Community rules, Our Promises and Notification Settings (Nov 28) are in the account menu for every role too,
  // and Privacy and Safety
  // Message Parents is linked from Messages for facilitators and admins
  admin: ["/instructor", "/messages/parents", "/messages/parents/sent", "/profile", "/settings", "/privacy", "/promises", "/rules", "/welcome", "/admin/audit-log", "/admin/messages", "/admin/people", "/admin/demo-accounts", "/admin/groups", "/admin/peer-groups", "/admin/teams"],
  // The welcome's step 1 (Nov 27) stays readable after agreeing, so it's scanned for every role
  // Their avatar builder is opened from the pen on their picture (Nov 28)
  student: ["/profile", "/profile/avatar", "/settings", "/privacy", "/promises", "/rules", "/welcome", "/blocked"],
  parent: ["/profile", "/settings", "/privacy", "/promises", "/rules", "/welcome"],
  instructor: ["/messages/parents", "/messages/parents/sent", "/profile", "/settings", "/privacy", "/promises", "/rules", "/welcome"],
  mentor: ["/profile", "/settings", "/privacy", "/promises", "/rules", "/welcome"],
};

/**
 * Accounts a test logs in by itself (not the saved logins from auth.setup.ts) agree to the
 * community rules first, so they land on the page the test is about, not on /rules.
 */
async function agreeToRulesFirst(email: string) {
  const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await db
    .from("profiles")
    .update({ rules_version: RULES_VERSION, rules_accepted_at: new Date().toISOString() })
    .ilike("email", exactEmail(email));
  expect(error).toBeNull();
}

/**
 * An email for an ilike match (demo emails are stored with mixed capitals) that matches only
 * that address: "_" and "%" would otherwise match any character (from the code review).
 */
function exactEmail(email: string): string {
  return email.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * The admin People page's form for this person (Dec 9: the page is a table, and "Edit" opens each
 * person's form under their row). Opens it if it's closed, and returns the form.
 */
async function personForm(page: Page, name: string) {
  const form = page.getByRole("form", { name });
  if (!(await form.isVisible())) {
    await page.locator("summary").filter({ has: page.getByText(name, { exact: true }) }).first().click({ timeout: 30_000 });
  }
  await expect(form).toBeVisible({ timeout: 30_000 });
  return form;
}

async function scan(page: Page, path: string) {
  await page.goto(path);

  // Make sure we weren't sent somewhere else (e.g. back to /login)
  // (Compared without ?tab=..., so a page's tabs can be scanned too, Dec 10)
  expect(new URL(page.url()).pathname, `Expected to stay on ${path}`).toBe(new URL(path, "http://localhost").pathname);

  // Wait for the "Loading…" placeholders to be replaced by the real page
  await expect(page.getByText("Loading…")).toHaveCount(0, { timeout: 30_000 });

  const results = await new AxeBuilder({ page })
    .exclude("nextjs-portal") // Next.js's own dev-mode overlay, not part of our app
    .analyze();

  const report = results.violations
    .map(
      (v) =>
        `\n• ${v.id} (${v.impact}): ${v.help}\n  ${v.helpUrl}\n` +
        v.nodes.map((n) => `    - ${n.target.join(" ")}`).join("\n"),
    )
    .join("\n");

  expect(results.violations.length, `axe found problems on ${path}:${report}`).toBe(0);
}

test.describe("logged out", () => {
  for (const path of LOGGED_OUT_PAGES) {
    test(path, async ({ page }) => {
      await scan(page, path);
      // The mission line, on the home page and the login page
      if (path === "/" || path === "/login") {
        await expect(page.getByRole("figure", { name: "Our mission" }).locator("blockquote")).toHaveText(
          "Every student, on their own path.",
        );
        // The mentor application isn't on the logged-out home page: everyone who logs in is
        // already in the program, so it's on Resources to share with someone else (Nov 24)
        if (path === "/") await expect(page.getByRole("link", { name: /mentor application/i })).toHaveCount(0);
      }
      // Dec 12: the same footer as every page, with an email to the Program Office when logged out
      await expect(page.getByRole("contentinfo").getByRole("link", { name: "Contact the Program Office" })).toHaveAttribute(
        "href",
        "mailto:programs@example.org",
      );
    });
  }
});

for (const account of ACCOUNTS) {
  const label = account.role === "instructor" ? "facilitator" : account.role;
  const pages = [...MENU[account.role].map((item) => item.href), ...(EXTRA_PAGES[account.role] ?? [])];

  test.describe(`as ${label}`, () => {
    const reason = skipReason(account);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile(account.role) });

    for (const path of pages) {
      test(path, async ({ page }) => scan(page, path));
    }
  });
}

/**
 * Admin "View as": the admin sees each role's home page with a demo person's data,
 * with the banner showing, and nothing can be sent while viewing.
 */
test.describe("as admin, viewing as another role", () => {
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;
  const reason = skipReason(admin);
  test.skip(reason !== null, reason ?? "");
  if (reason === null) test.use({ storageState: authFile("admin") });

  for (const role of VIEWABLE_ROLES) {
    const label = role === "instructor" ? "facilitator" : role;
    const home = MENU[role][0].href; // the first menu item is that role's home page

    test(`${label} view`, async ({ page, context, baseURL }) => {
      await context.addCookies([{ name: VIEW_AS_COOKIE, value: role, url: baseURL! }]);
      await scan(page, home);
      await expect(page.getByText("demo data, read-only")).toBeVisible();
    });
  }

  test("sending is blocked while viewing as another role", async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: VIEW_AS_COOKIE, value: "instructor", url: baseURL! }]);
    const res = await page.request.post("/api/notify-students", { data: {} });
    expect(res.status()).toBe(401);
  });
});

/**
 * Automatic logout after 30 minutes without activity. The test speeds up the
 * page's clock: the "Still There?" warning appears at 28 minutes, passes the axe scan,
 * and "Stay logged in" closes it. (The logout itself isn't run here, because it would end
 * the saved demo login that the other tests share.)
 */
test.describe("automatic logout", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const reason = skipReason(student);
  test.skip(reason !== null, reason ?? "");
  if (reason === null) test.use({ storageState: authFile("student") });

  test("warning before logout, and Stay logged in", async ({ page }) => {
    await page.clock.install();
    await page.goto("/student");
    await expect(page.getByText("Loading…")).toHaveCount(0, { timeout: 30_000 });
    // Wait until the timer's code is running (it marks the hidden dialog with data-timer="on")
    await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });

    await page.clock.fastForward("28:10");
    const dialog = page.getByRole("dialog", { name: "Still There?" });
    await expect(dialog).toBeVisible();

    const results = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
    expect(results.violations.map((v) => v.id), "axe problems with the warning open").toEqual([]);

    await dialog.getByRole("button", { name: "Stay logged in" }).click();
    await expect(dialog).toBeHidden();
  });
});

/**
 * Group chat links: the Tech Explorers has a demo Slack channel link, and the
 * program has demo Slack and WhatsApp links (WhatsApp is program-wide for now). A student
 * sees the group's Slack on its page (opening in a new tab), all three on their home page, and the
 * program's in Messages. Mentors don't see them (until the program director decides). Admins see the program
 * links on the admin home page; on a group's Edit page a link that isn't Slack's is refused.
 */
test.describe("Group chat links", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;
  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("students open the group's Slack and WhatsApp; admins set them, and only real links", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const reason = skipReason(student) ?? skipReason(admin);
    test.skip(reason !== null, reason ?? "");
    const { data: club } = await db().from("classes").select("id").eq("name", "Tech Explorers").single();
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    const adminPage = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    try {
      await scan(studentPage, `/my-programs/${club!.id}`);
      const links = studentPage.getByRole("region", { name: "Also Chat On" });
      const slack = links.getByRole("link", { name: /Open our Slack channel/ });
      await expect(slack).toHaveAttribute("href", /^https:\/\/[a-z0-9-]+\.slack\.com\//);
      await expect(slack).toHaveAttribute("target", "_blank");
      // Their home page: the group's Slack, and the program's Slack and WhatsApp
      await studentPage.goto("/student");
      const home = studentPage.getByRole("region", { name: /Your Group$/ });
      await expect(home.getByRole("link", { name: /Your group.s Slack channel/ })).toBeVisible({ timeout: 30_000 });
      await expect(home.getByRole("link", { name: /Bright Path WhatsApp/ })).toHaveAttribute("href", /^https:\/\/chat\.whatsapp\.com\//);
      // WhatsApp is program-wide for now, on Messages
      await scan(studentPage, "/messages");
      const outside = studentPage.getByRole("region", { name: "Bright Path Outside the App" });
      await expect(outside.getByRole("link", { name: /Open Bright Path on Slack/ })).toHaveAttribute("href", /slack\.com\//);
      await expect(outside.getByRole("link", { name: /Open the Bright Path WhatsApp group/ })).toHaveAttribute("href", /^https:\/\/chat\.whatsapp\.com\//);

      // Admins: the Chat Links form refuses a link that isn't Slack's
      await scan(adminPage, `/my-programs/${club!.id}/edit`);
      // The program-wide links are on the admin Links page (Dec 8: the admin home became tool tiles), scanned
      await scan(adminPage, "/admin/links");
      await expect(adminPage.getByRole("region", { name: "Program Chat Links" }).getByLabel(/Bright Path WhatsApp group invite link/)).toHaveValue(
        /^https:\/\/chat\.whatsapp\.com\//,
        { timeout: 30_000 },
      );
      await adminPage.goto(`/my-programs/${club!.id}/edit`);
      const form = adminPage.getByRole("region", { name: "Chat Links" });
      await form.getByLabel(/Slack channel link/).fill("https://example.com/not-slack");
      await form.getByRole("button", { name: "Save the chat links" }).click();
      await expect(form.getByText(/needs to start with https:\/\/ and be a slack\.com address/)).toBeVisible({ timeout: 30_000 });
    } finally {
      await studentPage.context().close();
      await adminPage.context().close();
    }
  });
});

/**
 * Uniform home pages: every role's home follows
 * the student home's layout: a greeting, the next card beside a side card, then What's New (admins:
 * Your Next Steps, a black Next Session card and the tool tiles). Each home is also scanned with
 * the menu pages.
 */
test.describe("Home pages", () => {
  test("every role's home has the greeting, the side card and What's New", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const homes: { role: (typeof ACCOUNTS)[number]["role"]; path: string; black: RegExp; last: RegExp }[] = [
      { role: "instructor", path: "/facilitator", black: /^My Groups$/, last: /^What.s New/ },
      { role: "mentor", path: "/mentor", black: /^My Students$/, last: /^What.s New/ },
      { role: "parent", path: "/parent", black: /^From the Bright Path Team$/, last: /^What.s New/ },
      { role: "admin", path: "/admin", black: /^Next Session$/, last: /^Tools$/ },
    ];
    for (const home of homes) {
      const account = ACCOUNTS.find((a) => a.role === home.role)!;
      if (skipReason(account) !== null) continue;
      const page = await (await browser.newContext({ storageState: authFile(home.role) })).newPage();
      try {
        await page.goto(home.path);
        await expect(page.getByRole("heading", { level: 1, name: /^(Hi|Welcome), .+!$/ })).toBeVisible({ timeout: 30_000 });
        await expect(page.getByRole("region", { name: home.black })).toBeVisible();
        await expect(page.getByRole("region", { name: home.last })).toBeVisible();
        if (home.role === "admin") {
          // Nine tool tiles, each a link to its tool (Peer Groups Dec 16, Project Teams Dec 17, Career Groups Dec 18)
          await expect(page.getByRole("region", { name: "Tools" }).getByRole("link")).toHaveCount(9);
        }
      } finally {
        await page.context().close();
      }
    }
  });
});

/**
 * Privacy and Safety: in everyone's account menu. A student's page has their own
 * settings (one-on-one messages, badges, Blocked); a parent's is worded for parents, with only
 * the settings parents have. Every role's page is also scanned (EXTRA_PAGES).
 */
test.describe("Privacy and Safety", () => {
  test("a student opens it from their account menu; a parent sees a parent's version", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const student = ACCOUNTS.find((a) => a.role === "student")!;
    const parent = ACCOUNTS.find((a) => a.role === "parent")!;
    const reason = skipReason(student) ?? skipReason(parent);
    test.skip(reason !== null, reason ?? "");
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    const parentPage = await (await browser.newContext({ storageState: authFile("parent") })).newPage();
    try {
      await studentPage.goto("/community");
      await studentPage.getByRole("button", { name: "Account menu" }).click();
      await studentPage.getByRole("link", { name: "Privacy and safety" }).click();
      await expect(studentPage).toHaveURL(/\/privacy$/, { timeout: 30_000 });
      await expect(studentPage.getByRole("heading", { level: 1, name: "Privacy and Safety" })).toBeVisible({ timeout: 30_000 });
      const studentSettings = studentPage.getByRole("region", { name: "Settings You Control" });
      await expect(studentSettings.getByRole("link", { name: "One-on-one messages" })).toBeVisible();
      await expect(studentSettings.getByRole("link", { name: "Blocked" })).toBeVisible();

      await parentPage.goto("/privacy");
      await expect(parentPage.getByText(/your child.s My Path is private to them/i)).toBeVisible({ timeout: 30_000 });
      const parentSettings = parentPage.getByRole("region", { name: "Settings You Control" });
      await expect(parentSettings.getByRole("link", { name: "Notification settings" })).toBeVisible();
      await expect(parentSettings.getByRole("link", { name: "Blocked" })).toHaveCount(0);
    } finally {
      await studentPage.context().close();
      await parentPage.context().close();
    }
  });
});

/**
 * Students' photos: an admin ticks a student's photo permission on the People
 * page; their photo post waits on Review as "Photo Waiting for Approval" (only they see it) until a
 * staff member allows it. The test picture is a plain teal square, never a photo of a person.
 * Their permission, the post and its photo are removed at the end.
 */
test.describe("Students' photos", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;
  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("with photo permission, their photo waits for a staff member, then shows", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(240_000);
    const reason = skipReason(student) ?? skipReason(admin);
    test.skip(reason !== null, reason ?? "");
    const { data: studentRow } = await db().from("profiles").select("id, first_name, last_name, photo_permission").ilike("email", student.email!).single();
    const studentName = `${studentRow!.first_name} ${studentRow!.last_name}`.trim();
    // Letters only: a long number would be refused as a possible phone number
    const words = `Our team poster, photo test ${Date.now().toString(36).replace(/[0-9]/g, (d) => "abcdefghij"[Number(d)])}`;
    const picture = {
      name: "test-square.png",
      mimeType: "image/png",
      buffer: await sharp({ create: { width: 40, height: 40, channels: 3, background: "#00818a" } }).png().toBuffer(),
    };
    const adminPage = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    try {
      // An admin gives their photo permission on the People page
      await adminPage.goto("/admin/people");
      const form = await personForm(adminPage, studentName);
      await form.getByRole("checkbox", { name: "Photo permission" }).check();
      await form.getByRole("button", { name: /^Save/ }).click();
      await expect(form.getByText("Saved.")).toBeVisible({ timeout: 30_000 });

      // They post a photo with the photo rules; it's held for a staff member. Community can be slow on
      // GitHub right after a save: if it shows "Taking Longer Than Usual", load it once more
      for (let attempt = 1; ; attempt++) {
        await studentPage.goto("/community");
        try {
          await expect(studentPage.getByText("New post")).toBeVisible({ timeout: 45_000 });
          break;
        } catch (error) {
          if (attempt === 2) throw error;
        }
      }
      await studentPage.getByText("New post").click({ timeout: 15_000 });
      await studentPage.getByLabel("What would you like to share?").fill(words);
      await expect(studentPage.locator('input[name="photo"]')).toBeAttached({ timeout: 15_000 });
      await studentPage.locator('input[name="photo"]').setInputFiles(picture);
      await expect(studentPage.getByText("Photo Rules", { exact: true })).toBeVisible();
      await studentPage.getByLabel("Describe the photo").fill("A teal square");
      await studentPage.getByRole("checkbox", { name: /follows the photo rules/ }).check();
      const scan1 = await new AxeBuilder({ page: studentPage }).exclude("nextjs-portal").analyze();
      expect(scan1.violations.map((v) => v.id)).toEqual([]);
      await studentPage.getByRole("button", { name: "Post", exact: true }).click({ timeout: 15_000 });
      // The form's own message (not the hint under the photo field): an error here would show as an alert
      await expect(studentPage.locator("form").getByRole("alert")).toHaveCount(0, { timeout: 30_000 });
      await expect(studentPage.locator("form").getByRole("status")).toContainText("Thanks for sharing! A staff member checks every photo", { timeout: 30_000 });

      // On Review it waits as a photo, and the admin allows it
      await adminPage.goto("/admin/review");
      const card = adminPage.getByRole("article").filter({ hasText: words });
      await expect(card.getByText("Photo Waiting for Approval")).toBeVisible({ timeout: 30_000 });
      await card.getByRole("button", { name: "Allow this post" }).click({ timeout: 15_000 });
      await expect(adminPage.getByRole("article").filter({ hasText: words })).toHaveCount(0, { timeout: 30_000 });

      // Now it's in the feed, with its description
      const { data: post } = await db().from("posts").select("status").eq("body", words).single();
      expect(post!.status).toBe("visible");
      await studentPage.goto("/community");
      await expect(studentPage.getByRole("img", { name: "A teal square" }).first()).toBeVisible({ timeout: 30_000 });
    } finally {
      const { data: posts } = await db().from("posts").select("id, image_url").eq("body", words);
      for (const p of posts ?? []) {
        if (p.image_url) await db().storage.from("community-photos").remove([p.image_url as string]);
        await db().from("posts").delete().eq("id", p.id);
      }
      // Its moderation record stays: those can't be deleted (the audit trail), like other moderation tests
      if (studentRow) await db().from("profiles").update({ photo_permission: studentRow.photo_permission }).eq("id", studentRow.id);
      await adminPage.context().close();
      await studentPage.context().close();
    }
  });
});

/**
 * Keeping only what's needed. An admin deletes a temporary demo student's account
 * on the People page: a wrong name is refused, then everything about them is gone (their profile,
 * their post, the copy of their words in moderation records, and their login). The daily clean-up page
 * refuses anyone without Vercel's secret.
 */
test.describe("Delete an account and the clean-up", () => {
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;
  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("an admin deletes an account, and everything about their goes", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const reason = skipReason(admin);
    test.skip(reason !== null, reason ?? "");
    const tag = Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 6);
    const email = `delivered+deletetest${tag}@messagebird.dev`;
    const lastName = `Test ${tag}`;
    const { data: created, error } = await db().auth.admin.createUser({ email, email_confirm: true });
    expect(error).toBeNull();
    const userId = created.user!.id;
    const { data: profile } = await db()
      .from("profiles")
      .insert({ user_id: userId, role: "student", first_name: "Delete", last_name: lastName, email, is_demo: true })
      .select("id")
      .single();
    const personId = profile!.id as string;
    await db().from("posts").insert({ author_id: personId, body: `delete test post ${tag}`, status: "visible" });
    await db().from("moderation_checks").insert({ author_id: personId, kind: "post", location: "delete test", outcome: "held", category: "unkind", reason: "test", text: `delete test words ${tag}` });

    const page = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    try {
      await scan(page, "/admin/people");
      const form = page.getByRole("form", { name: "Delete an account" });
      await form.getByLabel("Account to delete").selectOption({ label: `Delete ${lastName} (student)` });
      await form.getByLabel("Type their full name to confirm").fill("Someone Else");
      await form.getByRole("button", { name: "Delete this account" }).click();
      await expect(form.getByRole("alert")).toContainText("type their full name exactly", { timeout: 30_000 });

      await form.getByLabel("Account to delete").selectOption({ label: `Delete ${lastName} (student)` });
      await form.getByLabel("Type their full name to confirm").fill(`Delete ${lastName}`);
      await form.getByRole("button", { name: "Delete this account" }).click();
      await expect(page.getByRole("form", { name: "Delete an account" }).getByRole("status")).toContainText("Deleted.", { timeout: 30_000 });

      const [prof, posts, checks, login] = await Promise.all([
        db().from("profiles").select("id").eq("id", personId),
        db().from("posts").select("id").eq("author_id", personId),
        db().from("moderation_checks").select("id").eq("text", `delete test words ${tag}`),
        db().auth.admin.getUserById(userId),
      ]);
      expect(prof.data ?? []).toHaveLength(0);
      expect(posts.data ?? []).toHaveLength(0);
      expect(checks.data ?? []).toHaveLength(0);
      expect(login.data.user).toBeNull();
    } finally {
      // Only if the test stopped before the delete: remove what it made
      await db().from("posts").delete().eq("author_id", personId);
      await db().from("profiles").delete().eq("id", personId);
      await db().auth.admin.deleteUser(userId).catch(() => {});
      await page.context().close();
    }
  });

  test("the daily clean-up refuses anyone without Vercel's secret", async ({ request }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    const response = await request.get("/api/cleanup");
    expect(response.status()).toBe(401);
    const wrong = await request.get("/api/cleanup", { headers: { authorization: "Bearer not-the-secret" } });
    expect(wrong.status()).toBe(401);
  });
});

/**
 * Bright Path Links: admins set the links to the sign-up system and the Bright Path site on
 * the admin Links page (only example.org addresses). Each site shows the right view for whoever
 * logs in, so everyone sees both logins on Resources, under Bright Path Links (Dec 6: not on home
 * pages), opening in a new tab, with a line for their role. Students, parents and facilitators also see
 * the mentor application, and mentors share it from their home page. The site link is put back.
 */
test.describe("Bright Path Links", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const parent = ACCOUNTS.find((a) => a.role === "parent")!;
  const mentor = ACCOUNTS.find((a) => a.role === "mentor")!;
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;
  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("admins set the links, only example.org ones; each role sees its own", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const reason = skipReason(student) ?? skipReason(parent) ?? skipReason(mentor) ?? skipReason(admin);
    test.skip(reason !== null, reason ?? "");
    const { data: before } = await db().from("program_links").select("*").maybeSingle();
    const testLink = "https://brightpath.example.org/?from=test-177";
    const adminPage = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    const parentPage = await (await browser.newContext({ storageState: authFile("parent") })).newPage();
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    const mentorPage = await (await browser.newContext({ storageState: authFile("mentor") })).newPage();
    try {
      await adminPage.goto("/admin");
      await adminPage.getByRole("region", { name: "Tools" }).getByRole("link", { name: /^Links/ }).click();
      await expect(adminPage).toHaveURL(/\/admin\/links$/, { timeout: 30_000 });
      const form = adminPage.getByRole("region", { name: "Bright Path Links" });
      const site = form.getByLabel(/Bright Path site login/);
      await site.fill("https://brightpath-test.example.com/login");
      await form.getByRole("button", { name: "Save the Bright Path links" }).click();
      await expect(form.getByText(/needs to start with https:\/\/ and be a example\.org address/)).toBeVisible({ timeout: 30_000 });
      await site.fill(testLink);
      await form.getByRole("button", { name: "Save the Bright Path links" }).click();
      await expect(form.getByText(/^Saved\./)).toBeVisible({ timeout: 30_000 });

      // A parent finds the card on Resources, and their links on its page, opening in a new tab (scanned)
      await parentPage.goto("/resources");
      await parentPage.getByRole("link", { name: /Bright Path Links/ }).click();
      await expect(parentPage).toHaveURL(/\/resources\/bright-path-links$/, { timeout: 30_000 });
      await scan(parentPage, "/resources/bright-path-links");
      const parentLinks = parentPage.getByRole("main");
      const siteLink = parentLinks.getByRole("link", { name: /Log in to the Bright Path site/ });
      await expect(siteLink).toHaveAttribute("href", testLink);
      await expect(siteLink).toHaveAttribute("target", "_blank");
      await expect(parentLinks.getByRole("link", { name: /Log in to the sign-up system/ })).toHaveAttribute("href", /^https:\/\/([a-z0-9-]+\.)*example\.org/);
      // Parents may know great mentors (Dec 6), so the application is in their list too
      await expect(parentLinks.getByRole("link", { name: /The mentor application/ })).toBeVisible();

      // A student sees the sign-up system, with their badges mentioned, and the mentor application
      await studentPage.goto("/resources/bright-path-links");
      const studentLinks = studentPage.getByRole("main");
      await expect(studentLinks.getByRole("link", { name: /Log in to the sign-up system/ })).toBeVisible({ timeout: 30_000 });
      await expect(studentLinks.getByText(/your skill badges/)).toBeVisible();
      await expect(studentLinks.getByRole("link", { name: /The mentor application/ })).toBeVisible();
      // Not on their home page any more (Dec 6: home stays calm)
      await studentPage.goto("/student");
      await expect(studentPage.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 30_000 });
      await expect(studentPage.getByRole("link", { name: /Log in to the sign-up system/ })).toHaveCount(0);

      // A mentor reaches the mentor portal through the site, and shares the application from home
      await mentorPage.goto("/resources/bright-path-links");
      await expect(mentorPage.getByRole("main").getByText(/The mentor portal/)).toBeVisible({ timeout: 30_000 });
      await expect(mentorPage.getByRole("main").getByRole("link", { name: /The mentor application/ })).toHaveCount(0);
      await mentorPage.goto("/mentor");
      // A cleared mentor shares it from What's New (Dec 8); one in training, from the line under their steps
      await expect(mentorPage.getByRole("link", { name: /Share( ?: the mentor| the) application/ })).toHaveAttribute("href", /^https:\/\/([a-z0-9-]+\.)*example\.org/, {
        timeout: 30_000,
      });
    } finally {
      // The whole row as it was, or none if there wasn't one
      if (before) await db().from("program_links").upsert(before, { onConflict: "id" });
      else await db().from("program_links").delete().eq("id", true);
      await adminPage.context().close();
      await parentPage.context().close();
      await studentPage.context().close();
      await mentorPage.context().close();
    }
  });
});

/**
 * Badges: the sign-up system awards them, the app shows them. Test Student A has the
 * demo badges for Oct 3, Oct 24 and Nov 21. They see the season in My Path, with the real
 * buttons; their facilitator sees them on their profile while they show them, and not after they
 * turns that off. Their choice is put back at the end.
 */
test.describe("Badges", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const instructor = ACCOUNTS.find((a) => a.role === "instructor")!;

  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("a student sees their badges and chooses whether their profile shows them", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const reason = skipReason(student) ?? skipReason(instructor);
    test.skip(reason !== null, reason ?? "");
    const { data: me } = await db().from("profiles").select("id, show_badges").ilike("email", exactEmail(student.email!)).single();
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    const staffPage = await (await browser.newContext({ storageState: authFile("instructor") })).newPage();
    try {
      await db().from("profiles").update({ show_badges: true }).eq("id", me!.id);

      // My Path: the whole season, the earned ones with a link to the sign-up system
      await scan(studentPage, "/my-path");
      const mine = studentPage.getByRole("region", { name: "My Badges" });
      await expect(mine.getByText("3 earned so far this season")).toBeVisible({ timeout: 30_000 });
      const season = mine.getByRole("list", { name: "Your skill badges this season" });
      await expect(season.getByText("Growth Mindset", { exact: true })).toBeVisible();
      await expect(season.getByText("Self-Advocacy", { exact: true })).toBeVisible();
      // Later Saturdays are listed too (faded, "Coming ..." until their day)
      await expect(season.getByText("Critical Thinking", { exact: true })).toBeVisible();
      await expect(season.getByRole("link", { name: /See it on the sign-up system/ })).toHaveCount(3);

      // Their facilitator sees them on their profile
      await staffPage.goto(`/people/${me!.id}`);
      await expect(staffPage.getByRole("list", { name: /badges$/ }).getByText("Communication", { exact: true })).toBeVisible({ timeout: 30_000 });

      // They turn it off: only they see them now
      await mine.getByLabel("Show my badges on my profile").uncheck();
      await mine.getByRole("button", { name: "Save" }).click();
      await expect(mine.getByText("Saved. Only you and the Bright Path staff can see your badges.")).toBeVisible({ timeout: 30_000 });
      await staffPage.reload();
      await expect(staffPage.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 30_000 });
      await expect(staffPage.getByRole("list", { name: /badges$/ })).toHaveCount(0);
    } finally {
      await db().from("profiles").update({ show_badges: me!.show_badges }).eq("id", me!.id);
      await studentPage.context().close();
      await staffPage.context().close();
    }
  });
});

/**
 * My Path: private to each student. Test Student A (11th–12th) saves their
 * direction, ticks an area on the career wheel and a portfolio piece; nobody else can open their
 * My Path. Their My Path is cleared again at the end. (No safety phrases here: those email staff.)
 */
test.describe("My Path", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const mentor = ACCOUNTS.find((a) => a.role === "mentor")!;

  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("a student saves their direction, interests and a portfolio piece", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const reason = skipReason(student);
    test.skip(reason !== null, reason ?? "");
    const { data: me } = await db().from("profiles").select("id").ilike("email", student.email!).single();
    const page = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    try {
      await scan(page, "/my-path");
      await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      // Dec 12: who sees what, with their three sharing switches, all off at first
      const sharing = page.getByRole("region", { name: "Who Sees Your Path" });
      await expect(sharing.getByLabel(/Share my roadmap, values and mission/)).not.toBeChecked();

      // My Direction
      const direction = page.getByRole("region", { name: "My Direction" });
      await direction.getByLabel("First choice").selectOption({ label: "Technology & Innovation" });
      await direction.getByLabel("Second choice").selectOption({ label: "Creative & Social Impact" });
      await direction.getByRole("radio", { name: /Focusing/ }).check();
      await direction.getByRole("button", { name: "Save" }).click();
      await expect(direction.getByText("Saved.")).toBeVisible({ timeout: 30_000 });

      // The career wheel
      const wheel = page.getByRole("region", { name: "Explore All Careers" });
      await wheel.getByText(/^Connecting and Supporting Success/).click();
      await wheel.getByRole("checkbox", { name: "Software Solutions" }).check();
      await wheel.getByRole("button", { name: "Save What Interests Me" }).click();
      await expect(wheel.getByText("Saved.")).toBeVisible({ timeout: 30_000 });

      // A portfolio piece, with a private note
      const portfolio = page.getByRole("region", { name: "My Portfolio" });
      const resume = portfolio.getByRole("form", { name: "First resume" });
      await resume.getByRole("checkbox", { name: "First resume" }).check();
      await resume.getByLabel(/Note/).fill("First draft done with my mentor");
      await resume.getByRole("button", { name: "Save: First resume" }).click();
      await expect(resume.getByText("Saved.")).toBeVisible({ timeout: 30_000 });

      // Still there after a reload
      await page.reload();
      await expect(
        page.getByRole("region", { name: "My Portfolio" }).getByText(/1 of \d+ portfolio pieces done\. Keep going!/),
      ).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("region", { name: "My Direction" }).getByLabel("First choice")).toHaveValue("tech");
      // Their first choice shows as a colored chip
      await expect(page.getByRole("list", { name: "Your cluster choices" })).toContainText("1st: Technology & Innovation");
    } finally {
      await db().from("portfolio_items").delete().eq("student_id", me!.id);
      await db().from("my_path").delete().eq("student_id", me!.id);
      await page.context().close();
    }
  });

  /**
   * My Path sharing and My Students: the facilitator always sees Test
   * Student A's stage and career choice on My Students and their profile, but not their roadmap until
   * they share it; then they do. Their parent never sees it. Their My Path is cleared at the end.
   */
  test("staff see their direction; their roadmap only once they share it; never their parent", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(150_000);
    const facilitator = ACCOUNTS.find((a) => a.role === "instructor")!;
    const parent = ACCOUNTS.find((a) => a.role === "parent")!;
    const reason = skipReason(student) ?? skipReason(facilitator) ?? skipReason(parent);
    test.skip(reason !== null, reason ?? "");
    const { data: me } = await db().from("profiles").select("id").ilike("email", student.email!).single();
    await db()
      .from("my_path")
      .upsert({ student_id: me!.id, stage: "navigator", first_choice: "tech", roadmap_now: "Sharing test roadmap", share_path: false, show_on_profile: false });
    const staffPage = await (await browser.newContext({ storageState: authFile("instructor") })).newPage();
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    const parentPage = await (await browser.newContext({ storageState: authFile("parent") })).newPage();
    try {
      // My Students: their stage and first choice (staff always see these)
      await scan(staffPage, "/my-students");
      // (Found by their profile link: the page shows their nickname)
      const card = staffPage.getByRole("article").filter({ has: staffPage.locator(`a[href="/people/${me!.id}"]`) });
      await expect(card.getByText("Focusing")).toBeVisible({ timeout: 30_000 });
      await expect(card.getByText("1st: Technology & Innovation")).toBeVisible();
      await scan(staffPage, "/my-students?field=tech");

      // Their profile: direction yes, roadmap not yet
      await staffPage.goto(`/people/${me!.id}`);
      await expect(staffPage.getByRole("region", { name: "Career Direction" })).toBeVisible({ timeout: 30_000 });
      await expect(staffPage.getByRole("region", { name: "Roadmap, Values and Mission" })).toHaveCount(0);

      // They share their roadmap
      await studentPage.goto("/my-path");
      const sharing = studentPage.getByRole("region", { name: "Who Sees Your Path" });
      await expect(studentPage.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      await sharing.getByLabel(/Share my roadmap, values and mission/).check();
      await sharing.getByRole("button", { name: /^Save/ }).click();
      await expect(sharing.getByText("Saved. Your sharing choices are up to date.")).toBeVisible({ timeout: 30_000 });
      await expect(studentPage.getByText("You’re sharing this with the Bright Path staff and your mentor.").first()).toBeVisible();

      // Now the facilitator sees it
      await staffPage.reload();
      const shared = staffPage.getByRole("region", { name: "Roadmap, Values and Mission" });
      await expect(shared.getByText("Sharing test roadmap")).toBeVisible({ timeout: 30_000 });
      await scan(staffPage, `/people/${me!.id}`);

      // Their parent: never their roadmap, and not their direction (they didn't put it on their profile)
      await parentPage.goto(`/people/${me!.id}`);
      await expect(parentPage.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 30_000 });
      await expect(parentPage.getByText("Sharing test roadmap")).toHaveCount(0);
      await expect(parentPage.getByRole("region", { name: "Career Direction" })).toHaveCount(0);
    } finally {
      await db().from("my_path").delete().eq("student_id", me!.id);
      await staffPage.context().close();
      await studentPage.context().close();
      await parentPage.context().close();
    }
  });

  test("mentors can't open a student's My Path", async ({ browser }) => {
    const reason = skipReason(mentor);
    test.skip(reason !== null, reason ?? "");
    const page = await (await browser.newContext({ storageState: authFile("mentor") })).newPage();
    try {
      await page.goto("/my-path");
      await expect(page).toHaveURL(/\/mentor$/, { timeout: 30_000 });
    } finally {
      await page.context().close();
    }
  });
});

// Resources is a calm hub of category cards, each opening its own page (Help Now box removed Dec 10)
test.describe("Resources", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const reason = skipReason(student);
  test.skip(reason !== null, reason ?? "");
  if (reason === null) test.use({ storageState: authFile("student") });

  test("the categories, and a category page with 988 first", async ({ page }) => {
    await scan(page, "/resources");
    // No Help Now box at the top (Dec 10): 988 is the first place in Health and Mental Health
    await expect(page.getByRole("region", { name: "Help Now" })).toHaveCount(0);
    await page.getByRole("link", { name: /^LGBTQ\+ / }).click();
    await expect(page).toHaveURL(/\/resources\/lgbtq$/, { timeout: 30_000 });
    await scan(page, "/resources/lgbtq");
    // Grouped (option B): The Trevor Project under Talk to Someone Now, PFLAG under Ongoing Support
    await expect(page.getByRole("region", { name: "Ongoing Support" }).getByRole("heading", { level: 3, name: "PFLAG" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Visit their website.*PFLAG/ })).toHaveAttribute("target", "_blank");
    await scan(page, "/resources/scholarships");
    await scan(page, "/resources/internships-and-jobs");
    await scan(page, "/resources/health");
    const now = page.getByRole("region", { name: "Talk to Someone Now" });
    await expect(now.getByRole("heading", { level: 3 }).first()).toHaveText(/988/);
    await expect(now.getByText("Start here any time")).toBeVisible();
    await expect(now.getByRole("link", { name: "Call 988" })).toHaveAttribute("href", "tel:988");
  });
});

test("login page explains an automatic logout", async ({ page }) => {
  await page.goto("/login?idle=1");
  await expect(page.getByText("You were logged out after 30 minutes without activity.")).toBeVisible();
  const results = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
});

/**
 * Staff sign-in with Google: the button is on the login page, and someone turned
 * away (not an existing staff account) is told to use the email link. Google itself isn't
 * opened in tests.
 */
test("login page offers staff Google sign-in and explains a refusal", async ({ page }) => {
  await page.goto("/login?google=staff-only");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  // By its text: Next.js adds its own (hidden) alert region to every page
  await expect(page.getByRole("alert").filter({ hasText: "Google sign-in is only for staff" })).toBeVisible();
  const results = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
});

/**
 * News: the filters show only one kind of post, and a post for one program
 * (Tech Explorers) is shown only to people connected to that program. Uses the demo posts
 * from supabase/add-news.sql.
 */
test.describe("News", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const mentor = ACCOUNTS.find((a) => a.role === "mentor")!;

  test.describe("as a student", () => {
    const reason = skipReason(student);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("student") });

    test("each filter shows only its kind of post", async ({ page }) => {
      for (const [type, label] of [["announcement", "Announcement"], ["story", "Story"], ["closure", "Closure"], ["reminder", "Reminder"]]) {
        await page.goto(`/news?type=${type}`);
        const tags = page.locator("article p span.uppercase");
        await expect(tags.first()).toBeVisible();
        // textContent, not innerText: the tag is shown in capitals by styling only
        for (const text of await tags.allTextContents()) expect(text.trim()).toBe(label);
        await expect(page.getByRole("link", { name: `${label === "Story" ? "Stories" : label + "s"}` })).toHaveAttribute("aria-current", "page");
      }
    });

    test("sees the Tech Explorers post (they're in Tech Explorers)", async ({ page }) => {
      await page.goto("/news");
      await expect(page.getByRole("heading", { name: "Tech Explorers: Bring Your Project Ideas" })).toBeVisible();
    });
  });

  test.describe("as a mentor", () => {
    const reason = skipReason(mentor);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("mentor") });

    // Riley Mentor is Tech Explorers' group mentor, so they see its News too
    test("sees their group's post and posts for everyone", async ({ page }) => {
      await page.goto("/news");
      await expect(page.getByRole("heading", { name: "Bright Path Is Back on Thursday" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Tech Explorers: Bring Your Project Ideas" })).toBeVisible();
    });
  });
});

/**
 * Community: a student sees posts for everyone and for their own group,
 * the group filter works, parents read only, only adults can add photos (with a description
 * and photo permission), and automatic moderation stops a phone number before it's posted (blocked posts are never saved, so the demo feed doesn't change).
 * Uses the demo posts from supabase/add-community.sql.
 */
test.describe("Community", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const parent = ACCOUNTS.find((a) => a.role === "parent")!;
  const facilitator = ACCOUNTS.find((a) => a.role === "instructor")!;

  test.describe("as a student", () => {
    const reason = skipReason(student);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("student") });

    test("sees posts for everyone and for Tech Explorers (they're in Tech Explorers)", async ({ page }) => {
      await page.goto("/community");
      await expect(page.locator("article").filter({ hasText: /Welcome to Community!/ })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText(/Tech Explorers: this week we're sketching/)).toBeVisible();
      await expect(page.getByText(/You.re all caught up/)).toBeVisible(); // a curly apostrophe on the page
    });

    test("the Tech Explorers filter shows only Tech Explorers posts", async ({ page }) => {
      await page.goto("/community");
      await page.getByRole("navigation", { name: "Filter posts" }).getByRole("link", { name: "Tech Explorers" }).click();
      await expect(page.getByRole("link", { name: "Tech Explorers" })).toHaveAttribute("aria-current", "page");
      await expect(page.getByText(/Tech Explorers: this week we're sketching/)).toBeVisible();
      await expect(page.getByText(/Welcome to Community!/)).toHaveCount(0);
    });

    test("automatic moderation blocks a phone number, and their text stays", async ({ page }) => {
      await page.goto("/community");
      await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      await page.getByText("New post").click();
      const box = page.getByLabel("What would you like to share?");
      await box.fill("Text me at 555 555 0123");
      await page.getByRole("button", { name: "Post", exact: true }).click();
      // (not getByRole("alert") alone: Next.js has its own empty alert region on every page)
      await expect(page.locator("form").getByRole("alert")).toContainText("Phone numbers can't be shared here");
      await expect(box).toHaveValue("Text me at 555 555 0123");
      await expect(page.getByText("Posted!")).toHaveCount(0);
    });

    // Students' photos (Dec 9): only with photo permission. The test turns theirs off first and puts it
    // back after, so an admin can leave it on for demos
    test("without photo permission, they're told who to ask instead of a photo button", async ({ page }, testInfo) => {
      // It changes shared demo data (their photo permission), so it runs at computer size only: the
      // phone copy put the permission back while this one was still checking
      test.skip(testInfo.project.name === "phone", "Changes shared demo data: computer size only");
      const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: studentRow } = await db.from("profiles").select("id, photo_permission").ilike("email", student.email!).single();
      await db.from("profiles").update({ photo_permission: false }).eq("id", studentRow!.id);
      try {
        await page.goto("/community");
        await page.getByText("New post").click();
        await expect(page.getByLabel("What would you like to share?")).toBeVisible();
        await expect(page.locator('input[name="photo"]')).toHaveCount(0);
        await expect(page.getByText("Ask the Bright Path team about photo permission.")).toBeVisible();
      } finally {
        if (studentRow?.photo_permission) await db.from("profiles").update({ photo_permission: true }).eq("id", studentRow.id);
      }
    });
  });

  test.describe("as a facilitator", () => {
    const reason = skipReason(facilitator);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("instructor") });

    /** A made-up test picture (a plain teal square), never a photo of a person. */
    const testPicture = async () => ({
      name: "test-square.png",
      mimeType: "image/png",
      buffer: await sharp({ create: { width: 40, height: 40, channels: 3, background: "#00818a" } }).png().toBuffer(),
    });

    test("choosing a photo asks for a description and photo permission, and passes the axe scan", async ({ page }) => {
      await page.goto("/community");
      await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      await page.getByText("New post").click();
      await expect(page.getByLabel("Describe the photo")).toHaveCount(0);
      await page.locator('input[name="photo"]').setInputFiles(await testPicture());
      await expect(page.getByLabel("Describe the photo")).toBeVisible();
      await expect(page.getByRole("checkbox", { name: /photo permission/ })).toBeVisible();

      const results = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });

    // Refused by automatic moderation, so nothing is saved: no post and no photo
    test("a post with a photo is still blocked when its text has a phone number", async ({ page }) => {
      await page.goto("/community");
      await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      await page.getByText("New post").click();
      await page.getByLabel("What would you like to share?").fill("Call me at 555 555 0123");
      await page.locator('input[name="photo"]').setInputFiles(await testPicture());
      await page.getByLabel("Describe the photo").fill("A teal square");
      await page.getByRole("checkbox", { name: /photo permission/ }).check();
      await page.getByRole("button", { name: "Post", exact: true }).click();
      await expect(page.locator("form").getByRole("alert")).toContainText("Phone numbers can't be shared here");
      await expect(page.locator("form").getByRole("alert")).toContainText("choose the photo again");
      await expect(page.getByText("Posted!")).toHaveCount(0);
      // The photo was emptied, so the description and checkbox are hidden until it's chosen again
      // (otherwise the post could go out without its photo by mistake)
      await expect(page.getByLabel("Describe the photo")).toHaveCount(0);
      await expect(page.getByLabel("What would you like to share?")).toHaveValue("Call me at 555 555 0123");
    });

    test("says when the problem is in the photo description", async ({ page }) => {
      await page.goto("/community");
      await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      await page.getByText("New post").click();
      await page.getByLabel("What would you like to share?").fill("Our showcase flyer is here!");
      await page.locator('input[name="photo"]').setInputFiles(await testPicture());
      await page.getByLabel("Describe the photo").fill("Flyer. Questions? Call 555 555 0123");
      await page.getByRole("checkbox", { name: /photo permission/ }).check();
      await page.getByRole("button", { name: "Post", exact: true }).click();
      await expect(page.locator("form").getByRole("alert")).toContainText("Photo description: Phone numbers can't be shared here");
      await expect(page.getByText("Posted!")).toHaveCount(0);
    });

    test("a photo over 4 MB is refused as soon as it's chosen, and the text stays", async ({ page }) => {
      await page.goto("/community");
      await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      await page.getByText("New post").click();
      await page.getByLabel("What would you like to share?").fill("Big photo test");
      // Not a real picture: only its size matters here, and it never leaves the browser
      await page.locator('input[name="photo"]').setInputFiles({
        name: "too-big.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.alloc(4 * 1024 * 1024 + 1),
      });
      await expect(page.getByText(/That photo is too big/)).toBeVisible();
      await expect(page.getByLabel("Describe the photo")).toHaveCount(0);
      await expect(page.getByLabel("What would you like to share?")).toHaveValue("Big photo test");
    });
  });

  test.describe("as a parent", () => {
    const reason = skipReason(parent);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("parent") });

    test("reads posts but can't post", async ({ page }) => {
      await page.goto("/community");
      await expect(page.locator("article").filter({ hasText: /Welcome to Community!/ })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText("New post")).toHaveCount(0);
    });
  });
});

/**
 * Comments and reactions. Uses the demo posts, comment and reactions from
 * supabase/add-community.sql. Tests that add something take it away again, so the demo
 * data stays the same.
 */
test.describe("Community comments and reactions", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const parent = ACCOUNTS.find((a) => a.role === "parent")!;

  /** The demo post the student wrote ("Can't wait for Saturday!…") */
  const herPost = (page: Page) => page.locator("article").filter({ hasText: "Can't wait for Saturday!" });
  /** The facilitator's welcome post */
  const welcomePost = (page: Page) => page.locator("article").filter({ hasText: "Welcome to Community!" });

  async function openCommunity(page: Page) {
    await page.goto("/community");
    await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
  }

  test.describe("as a student", () => {
    const reason = skipReason(student);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("student") });

    test("sees comments with names and avatars", async ({ page }) => {
      await openCommunity(page);
      const comments = herPost(page).getByRole("group", { name: /comment/i });
      await expect(comments.getByText("Great idea! We can save 10 minutes")).toBeVisible();
      await expect(comments.getByText("· Facilitator")).toBeVisible();
    });

    test("only the poster sees how many reactions their post got", async ({ page }) => {
      await openCommunity(page);
      await expect(herPost(page).getByText(/Your post got 1 clap\. Only you can see this\./)).toBeVisible();
      // Someone else's post: their own reaction shows as pressed, but no count
      await expect(welcomePost(page).getByRole("button", { name: "Heart" })).toHaveAttribute("aria-pressed", "true");
      await expect(welcomePost(page).getByText(/Your post got|reactions yet/)).toHaveCount(0);
    });

    test("reacts and takes the reaction back", async ({ page }, testInfo) => {
      await openCommunity(page);
      // The computer and phone runs happen at the same time as the same student, so each uses its own reaction
      const name = testInfo.project.name === "phone" ? "Clap" : "Star";
      const button = welcomePost(page).getByRole("button", { name });
      await expect(button).toHaveAttribute("aria-pressed", "false");
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "false");
    });

    test("adds, edits and deletes their own comment", async ({ page }, testInfo) => {
      // Letters only: a long number would be blocked as a possible phone number
      const text = `Test comment ${testInfo.project.name} ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
      await openCommunity(page);
      const post = welcomePost(page);
      await post.getByLabel("Write a comment").fill(text);
      await post.getByRole("button", { name: "Comment", exact: true }).click();
      const item = post.getByRole("listitem").filter({ hasText: text });
      await expect(item).toBeVisible();

      await item.getByRole("button", { name: "Edit your comment" }).click();
      await item.getByLabel("Edit your comment").fill(`${text} (changed)`);
      await item.getByRole("button", { name: "Save" }).click();
      const changed = post.getByRole("listitem").filter({ hasText: `${text} (changed)` });
      await expect(changed).toContainText("(edited)");

      await changed.getByRole("button", { name: "Delete your comment" }).click();
      await expect(changed.getByText("Delete this comment?")).toBeVisible();
      await changed.getByRole("button", { name: "Yes, delete" }).click();
      await expect(post.getByText(text)).toHaveCount(0);
    });

    test("automatic moderation blocks a phone number in a comment, and the text stays", async ({ page }) => {
      await openCommunity(page);
      const post = welcomePost(page);
      await post.getByLabel("Write a comment").fill("Text me at 555 555 0123");
      await post.getByRole("button", { name: "Comment", exact: true }).click();
      await expect(post.getByRole("alert")).toContainText("Phone numbers can't be shared here");
      await expect(post.getByLabel("Write a comment")).toHaveValue("Text me at 555 555 0123");
    });

    test("turns comments off on their own post, and back on", async ({ page }, testInfo) => {
      // Only at computer size: the phone run would switch the same post at the same time
      test.skip(testInfo.project.name === "phone", "Runs at computer size only");
      await openCommunity(page);
      // If an earlier run stopped halfway, switch comments back on first
      const backOn = herPost(page).getByRole("button", { name: "Turn comments back on" });
      if (await backOn.isVisible()) {
        await backOn.click();
        await expect(herPost(page).getByRole("button", { name: "Turn off comments" })).toBeVisible();
      }
      await herPost(page).getByRole("button", { name: "Turn off comments" }).click();
      await expect(herPost(page).getByText("Comments are turned off for this post.")).toBeVisible();
      await expect(herPost(page).getByLabel("Write a comment")).toHaveCount(0);
      await herPost(page).getByRole("button", { name: "Turn comments back on" }).click();
      await expect(herPost(page).getByLabel("Write a comment")).toBeVisible();
    });
    // From code review: editing follows the same rules as adding a comment
    test("can't edit their comment after comments are turned off", async ({ page }, testInfo) => {
      test.skip(testInfo.project.name === "phone", "Runs at computer size only (it switches their post)");
      const text = `Edit test ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
      await openCommunity(page);
      const post = herPost(page);
      await post.getByLabel("Write a comment").fill(text);
      await post.getByRole("button", { name: "Comment", exact: true }).click();
      const item = post.getByRole("listitem").filter({ hasText: text });
      await expect(item).toBeVisible();
      try {
        await item.getByRole("button", { name: "Edit your comment" }).click();
        await post.getByRole("button", { name: "Turn off comments" }).click();
        await expect(post.getByText("Comments are turned off for this post.")).toBeVisible();
        await item.getByLabel("Edit your comment").fill(`${text} changed`);
        await item.getByRole("button", { name: "Save" }).click();
        await expect(item.getByRole("alert")).toContainText("Comments are turned off for this post.");
      } finally {
        // Put things back: comments on, test comment deleted
        await openCommunity(page);
        const backOn = herPost(page).getByRole("button", { name: "Turn comments back on" });
        if (await backOn.isVisible()) await backOn.click();
        const left = herPost(page).getByRole("listitem").filter({ hasText: text });
        await left.getByRole("button", { name: "Delete your comment" }).click();
        await left.getByRole("button", { name: "Yes, delete" }).click();
        await expect(herPost(page).getByText(text)).toHaveCount(0);
      }
    });

    // From code review: a comment that's being checked can be deleted, but not edited
    test("a comment being checked shows only Delete", async ({ page }, testInfo) => {
      await openCommunity(page);
      const post = welcomePost(page);
      // Unkind words are held for a staff member (tests/moderation.unit.spec.ts)
      // A unique ending (letters only) so a comment left by an earlier, interrupted run can't get in the way
      const unique = Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 6);
      const text = `${testInfo.project.name === "phone" ? "nobody likes you" : "you're so stupid"} ${unique}`;
      await post.getByLabel("Write a comment").fill(text);
      await post.getByRole("button", { name: "Comment", exact: true }).click();
      await expect(post.getByText("This is being checked by a staff member")).toBeVisible();
      const item = post.getByRole("listitem").filter({ hasText: text });
      await expect(item.getByText("Being checked. Only you can see this for now.")).toBeVisible();
      await expect(item.getByRole("button", { name: "Edit your comment" })).toHaveCount(0);
      await item.getByRole("button", { name: "Delete your comment" }).click();
      await item.getByRole("button", { name: "Yes, delete" }).click();
      await expect(post.getByRole("listitem").filter({ hasText: text })).toHaveCount(0);
    });
  });

  test.describe("as a parent", () => {
    const reason = skipReason(parent);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("parent") });

    // Parents never comment. Reactions follow PARENT_REACTIONS (Dec 11: every post): Alex Parent can
    // react to their child Test Student A's post, a facilitator's post and a mentor's post.
    // Nothing is clicked, so the shared demo data isn't changed.
    test("reads comments, can't comment, and reacts to every post", async ({ page }) => {
      test.skip(PARENT_REACTIONS !== "all", "Checks the every-post setting");
      await openCommunity(page);
      await expect(page.getByText(parentCommunityNote())).toBeVisible();
      await expect(page.getByText("Great idea! We can save 10 minutes")).toBeVisible();
      await expect(page.getByLabel("Write a comment")).toHaveCount(0);
      const post = (text: string) => page.locator("article").filter({ hasText: text }).first();
      await expect(post("wait for Saturday! Does anyone else").getByRole("button", { name: "Heart" })).toBeVisible();
      await expect(post("Welcome to Community!").getByRole("button", { name: "Heart" })).toBeVisible();
      await expect(post("So proud of everyone").getByRole("button", { name: "Heart" })).toBeVisible();
    });
  });
});

/**
 * Reports and admin moderation. Each test cleans up after itself: test reports are
 * removed from the database at the end (with the secret key, like tests/auth.setup.ts), and
 * test posts are removed through the app. These run at computer size only, because the phone
 * run would report and remove the same things at the same time.
 */
test.describe("Reports and admin moderation", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;
  const parent = ACCOUNTS.find((a) => a.role === "parent")!;

  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("a student reports a comment; an admin sees it on Review and marks it no action needed", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    for (const a of [student, admin]) {
      const reason = skipReason(a);
      test.skip(reason !== null, reason ?? "");
    }
    const note = `Report test ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
    // In case an earlier run stopped halfway: one report per person per item
    await db().from("reports").delete().like("note", "Report test %");

    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    const adminPage = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    try {
      // The student reports the facilitator's comment on their post
      await studentPage.goto("/community");
      await expect(studentPage.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      const comment = studentPage.getByRole("listitem").filter({ hasText: "Great idea! We can save 10 minutes" });
      await comment.getByRole("button", { name: "Report this comment" }).click();
      await comment.getByRole("radio", { name: "Something else" }).check();
      await comment.getByLabel(/Anything else staff should know/).fill(note);
      await comment.getByRole("button", { name: "Send report" }).click();
      await expect(comment.getByText("Thank you. A staff member will look at this.")).toBeVisible();

      // The admin's home page lists it under "Your Next Steps", and Review shows a count badge
      // (decided Nov 18); the page passes the axe scan with both showing
      await adminPage.goto("/admin");
      const steps = adminPage.getByRole("region", { name: "Your Next Steps" });
      await expect(steps.getByRole("link", { name: /report(s)? to review/ })).toBeVisible({ timeout: 30_000 });
      await expect(adminPage.getByRole("link", { name: /^Review \(\d+ to review(, \d+ about safety)?\)$/ }).first()).toBeVisible();
      const home = await new AxeBuilder({ page: adminPage }).exclude("nextjs-portal").analyze();
      expect(home.violations.map((v) => v.id)).toEqual([]);

      // The admin sees it on Review, with the reporter's note, and the page passes the axe scan
      await adminPage.goto("/admin/review");
      const card = adminPage.getByRole("article").filter({ hasText: note });
      await expect(card).toBeVisible({ timeout: 30_000 });
      await expect(card).toContainText("Great idea! We can save 10 minutes");
      const results = await new AxeBuilder({ page: adminPage }).exclude("nextjs-portal").analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);

      await card.getByRole("button", { name: "No action needed for this report" }).click();
      await expect(adminPage.getByRole("article").filter({ hasText: note })).toHaveCount(0);
      // Recorded in the audit log (its own page since Nov 28, linked from Review)
      await adminPage.getByRole("link", { name: "See every admin action in the audit log" }).click();
      await expect(adminPage.getByText(/marked no action needed on a report about a comment/).first()).toBeVisible({ timeout: 30_000 });

      // After it: the home page and the badge match what's still open (other reports may be
      // waiting, for example from someone testing by hand)
      // (held posts and comments count too, and group plan alerts).
      // The group plan alert test runs at the same time and adds an alert for a few seconds,
      // so count before and after the page loads and accept either number.
      const waiting = async () => {
        const counted = await Promise.all([
          db().from("reports").select("id", { count: "exact", head: true }).eq("status", "open"),
          db().from("posts").select("id", { count: "exact", head: true }).eq("status", "held"),
          db().from("comments").select("id", { count: "exact", head: true }).eq("status", "held"),
          db().from("moderation_checks").select("id", { count: "exact", head: true })
            .in("kind", ["group", "private"]).eq("outcome", "held").is("reviewed_at", null),
        ]);
        return counted.reduce((n, r) => n + (r.count ?? 0), 0);
      };
      const before = await waiting();
      await adminPage.goto("/admin");
      await expect(adminPage.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 30_000 });
      const after = await waiting();
      if (!before && !after) {
        await expect(adminPage.getByText(/You.re all caught up\. Nothing is waiting on Review\./)).toBeVisible({ timeout: 30_000 });
        await expect(adminPage.getByRole("link", { name: /to review(, \d+ about safety)?\)$/ })).toHaveCount(0);
      } else {
        const counts = [...new Set([before, after].filter(Boolean))].join("|");
        await expect(
          adminPage.getByRole("link", { name: new RegExp(`^Review \\((${counts}) to review(, \\d+ about safety)?\\)$`) }).first(),
        ).toBeVisible({ timeout: 30_000 });
      }
    } finally {
      await db().from("reports").delete().eq("note", note);
      await studentPage.context().close();
      await adminPage.context().close();
    }
  });

  test("an admin hides a post (its writer sees Hidden by staff, students don't see it), then removes it", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    for (const a of [student, admin]) {
      const reason = skipReason(a);
      test.skip(reason !== null, reason ?? "");
    }
    const text = `Hide test ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
    const adminPage = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    try {
      // The admin posts something for everyone, then hides it
      await adminPage.goto("/community");
      await expect(adminPage.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      await adminPage.getByText("New post").click();
      await adminPage.getByLabel("What would you like to share?").fill(text);
      await adminPage.getByRole("button", { name: "Post", exact: true }).click();
      const post = adminPage.locator("article").filter({ hasText: text });
      await expect(post).toBeVisible();
      await post.getByRole("button", { name: "Hide this post" }).click();
      // It's the admin's own post, so they still see it, marked for their only
      await expect(post.getByText("Hidden by staff. Only you can see this.")).toBeVisible();

      // A student doesn't see it
      await studentPage.goto("/community");
      await expect(studentPage.locator("article").filter({ hasText: /Welcome to Community!/ })).toBeVisible({ timeout: 30_000 });
      await expect(studentPage.getByText(text)).toHaveCount(0);

      // On Review it's under "Hidden by Staff"; remove it for good
      await adminPage.goto("/admin/review");
      const hiddenSection = adminPage.getByRole("region", { name: /Hidden by Staff/ });
      const hidden = hiddenSection.getByRole("listitem").filter({ hasText: text });
      await expect(hidden).toBeVisible({ timeout: 30_000 });
      await hidden.getByRole("button", { name: "Remove this post" }).click();
      await hidden.getByRole("button", { name: "Yes, remove" }).click();
      await expect(hiddenSection.getByRole("listitem").filter({ hasText: text })).toHaveCount(0);
      // Recorded in the audit log (its own page since Nov 28, linked from Review)
      await adminPage.getByRole("link", { name: "See every admin action in the audit log" }).click();
      await expect(adminPage.getByText(new RegExp(`removed a post .*${text}`))).toBeVisible({ timeout: 30_000 });
    } finally {
      // If it stopped halfway, remove the test post
      await db().from("posts").delete().eq("body", text);
      await adminPage.context().close();
      await studentPage.context().close();
    }
  });

  test.describe("as a parent", () => {
    const reason = skipReason(parent);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("parent") });

    // Reporting is about safety, so parents can report even though they read only
    test("can report posts and comments", async ({ page }) => {
      await page.goto("/community");
      await expect(page.locator("article").filter({ hasText: /Welcome to Community!/ })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("button", { name: "Report this post" }).first()).toBeVisible();
      await expect(page.getByRole("button", { name: "Report this comment" }).first()).toBeVisible();
    });
  });
});

/**
 * The review queue and audit log: a student's unkind comment is held by automatic
 * moderation; the admin sees it under "Being Checked" on Review (with why, how long it has
 * waited and the post it's on), and allows it. It's published for the student, and the
 * action is in the audit log, which can be filtered. Both pages pass the axe scan.
 */
test.describe("Review queue and audit log", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;

  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("a held comment waits on Review, and an admin allows it", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    for (const a of [student, admin]) {
      const reason = skipReason(a);
      test.skip(reason !== null, reason ?? "");
    }
    // Unkind words are held for a staff member (tests/moderation.unit.spec.ts); a unique ending
    const text = `nobody likes you ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    const adminPage = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    try {
      // The student comments on the Welcome post; it's held ("being checked")
      await studentPage.goto("/community");
      await expect(studentPage.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      const post = studentPage.locator("article").filter({ hasText: "Welcome to Community!" });
      await post.getByLabel("Write a comment").fill(text);
      await post.getByRole("button", { name: "Comment", exact: true }).click();
      await expect(post.getByText("This is being checked by a staff member")).toBeVisible();
      // ...with the community rules reminder, automatically (decided Nov 19)
      await expect(post.getByText(/A reminder of our community rules: be kind/)).toBeVisible();

      // The admin sees it under "Being Checked", with why, how long, and the post it's on
      await adminPage.goto("/admin/review");
      const queue = adminPage.getByRole("region", { name: /Being Checked/ });
      const card = queue.getByRole("article").filter({ hasText: text });
      await expect(card).toBeVisible({ timeout: 30_000 });
      await expect(card).toContainText("Might Be Unkind");
      await expect(card).toContainText(/Waiting (less than a minute|\d+ minutes?)/);
      await expect(card).toContainText("On a post by");
      const results = await new AxeBuilder({ page: adminPage }).exclude("nextjs-portal").analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);

      // Allow: it leaves the queue and is recorded
      await card.getByRole("button", { name: "Allow this comment" }).click();
      await expect(queue.getByRole("article").filter({ hasText: text })).toHaveCount(0);
      // (Recorded in the audit log, checked below: Review links to it instead of listing actions, Nov 28)

      // The student now sees it published
      await studentPage.reload();
      const welcome = studentPage.locator("article").filter({ hasText: "Welcome to Community!" });
      const item = welcome.getByRole("listitem").filter({ hasText: text });
      await expect(item).toBeVisible({ timeout: 30_000 });
      await expect(item.getByText("Being checked. Only you can see this for now.")).toHaveCount(0);

      // In the audit log, filtered to "Allowed"
      await scan(adminPage, "/admin/audit-log");
      await adminPage.getByLabel("Action").selectOption("allow");
      await adminPage.getByRole("button", { name: "Show" }).click();
      await expect(adminPage).toHaveURL(/action=allow/);
      await expect(adminPage.getByText(new RegExp(`allowed a comment .*${text}`))).toBeVisible({ timeout: 30_000 });
      await expect(adminPage.getByText(/ hid a /)).toHaveCount(0);
    } finally {
      await db().from("comments").delete().eq("body", text);
      await studentPage.context().close();
      await adminPage.context().close();
    }
  });
});

/**
 * Bright Path groups: the facilitator opens Tech Explorers from My Groups and edits its
 * plan: one with an email address is refused by the automatic check, a good one is saved and
 * shown with "Last updated by". (The original plan is put back afterwards.) Test Student A sees
 * their group with its mentor and their classmates by full name (Dec 11), and no Edit
 * link. The group mentor (Riley) can edit. Each page passes the axe scan.
 */
test.describe("Bright Path groups", () => {
  const facilitator = ACCOUNTS.find((a) => a.role === "instructor")!;
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const mentor = ACCOUNTS.find((a) => a.role === "mentor")!;

  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("the facilitator edits the plan; the automatic check refuses an email address", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    const reason = skipReason(facilitator);
    test.skip(reason !== null, reason ?? "");

    const { data: before } = await db()
      .from("classes")
      .select("id, curriculum, plan_updated_at, plan_updated_by")
      .eq("name", "Tech Explorers")
      .single();
    const marker = `Plan test ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
    const page = await (await browser.newContext({ storageState: authFile("instructor") })).newPage();
    try {
      await page.goto("/my-programs");
      await page.getByRole("link", { name: "Tech Explorers" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Tech Explorers" })).toBeVisible({ timeout: 30_000 });
      await page.getByRole("link", { name: "Edit the summary, plan and Saturdays" }).click();
      await expect(page.getByRole("heading", { name: "Summary and Plan" })).toBeVisible({ timeout: 30_000 });
      await scan(page, `/my-programs/${before!.id}/edit`);

      // An email address in the plan: refused, with the reason, and nothing saved
      const plan = page.getByLabel(/The plan/);
      await plan.fill(`# ${marker}
Email me at maya@example.org`);
      await page.getByRole("button", { name: "Save the Summary and Plan" }).click();
      await expect(page.getByText("Email addresses can't be shared here")).toBeVisible();
      // What was typed stays in the box (from code review), so nothing is lost
      await expect(plan).toHaveValue(new RegExp(marker + "[\\s\\S]*maya@example\\.com"));

      // A good plan, with a heading, a bullet and an ordinary link: saved
      await plan.fill(`# ${marker}
- Build the first page together
Helpful link: https://developer.mozilla.org`);
      await page.getByRole("button", { name: "Save the Summary and Plan" }).click();
      await expect(page.getByText("Saved. Everyone in the group can see it now.")).toBeVisible();

      await page.getByRole("link", { name: /Back to the group.s page/ }).click();
      await expect(page.getByRole("heading", { level: 3, name: marker })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("link", { name: /developer\.mozilla\.org/ })).toBeVisible();
      // The group page's other tabs (Dec 10, 3D) pass the axe scan too
      await scan(page, `${new URL(page.url()).pathname}?tab=plan`);
      await expect(page.getByText(/Last updated by Maya Facilitator/)).toBeVisible();
      await scan(page, `${new URL(page.url()).pathname}?tab=people`);
    } finally {
      await db()
        .from("classes")
        .update({ curriculum: before!.curriculum, plan_updated_at: before!.plan_updated_at, plan_updated_by: before!.plan_updated_by })
        .eq("id", before!.id);
      await page.context().close();
    }
  });

  // From code review: a held group edit isn't saved, and the admins see it on Review
  test("a held plan edit shows on Review as a group plan alert, and the admin marks it reviewed", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    const admin = ACCOUNTS.find((a) => a.role === "admin")!;
    for (const a of [facilitator, admin]) {
      const reason = skipReason(a);
      test.skip(reason !== null, reason ?? "");
    }
    const { data: group } = await db().from("classes").select("id").eq("name", "Tech Explorers").single();
    const text = `Alert test ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)} you're so stupid`;
    const page = await (await browser.newContext({ storageState: authFile("instructor") })).newPage();
    const adminPage = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    try {
      await page.goto(`/my-programs/${group!.id}/edit`);
      // Wait until the page is ready (its scripts loaded), so the typing replaces the plan
      await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      await page.getByLabel(/The plan/).fill(text);
      await page.getByRole("button", { name: "Save the Summary and Plan" }).click();
      await expect(page.getByText(/wasn.t saved because part of it may be unkind/)).toBeVisible({ timeout: 30_000 });

      await adminPage.goto("/admin/review");
      const alerts = adminPage.getByRole("region", { name: /Plan, Private Text and Chat Alerts/ });
      const card = alerts.getByRole("article").filter({ hasText: text });
      await expect(card).toBeVisible({ timeout: 30_000 });
      await expect(card).toContainText("Maya Facilitator");
      await expect(card).toContainText("Tech Explorers");
      const results = await new AxeBuilder({ page: adminPage }).exclude("nextjs-portal").analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
      await card.getByRole("button", { name: /Mark as reviewed/ }).click();
      await expect(alerts.getByRole("article").filter({ hasText: text })).toHaveCount(0);
    } finally {
      // (Moderation records can't be deleted, on purpose; this one is marked reviewed)
      await page.context().close();
      await adminPage.context().close();
    }
  });

  test.describe("as a student", () => {
    const reason = skipReason(student);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("student") });

    test("sees their group, its mentor and classmates, and can't edit", async ({ page }) => {
      await page.goto("/my-programs");
      await page.getByRole("link", { name: "Tech Explorers" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Tech Explorers" })).toBeVisible({ timeout: 30_000 });
      // Dec 10 (3D): the people are on the People tab
      await page.getByRole("navigation", { name: "Group page sections" }).getByRole("link", { name: "People" }).click();
      const people = page.getByRole("region", { name: "Who’s in the Group" });
      await expect(people.getByText("Riley Mentor")).toBeVisible({ timeout: 30_000 });
      // Classmates show by full name (Dec 11), not "Jada D."
      await expect(people.getByText(/Jada D\w+/)).toBeVisible();
      await expect(people.getByText(/Jada D\./)).toHaveCount(0);
      await expect(page.getByRole("link", { name: /^Edit/ })).toHaveCount(0);
      const results = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });
  });

  test.describe("as the group's mentor", () => {
    const reason = skipReason(mentor);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("mentor") });

    test("can open and edit their group", async ({ page }) => {
      await page.goto("/my-programs");
      await page.getByRole("link", { name: "Tech Explorers" }).click();
      await expect(page.getByRole("link", { name: "Edit the summary, plan and Saturdays" })).toBeVisible({ timeout: 30_000 });
    });
  });
});

/**
 * Projects: each group has its project, with steps and feedback.
 * Uses the demo projects from supabase/add-projects.sql: Homework Helper App (Tech Explorers, Tech
 * & Innovation) and Community Voices Day (Leadership Circle, Creative & Social Impact).
 */
test.describe("Projects", () => {
  const facilitator = ACCOUNTS.find((a) => a.role === "instructor")!;
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const mentor = ACCOUNTS.find((a) => a.role === "mentor")!;
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;

  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("the facilitator edits the project, ticks a step and adds feedback", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const reason = skipReason(facilitator);
    test.skip(reason !== null, reason ?? "");

    const { data: project } = await db()
      .from("projects")
      .select("id, class_id, title, field, description, client, deliverable, updated_at, updated_by")
      .eq("title", "Homework Helper App")
      .single();
    const { data: steps } = await db()
      .from("project_steps")
      .select("id, project_id, title, position, done_at, done_by, created_at, role")
      .eq("project_id", project!.id);
    // Worked out from the database, so a step someone ticked by hand doesn't break the test
    const done = steps!.filter((st) => st.done_at).length;
    const total = steps!.length + 1;
    const marker = `Step test ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
    const page = await (await browser.newContext({ storageState: authFile("instructor") })).newPage();
    try {
      // The project is Team Lantern's brief (project teams, Dec 17)
      await page.goto(`/my-programs/${project!.class_id}`);
      const ours = page.getByRole("region", { name: "The Brief" });
      await expect(ours.getByText("Homework Helper App")).toBeVisible({ timeout: 30_000 });
      await ours.getByRole("link", { name: "Edit the brief and steps" }).click();
      await expect(page.getByLabel("Project name")).toHaveValue("Homework Helper App", { timeout: 30_000 });
      await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      await scan(page, `/my-programs/${project!.class_id}/project`);

      // A new step with an email address: refused, with the reason, and what was typed stays
      const stepsBox = page.getByLabel(/^Steps/);
      const existing = await stepsBox.inputValue();
      await stepsBox.fill(`${existing}\n${marker} email maya@example.org`);
      await page.getByRole("button", { name: "Save the Project" }).click();
      await expect(page.getByText("Email addresses can't be shared here")).toBeVisible();
      await expect(stepsBox).toHaveValue(new RegExp(marker));

      // A good new step: the live preview shows it as it's typed (Dec 10), then it's saved and the earlier ticks stay
      await stepsBox.fill(`${existing}\n${marker}`);
      await expect(page.locator("details").filter({ hasText: "Preview: What the Students See" }).getByText(marker, { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Save the Project" }).click();
      await expect(page.getByText("Saved. Everyone in the group can see it now.")).toBeVisible();

      await page.getByRole("link", { name: "Back to the project" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Homework Helper App" })).toBeVisible({ timeout: 30_000 });
      const stepsRegion = page.getByRole("region", { name: "Steps" });
      await expect(stepsRegion.getByText(`${done} of ${total} steps done. Keep going!`)).toBeVisible();
      await scan(page, `/projects/${project!.id}`);

      // Dec 12: staff see who's still working on a step, and can mark it completed for the whole group
      const newStep = stepsRegion.getByRole("listitem").filter({ hasText: marker });
      await expect(newStep.getByText(/^0 of \d+ done · Still working on it: /)).toBeVisible();
      await stepsRegion.getByRole("button", { name: `Mark completed for the whole group: ${marker}` }).click();
      await expect(stepsRegion.getByText(`${done + 1} of ${total} steps done`)).toBeVisible({ timeout: 30_000 });
      await expect(newStep.getByText("Completed", { exact: true })).toBeVisible();
      await expect(stepsRegion.getByRole("button", { name: `Undo completed for the whole group: ${marker}` })).toBeVisible();

      // Feedback (its own tab, Dec 10): an unkind one is refused; a kind one is added
      await page.getByRole("navigation", { name: "Project sections" }).getByRole("link", { name: "Feedback" }).click();
      const feedback = page.getByLabel(/Your feedback/);
      await feedback.fill(`${marker} you're so stupid`);
      await page.getByRole("button", { name: "Add Feedback" }).click();
      await expect(page.getByText(/wasn.t saved because part of it may be unkind/)).toBeVisible({ timeout: 30_000 });
      await feedback.fill(`${marker}: great progress this week!`);
      await page.getByRole("button", { name: "Add Feedback" }).click();
      await expect(page.getByText("Feedback added. Everyone in the group can see it now.")).toBeVisible();
      // The Feedback tab, with the new feedback and the form, passes the axe scan (Dec 10)
      await scan(page, `/projects/${project!.id}?tab=feedback`);
      await expect(page.getByRole("article", { name: "Feedback from Maya Facilitator" }).first()).toContainText(marker);
    } finally {
      await db().from("project_feedback").delete().eq("project_id", project!.id).like("body", `${marker}%`);
      await db().from("project_steps").delete().eq("project_id", project!.id);
      await db().from("project_steps").insert(steps!);
      await db()
        .from("projects")
        .update({
          title: project!.title,
          field: project!.field,
          description: project!.description,
          client: project!.client,
          deliverable: project!.deliverable,
          updated_at: project!.updated_at,
          updated_by: project!.updated_by,
        })
        .eq("id", project!.id);
      // The refused feedback is a held moderation record: mark it reviewed so Review stays clear
      await db()
        .from("moderation_checks")
        .update({ reviewed_at: new Date().toISOString() })
        .eq("kind", "group")
        .like("location", `group ${project!.class_id} project%`)
        .is("reviewed_at", null);
      await page.context().close();
    }
  });

  /**
   * Plan and Steps tracking (Dec 12): Test Student A ticks their own project step and plan
   * item (their ticks only, "Nice work!"), and never sees counts or names; the facilitator sees who's
   * still working on it, and adds a whole-group event to the checklist on the edit page. Their ticks
   * and the test item are removed at the end. Computer size only (it changes shared demo data).
   */
  test("a student ticks their own step and plan item; the facilitator sees progress and edits the checklist", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(150_000);
    const reason = skipReason(student) ?? skipReason(facilitator);
    test.skip(reason !== null, reason ?? "");
    const { data: studentRow } = await db().from("profiles").select("id").ilike("email", student.email!).single();
    const { data: project } = await db().from("projects").select("id, class_id").eq("title", "Homework Helper App").single();
    // The plan checklist is the career group's (the project is Team Lantern's, Dec 17)
    const { data: career } = await db().from("classes").select("id").eq("name", "Tech Explorers").single();
    const marker = `Checklist test ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    const staffPage = await (await browser.newContext({ storageState: authFile("instructor") })).newPage();
    try {
      await db().from("project_step_ticks").delete().eq("student_id", studentRow!.id);
      await db().from("plan_item_ticks").delete().eq("student_id", studentRow!.id);

      // Their home page shows their next plan item
      await studentPage.goto("/student");
      await expect(studentPage.getByText(/Up next for you/)).toBeVisible({ timeout: 30_000 });
      await expect(studentPage.getByText("Meet the group and choose a problem to solve")).toBeVisible();

      // Their own step tick
      await studentPage.goto(`/projects/${project!.id}`);
      const steps = studentPage.getByRole("region", { name: "Steps" });
      const step = steps.getByRole("checkbox", { name: /Choose the problem to solve/ });
      await expect(step).not.toBeChecked({ timeout: 30_000 });
      await step.check();
      await expect(steps.getByRole("status")).toHaveText(/Nice work!/, { timeout: 30_000 });
      await expect(studentPage.getByText(/ of \d+ done/)).toHaveCount(0);

      // Their own plan item tick, on the group's Plan tab
      await studentPage.goto(`/my-programs/${career!.id}?tab=plan`);
      const item = studentPage.getByRole("checkbox", { name: /Learn the basics of HTML and CSS/ });
      await expect(item).toBeVisible({ timeout: 30_000 });
      await item.check();
      await expect(studentPage.getByRole("status").filter({ hasText: "Nice work!" })).toBeVisible({ timeout: 30_000 });
      await expect(studentPage.getByText(/Still working on it/)).toHaveCount(0);
      // A past whole-group event is completed for everyone, with no checkbox
      await expect(studentPage.getByText(/Completed Nov 21/)).toBeVisible();
      await expect(studentPage.getByRole("checkbox", { name: /Workshop/ })).toHaveCount(0);
      await scan(studentPage, `/my-programs/${career!.id}?tab=plan`);

      // The facilitator sees who's still working on it, and edits the checklist
      await staffPage.goto(`/my-programs/${career!.id}?tab=plan`);
      await expect(staffPage.getByText(/Still working on it/).first()).toBeVisible({ timeout: 30_000 });
      await staffPage.goto(`/my-programs/${career!.id}/edit`);
      const checklist = staffPage.getByRole("region", { name: "Plan Checklist" });
      await expect(checklist.getByRole("group", { name: "Finishing Strong" })).toBeVisible({ timeout: 30_000 });
      await expect(staffPage.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      const phase = checklist.getByRole("group", { name: "Finishing Strong" });
      await phase.getByRole("button", { name: "Add an item to Finishing Strong" }).click();
      const newRow = phase.getByRole("listitem").last();
      await newRow.getByLabel(/^Item/).fill(marker);
      await newRow.getByLabel("Kind").selectOption("event");
      await newRow.getByLabel("By").selectOption("2027-03-13");
      await checklist.getByRole("button", { name: "Save the Checklist" }).click();
      await expect(checklist.getByText("Saved. Everyone in the group can see the checklist now.")).toBeVisible({ timeout: 30_000 });
      await scan(staffPage, `/my-programs/${career!.id}/edit`);
      await staffPage.goto(`/my-programs/${career!.id}?tab=plan`);
      const added = staffPage.getByRole("listitem").filter({ hasText: marker });
      await expect(added.getByText(/Happens Mar 13/)).toBeVisible({ timeout: 30_000 });
      await expect(staffPage.getByRole("button", { name: `Mark completed for the whole group: ${marker}` })).toBeVisible();
    } finally {
      await db().from("project_step_ticks").delete().eq("student_id", studentRow!.id);
      await db().from("plan_item_ticks").delete().eq("student_id", studentRow!.id);
      await db().from("plan_items").delete().like("title", "Checklist test %");
      await studentPage.context().close();
      await staffPage.context().close();
    }
  });

  test.describe("as a student", () => {
    const reason = skipReason(student);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("student") });

    test("sees their group's project, its steps and feedback, and can't edit", async ({ page }) => {
      await page.goto("/projects");
      await page.getByRole("link", { name: "Homework Helper App" }).click();
      await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/, { timeout: 30_000 });
      await expect(page.getByRole("heading", { level: 2, name: "About the Project" })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("main").getByText("Technology & Innovation")).toBeVisible();
      await expect(page.getByRole("region", { name: "Steps" }).getByText("Choose the problem to solve")).toBeVisible();
      await page.getByRole("navigation", { name: "Project sections" }).getByRole("link", { name: "Feedback" }).click();
      await expect(page.getByRole("region", { name: "Feedback" }).getByText("Riley Mentor").first()).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("button", { name: /^Mark completed/ })).toHaveCount(0);
      await expect(page.getByText(/ of \d+ done/)).toHaveCount(0); // never a count, so nobody feels singled out
      await expect(page.getByLabel(/Your feedback/)).toHaveCount(0);
      await expect(page.getByRole("link", { name: /^Edit/ })).toHaveCount(0);
      const results = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });
  });

  test.describe("as the group's mentor", () => {
    const reason = skipReason(mentor);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("mentor") });

    test("sees only their group's project, who's still working on each step, and gives feedback", async ({ page }) => {
      await page.goto("/projects");
      await expect(page.getByRole("link", { name: "Homework Helper App" })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("link", { name: "Community Voices Day" })).toHaveCount(0);
      await page.getByRole("link", { name: "Homework Helper App" }).click();
      // Dec 12: mentors see each step's progress, but only facilitators and admins mark it for the group
      const steps = page.getByRole("region", { name: "Steps" });
      await expect(steps.getByText(/^(\d+ of \d+ done|Completed)/).first()).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("button", { name: /^Mark completed for the whole group/ })).toHaveCount(0);
      await page.getByRole("navigation", { name: "Project sections" }).getByRole("link", { name: "Feedback" }).click();
      await expect(page.getByLabel(/Your feedback/)).toBeVisible({ timeout: 30_000 });
    });
  });

  test.describe("as admin", () => {
    const reason = skipReason(admin);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("admin") });

    test("filters the projects by career field", async ({ page }) => {
      await page.goto("/projects");
      const filter = page.getByRole("navigation", { name: "Filter by career field" });
      await filter.getByRole("link", { name: "Creative & Social Impact" }).click();
      await expect(page.getByRole("link", { name: "Community Voices Day" })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("link", { name: "Homework Helper App" })).toHaveCount(0);
      await expect(filter.getByRole("link", { name: "Creative & Social Impact" })).toHaveAttribute("aria-current", "page");
      const results = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });
  });
});

/**
 * Project Spaces: the project page is the group's space. Everyone in
 * the group edits the shared notes (with a draft kept in the browser), and the group's
 * discussion is its Community posts. Uses Homework Helper App (Tech Explorers).
 */
test.describe("Project Spaces", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;

  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test.describe("as a student", () => {
    const reason = skipReason(student);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("student") });

    test("edits the shared notes, gets their draft back, and sees the group's discussion", async ({ page }, testInfo) => {
      test.skip(testInfo.project.name === "phone", "Runs at computer size only");
      test.setTimeout(120_000);
      const { data: project } = await db()
        .from("projects")
        .select("id, class_id, notes, notes_updated_at, notes_updated_by")
        .eq("title", "Homework Helper App")
        .single();
      const marker = `Notes test ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
      // A link a mentor saved earlier: they can save the notes around it (from the review)
      const mentorLink = "Helpful link: https://developer.mozilla.org/en-US/docs/Learn";
      await db().from("projects").update({ notes: mentorLink }).eq("id", project!.id);
      try {
        await scan(page, `/projects/${project!.id}`);
        // Notes and the discussion are on their own tab (Dec 10); the scan above is the Steps tab
        await page.getByRole("navigation", { name: "Project sections" }).getByRole("link", { name: "Notes and Discussion" }).click();
        await expect(page).toHaveURL(/\?tab=notes$/, { timeout: 30_000 });
        await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });

        // A project team's project (Dec 17): its talk is in the team chat
        const discussion = page.getByRole("region", { name: "Team Chat" });
        await expect(discussion.getByRole("link", { name: "Open the team chat" })).toHaveAttribute("href", `/messages/group/${project!.class_id}`, {
          timeout: 30_000,
        });

        const notesRegion = page.getByRole("region", { name: "Our Notes" });
        await notesRegion.getByText("Edit the notes").click();
        const box = notesRegion.getByLabel(/Our notes/);
        await expect(box).toBeVisible();
        // Press Save and wait for the answer, so the next typing isn't replaced when the form
        // shows the result (React resets the form after each save)
        const saveNotes = () =>
          Promise.all([
            page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/projects/")),
            notesRegion.getByRole("button", { name: "Save the Notes" }).click(),
          ]);
        const open = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
        expect(open.violations.map((v) => v.id)).toEqual([]);

        // An unkind edit: refused, and what they typed stays
        await box.fill(`${marker} you're so stupid`);
        await saveNotes();
        await expect(notesRegion.getByText(/wasn.t saved because part of it may be unkind/)).toBeVisible({ timeout: 30_000 });
        await expect(box).toHaveValue(new RegExp(marker));

        // A draft: typed but not saved, then the page reloads: it comes back
        await box.fill(`${marker} draft idea`);
        await page.reload();
        await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
        await notesRegion.getByText("Edit the notes").click();
        await expect(notesRegion.getByText("Your unsaved changes were brought back.")).toBeVisible();
        await expect(box).toHaveValue(`${marker} draft idea`);

        // A new link of their own: refused (students can't add links)
        await box.fill(`${mentorLink}\n${marker} see https://example.com`);
        await saveNotes();
        await expect(notesRegion.getByText("Links can't be shared here.")).toBeVisible({ timeout: 30_000 });

        // Making the mentor's link longer is a new link too: refused (from the review)
        await box.fill(`${mentorLink}/more\n${marker}`);
        await saveNotes();
        await expect(notesRegion.getByText("Links can't be shared here.")).toBeVisible({ timeout: 30_000 });

        // Saved, keeping the mentor's link (with a period after it now, which is fine): everyone in
        // the group sees it, with their name
        await box.fill(`${mentorLink}.\n\n# ${marker}\n- Ask the librarian about quiet hours`);
        await saveNotes();
        await expect(notesRegion.getByText("Saved. Everyone in the group can see it now.")).toBeVisible({ timeout: 30_000 });
        await expect(notesRegion.getByRole("heading", { level: 3, name: marker })).toBeVisible({ timeout: 30_000 });
        await expect(notesRegion.getByText(/^Last updated by .+ on /)).toBeVisible();
        await expect(notesRegion.getByRole("link", { name: /developer\.mozilla\.org/ })).toBeVisible();
      } finally {
        await db()
          .from("projects")
          .update({ notes: project!.notes, notes_updated_at: project!.notes_updated_at, notes_updated_by: project!.notes_updated_by })
          .eq("id", project!.id);
        // The refused edit is a held moderation record: mark it reviewed so Review stays clear
        await db()
          .from("moderation_checks")
          .update({ reviewed_at: new Date().toISOString() })
          .eq("kind", "group")
          .like("location", `group ${project!.class_id} project notes%`)
          .is("reviewed_at", null);
      }
    });
  });

  // Send an Announcement (decided Nov 23): facilitators see names only, never the email address
  // or phone number a message went to (admins see those in the Message Log)
  test("the facilitator's message history has no email addresses or phone numbers", async ({ browser }) => {
    const facilitator = ACCOUNTS.find((a) => a.role === "instructor")!;
    const reason = skipReason(facilitator);
    test.skip(reason !== null, reason ?? "");
    const context = await browser.newContext({ storageState: authFile("instructor") });
    try {
      const res = await context.request.get("/api/messages");
      expect(res.ok()).toBe(true);
      const { messages } = (await res.json()) as { messages: Record<string, unknown>[] };
      for (const m of messages) expect(m).not.toHaveProperty("recipient");
      expect(JSON.stringify(messages)).not.toMatch(/@messagebird\.dev|\+1\d{10}/);
    } finally {
      await context.close();
    }
  });
});

/**
 * Group chats (part 1): a student sends a message in their group's chat, their
 * group's mentor sees it, a phone number is stopped, and parents have no group chats. Every
 * role sees "Contact the Program Office". They add an emoji with the Emojis
 * button, the mentor reacts with a heart and sees only their own reaction, with no count (Dec 12),
 * and the student, who wrote the message, sees the count and who reacted. Test messages (and their
 * reactions) are removed at the end.
 */
test.describe("Group chat", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const mentor = ACCOUNTS.find((a) => a.role === "mentor")!;
  const parent = ACCOUNTS.find((a) => a.role === "parent")!;
  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("a student sends a message; their group's mentor sees it; phone numbers are stopped", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const reason = skipReason(student) ?? skipReason(mentor);
    test.skip(reason !== null, reason ?? "");

    // Letters only: a long number would look like a phone number to the automatic check
    const text = `Group chat test ${Array.from({ length: 6 }, () => "abcdefghjkmnpqrstuvwxyz"[Math.floor(Math.random() * 23)]).join("")}`;
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    const mentorPage = await (await browser.newContext({ storageState: authFile("mentor") })).newPage();
    try {
      await scan(studentPage, "/messages");
      await expect(studentPage.getByRole("region", { name: "Contact the Program Office" })).toContainText("programs@example.org");
      await studentPage.getByRole("region", { name: "Group Chats" }).getByRole("link", { name: "Tech Explorers" }).click();
      await expect(studentPage).toHaveURL(/\/messages\/group\/[0-9a-f-]{36}$/, { timeout: 30_000 });
      const chatUrl = new URL(studentPage.url()).pathname;
      await scan(studentPage, chatUrl);

      const form = studentPage.getByRole("form", { name: "Send a message to Tech Explorers" });
      await form.getByLabel("Message").fill(text);
      // The Emojis button adds one where they're typing
      await form.getByRole("button", { name: "Emojis" }).click();
      await form.getByRole("button", { name: "Add Party popper" }).click();
      await expect(form.getByLabel("Message")).toHaveValue(`${text}🎉`);
      await form.getByRole("button", { name: "Send" }).click();
      await expect(studentPage.getByRole("listitem").filter({ hasText: `${text}🎉` })).toBeVisible({ timeout: 30_000 });

      // A phone number is stopped, and the text stays in the box
      await form.getByLabel("Message").fill("Text me at 555 555 0100");
      await form.getByRole("button", { name: "Send" }).click();
      await expect(form.getByRole("alert")).toContainText(/Phone numbers/, { timeout: 30_000 });
      await expect(form.getByLabel("Message")).toHaveValue("Text me at 555 555 0100");

      // The group's mentor sees the message, and can report it
      await mentorPage.goto(chatUrl);
      const message = mentorPage.getByRole("listitem").filter({ hasText: text });
      await expect(message).toBeVisible({ timeout: 30_000 });
      await expect(message.getByRole("button", { name: /Report/ })).toBeVisible();

      // The mentor reacts with a heart; the student sees it and who reacted
      await message.getByRole("button", { name: "React" }).click();
      await message.getByRole("group", { name: "Choose a reaction" }).getByRole("button", { name: "Heart" }).click();
      await expect(message.getByRole("button", { name: "Heart, you reacted" })).toBeVisible({ timeout: 30_000 });
      await expect(message.getByText("Who reacted")).toHaveCount(0); // only the writer sees who
      await studentPage.reload();
      const mine = studentPage.getByRole("listitem").filter({ hasText: text });
      await expect(mine.getByRole("button", { name: "Heart, 1" })).toBeVisible({ timeout: 30_000 });
      await mine.getByText("Who reacted").click();
      await expect(mine.getByText(/Riley Mentor/)).toBeVisible();
      await scan(studentPage, chatUrl);
    } finally {
      await db().from("chat_messages").delete().like("body", "Group chat test %");
      await studentPage.context().close();
      await mentorPage.context().close();
    }
  });

  test("live updates: a new message and a reaction appear without a refresh", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const reason = skipReason(student) ?? skipReason(mentor);
    test.skip(reason !== null, reason ?? "");

    const text = `Group chat test live ${Array.from({ length: 6 }, () => "abcdefghjkmnpqrstuvwxyz"[Math.floor(Math.random() * 23)]).join("")}`;
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    const mentorPage = await (await browser.newContext({ storageState: authFile("mentor") })).newPage();
    try {
      await studentPage.goto("/messages");
      await studentPage.getByRole("region", { name: "Group Chats" }).getByRole("link", { name: "Tech Explorers" }).click();
      await expect(studentPage).toHaveURL(/\/messages\/group\/[0-9a-f-]{36}$/, { timeout: 30_000 });
      const chatUrl = new URL(studentPage.url()).pathname;
      const groupId = chatUrl.split("/").pop()!;
      // The mentor already has the chat open, and doesn't reload it
      await mentorPage.goto(chatUrl);
      await expect(mentorPage.getByRole("heading", { name: "Tech Explorers", level: 1 })).toBeVisible({ timeout: 30_000 });
      // The page's coded channel name never shows the group's ID
      expect(await mentorPage.content()).not.toContain(`live-${groupId}`);
      await mentorPage.waitForTimeout(2_000); // the live connection opens

      // They send a message: it appears on the mentor's open page, and screen readers hear it
      const form = studentPage.getByRole("form", { name: "Send a message to Tech Explorers" });
      await form.getByLabel("Message").fill(text);
      await form.getByRole("button", { name: "Send" }).click();
      const message = mentorPage.getByRole("listitem").filter({ hasText: text });
      await expect(message).toBeVisible({ timeout: 20_000 });
      await expect(mentorPage.locator("[aria-live=polite]").filter({ hasText: /^1 new message$/ })).toHaveCount(1, { timeout: 10_000 });

      // What the mentor is typing stays while the page updates
      const mentorBox = mentorPage.getByRole("form", { name: "Send a message to Tech Explorers" }).getByLabel("Message");
      await mentorBox.fill("Still typing");
      // The mentor reacts: the heart appears on their open page without a refresh
      await message.getByRole("button", { name: "React" }).click();
      await message.getByRole("group", { name: "Choose a reaction" }).getByRole("button", { name: "Heart" }).click();
      await expect(studentPage.getByRole("listitem").filter({ hasText: text }).getByRole("button", { name: "Heart, 1" })).toBeVisible({ timeout: 20_000 });
      await expect(mentorBox).toHaveValue("Still typing");
    } finally {
      await db().from("chat_messages").delete().like("body", "Group chat test %");
      await studentPage.context().close();
      await mentorPage.context().close();
    }
  });

  /**
   * Staff-to-parent messages: the facilitator sends one to Test Student A's
   * family (Alex Parent), without email so nothing goes out through Bird. Alex sees it, marked
   * New, and the facilitator's "Seen by" goes from 0 of 1 to 1 of 1. Removed at the end.
   */
  test("a facilitator messages a family; the parent sees it; Seen by updates", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const facilitator = ACCOUNTS.find((a) => a.role === "instructor")!;
    const reason = skipReason(facilitator) ?? skipReason(parent) ?? skipReason(student);
    test.skip(reason !== null, reason ?? "");

    const title = `Parent message test ${Array.from({ length: 6 }, () => "abcdefghjkmnpqrstuvwxyz"[Math.floor(Math.random() * 23)]).join("")}`;
    const { data: studentRow } = await db().from("profiles").select("id").ilike("email", student.email!).single();
    const staffPage = await (await browser.newContext({ storageState: authFile("instructor") })).newPage();
    const parentPage = await (await browser.newContext({ storageState: authFile("parent") })).newPage();
    try {
      await staffPage.goto("/messages");
      await staffPage.getByRole("link", { name: /^Message Parents/ }).click();
      await expect(staffPage).toHaveURL(/\/messages\/parents$/, { timeout: 30_000 });
      await expect(staffPage.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      await staffPage.getByLabel("To", { exact: true }).selectOption(`family:${studentRow!.id}`);
      await staffPage.getByLabel("Title", { exact: true }).fill(title);
      await staffPage.getByLabel("Message", { exact: true }).fill("Remember to bring your computers on Saturday.");
      await staffPage.getByLabel("Also email it to parents who get emails").uncheck();
      await staffPage.getByRole("button", { name: "Send to parents" }).click();
      await expect(staffPage.getByText("Sent to 1 parent.")).toBeVisible({ timeout: 30_000 });
      // The history is on its own page (Nov 28)
      await staffPage.getByRole("link", { name: "See sent messages and who has read them" }).click();
      await expect(staffPage).toHaveURL(/\/messages\/parents\/sent$/, { timeout: 30_000 });
      await expect(staffPage.locator("article").filter({ hasText: title }).getByText("Seen by 0 of 1")).toBeVisible({ timeout: 30_000 });

      // Alex is told on their home page and by the number on Messages (Nov 28), then reads it
      await parentPage.goto("/parent");
      // Dec 10 (option A): the white From the Bright Path Team card shows how many are new and the newest one
      const team = parentPage.getByRole("region", { name: "From the Bright Path Team" });
      await expect(team.getByText(/^\d+ new messages?$/)).toBeVisible({ timeout: 30_000 });
      await expect(parentPage.getByRole("link", { name: /^Messages \(\d+ new\)$/ }).first()).toBeAttached();
      await scan(parentPage, "/messages");
      await expect(parentPage.getByRole("link", { name: /^Messages \(\d+ new\)$/ })).toHaveCount(0);
      const notice = parentPage.locator("article").filter({ hasText: title });
      await expect(notice.getByText("New", { exact: true })).toBeVisible();
      await expect(notice.getByRole("link", { name: "programs@example.org" })).toBeVisible();

      // Dec 10: they give it a thumbs up; only staff see who reacted
      const thumbs = notice.getByRole("button", { name: "Thumbs up" });
      await thumbs.click();
      await expect(thumbs).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
      await expect(notice.getByText(/You reacted\./)).toBeVisible();

      // No reload: the facilitator's open Sent page updates by itself (live updates)
      const sent = staffPage.locator("article").filter({ hasText: title });
      await expect(sent.getByText("Seen by 1 of 1")).toBeVisible({ timeout: 20_000 });
      await expect(sent.getByText(/^Who reacted \(1\)$/)).toBeVisible({ timeout: 20_000 });
      await sent.getByText(/^Who reacted \(1\)$/).click();
      await expect(sent.getByRole("listitem").filter({ hasText: "Thumbs up" })).toHaveCount(1);
    } finally {
      await db().from("parent_notices").delete().eq("title", title);
      await staffPage.context().close();
      await parentPage.context().close();
    }
  });

  test("parents have no group chats, and can contact the Program Office", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    const reason = skipReason(parent);
    test.skip(reason !== null, reason ?? "");
    const page = await (await browser.newContext({ storageState: authFile("parent") })).newPage();
    try {
      await page.goto("/messages");
      // Only the Program Office: no group chat section or students' wording (Nov 28)
      await expect(page.getByText("Messages from the Bright Path team, and how to reach the Program Office.")).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("heading", { name: "Group Chats" })).toHaveCount(0);
      await expect(page.getByText(/one-on-one messages with other students/)).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Email programs@example.org" })).toHaveAttribute(
        "href",
        "mailto:programs@example.org",
      );
    } finally {
      await page.context().close();
    }
  });
});

/**
 * One-on-one messages (part 2): off until a student turns them on, and only with students
 * who have them on too. Test Student A turns them on in the app; Test Student B (who has no
 * login) is turned on in the database. A starts a conversation and sends a message; a mentor
 * can't open it; when B turns them off, the conversation closes. Everything is put back at the end.
 */
test.describe("One-on-one messages", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const mentor = ACCOUNTS.find((a) => a.role === "mentor")!;
  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("both students turn them on; one starts a conversation; turning off closes it", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const reason = skipReason(student) ?? skipReason(mentor);
    test.skip(reason !== null, reason ?? "");

    const { data: students } = await db()
      .from("profiles")
      .select("id, first_name, last_name, nickname, email, direct_messages_on")
      .or("email.ilike.delivered+studenta@messagebird.dev,email.ilike.delivered+studentb@messagebird.dev");
    const a = students!.find((g) => (g.email as string).toLowerCase() === "delivered+studenta@messagebird.dev")!;
    const b = students!.find((g) => (g.email as string).toLowerCase() === "delivered+studentb@messagebird.dev")!;
    const bName = `${(b.nickname as string | null)?.trim() || b.first_name} ${b.last_name as string}`; // full names (Dec 11)
    const text = `One-on-one test ${Array.from({ length: 6 }, () => "abcdefghjkmnpqrstuvwxyz"[Math.floor(Math.random() * 23)]).join("")}`;

    await db().from("profiles").update({ direct_messages_on: false }).eq("id", a.id);
    await db().from("profiles").update({ direct_messages_on: true }).eq("id", b.id);
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    const mentorPage = await (await browser.newContext({ storageState: authFile("mentor") })).newPage();
    try {
      await studentPage.goto("/messages");
      const section = studentPage.getByRole("region", { name: "One-on-One Messages" });
      await expect(section.getByText(/One-on-one messages are off/)).toBeVisible({ timeout: 30_000 });
      await expect(studentPage.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      await section.getByRole("button", { name: "Turn on one-on-one messages" }).click();
      await expect(section.getByText(/One-on-one messages are on/)).toBeVisible({ timeout: 30_000 });

      await section.getByRole("button", { name: `Message ${bName}` }).click();
      await expect(studentPage).toHaveURL(/\/messages\/direct\/[0-9a-f-]{36}$/, { timeout: 30_000 });
      const chatUrl = new URL(studentPage.url()).pathname;
      await scan(studentPage, chatUrl);
      const form = studentPage.getByRole("form", { name: `Send a message to ${bName}` });
      await form.getByLabel("Message").fill(text);
      await form.getByRole("button", { name: "Send" }).click();
      await expect(studentPage.getByRole("listitem").filter({ hasText: text })).toBeVisible({ timeout: 30_000 });

      // A mentor can't open the students' conversation: they're sent to their own home page
      await mentorPage.goto(chatUrl);
      await expect(mentorPage).toHaveURL(/\/mentor$/, { timeout: 30_000 });
      await expect(mentorPage.getByText(text)).toHaveCount(0);

      // B turns one-on-one messages off: the conversation closes, and earlier messages stay
      await db().from("profiles").update({ direct_messages_on: false }).eq("id", b.id);
      await studentPage.goto(chatUrl);
      await expect(studentPage.getByText(/This conversation is closed for now/)).toBeVisible({ timeout: 30_000 });
      await expect(studentPage.getByRole("listitem").filter({ hasText: text })).toBeVisible();
      await expect(studentPage.getByRole("form", { name: `Send a message to ${bName}` })).toHaveCount(0);
    } finally {
      await db().from("chat_messages").delete().like("body", "One-on-one test %");
      const pair = [a.id as string, b.id as string].sort();
      await db().from("direct_conversations").delete().eq("student_a", pair[0]).eq("student_b", pair[1]);
      await db().from("profiles").update({ direct_messages_on: a.direct_messages_on }).eq("id", a.id);
      await db().from("profiles").update({ direct_messages_on: b.direct_messages_on }).eq("id", b.id);
      await studentPage.context().close();
      await mentorPage.context().close();
    }
  });
});

/**
 * Day details: an admin sets a day's "good to know" note once on the Schedule, and
 * every group's session that day shows it, here to a student. Uses its own sessions on a day that
 * has no details yet (never a real Bright Path Saturday), removed again at the end.
 */
test.describe("Day details", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;
  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("an admin saves a day's details; a student sees them on their session", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const reason = skipReason(admin) ?? skipReason(student);
    test.skip(reason !== null, reason ?? "");

    // The first Saturday from 8 days ahead that has no details yet, so a real Saturday is never
    // changed (a Saturday: huddles only show for Saturdays, from the code review)
    const { data: taken } = await db().from("program_days").select("day");
    const used = new Set((taken ?? []).map((d) => d.day as string));
    const start = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000);
    start.setUTCHours(15, 0, 0, 0);
    while (used.has(localDay(start)) || start.getUTCDay() !== 6) start.setUTCDate(start.getUTCDate() + 1);
    const end = new Date(start.getTime() + 4.5 * 60 * 60 * 1000);
    const day = localDay(start);
    // Letters only: a long number would look like a phone number to the automatic check
    const note = `Saturday details test ${Array.from({ length: 6 }, () => "abcdefghjkmnpqrstuvwxyz"[Math.floor(Math.random() * 23)]).join("")}`;
    const { data: groups } = await db().from("classes").select("id").in("name", ["Tech Explorers", "Leadership Circle"]);
    const { data: added } = await db()
      .from("sessions")
      .insert((groups ?? []).map((g) => ({ class_id: g.id, starts_at: start.toISOString(), ends_at: end.toISOString() })))
      .select("id");

    const adminPage = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    try {
      await scan(adminPage, "/schedule");
      await adminPage.getByText(/^Edit the details/).click();
      const form = adminPage.getByRole("form", { name: `Details for ${formatDay(start.toISOString())}` });
      await form.getByLabel("Skill of the day").fill("Teamwork");
      await form.getByLabel("Session name").fill("Build the Prototype");
      // Dec 15: a huddle two days before, which then shows under Huddles
      const huddle = new Date(`${day}T12:00:00Z`);
      huddle.setUTCDate(huddle.getUTCDate() - 2);
      await form.getByLabel(/^Huddle date/).fill(huddle.toISOString().slice(0, 10));
      await form.getByLabel(/^Good to know/).fill(note);
      await form.getByRole("button", { name: /^Save details/ }).click();
      await expect(form.getByText("Saved for every group.")).toBeVisible({ timeout: 30_000 });

      await studentPage.goto("/schedule");
      const card = studentPage.getByRole("article").filter({ hasText: note });
      await expect(card.first()).toBeVisible({ timeout: 30_000 });
      await expect(card.first()).toContainText("Skill of the day: Teamwork");
      await expect(card.first()).toContainText("Build the Prototype");

      // The huddle shows to the admin under Huddles (students who aren't peer leaders don't see it)
      await adminPage.reload();
      const huddleText = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(huddle);
      const ours = adminPage.getByRole("region", { name: "Huddles" }).getByRole("listitem").filter({ hasText: "Build the Prototype" });
      await expect(ours.first()).toContainText(huddleText, { timeout: 30_000 });
      // (only while they aren't a peer leader: the Peer groups test makes their one for a moment)
      const { data: leaderRow } = await db().from("profiles").select("is_peer_leader").ilike("email", exactEmail(student.email!)).single();
      if (!leaderRow?.is_peer_leader) {
        await studentPage.reload();
        await expect(studentPage.getByRole("heading", { name: "Schedule", level: 1 })).toBeVisible({ timeout: 30_000 });
        await expect(studentPage.getByRole("heading", { name: "Huddles" })).toHaveCount(0);
      }
    } finally {
      if (added?.length) await db().from("sessions").delete().in("id", added.map((a) => a.id as string));
      const { error } = await db().from("program_days").delete().eq("day", day);
      expect(error).toBeNull();
      await adminPage.context().close();
      await studentPage.context().close();
    }
  });
});

/**
 * Schedule: one list for every role, with Today, Coming Up and
 * earlier sessions, each linking to its group, and "Add to calendar" files. Uses the demo
 * sessions of Tech Explorers (Riley Mentor's group) and Leadership Circle.
 */
test.describe("Schedule", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const mentor = ACCOUNTS.find((a) => a.role === "mentor")!;
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;

  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  // A session next week for each demo group, so the tests don't depend on the demo dates (which
  // run out in December); removed again at the end (code review)
  const added: string[] = [];
  test.beforeAll(async ({}, testInfo) => {
    const { data: groups } = await db().from("classes").select("id").in("name", ["Tech Explorers", "Leadership Circle"]);
    const start = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    // Computer and phone size run at the same time on GitHub, against the same database: each
    // uses its own hour, so their test sessions never look like copies of each other
    start.setUTCHours(testInfo.project.name === "phone" ? 17 : 15, 0, 0, 0);
    const end = new Date(start.getTime() + 4.5 * 60 * 60 * 1000);
    const { data } = await db()
      .from("sessions")
      .insert((groups ?? []).map((g) => ({ class_id: g.id, starts_at: start.toISOString(), ends_at: end.toISOString(), notes: "Schedule test session" })))
      .select("id");
    added.push(...(data ?? []).map((s) => s.id as string));
  });
  test.afterAll(async () => {
    if (added.length) await db().from("sessions").delete().in("id", added);
  });

  test.describe("as a student", () => {
    const reason = skipReason(student);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("student") });

    test("sees their group's sessions, linked to the group, and can add them to their calendar", async ({ page }) => {
      await page.goto("/schedule");
      const comingUp = page.getByRole("region", { name: "Coming Up" });
      const first = comingUp.getByRole("article").first();
      await expect(first).toBeVisible({ timeout: 30_000 });
      await expect(first.getByRole("link", { name: /^(Tech Explorers|Leadership Circle)$/ })).toHaveAttribute("href", /^\/my-programs\//);
      await expect(first.getByRole("link", { name: /^Add to calendar/ })).toHaveAttribute("href", /^\/schedule\/calendar\?session=/);

      // The season at a glance (Nov 30 design): one dot per Bright Path Saturday, starting with Kickoff
      const season = page.getByRole("region", { name: "This Season" });
      await expect(season.getByRole("listitem").first()).toContainText("Kickoff");
      // Exactly one day is marked Next (or Today) while the season has days left, and it's the first one not done
      const dots = season.getByRole("listitem");
      const doneCount = await dots.filter({ hasText: /Done\.$/ }).count();
      if (doneCount < (await dots.count())) {
        await expect(season.locator('[aria-current="step"]')).toHaveCount(1);
        await expect(dots.nth(doneCount)).toHaveAttribute("aria-current", "step");
      }

      // The "add all" file: a calendar with their upcoming sessions
      const all = await page.request.get("/schedule/calendar");
      expect(all.ok()).toBe(true);
      expect(all.headers()["content-type"]).toContain("text/calendar");
      const text = await all.text();
      expect(text).toContain("BEGIN:VCALENDAR");
      expect(text).toContain("SUMMARY:Bright Path: Tech Explorers");
    });
  });

  test.describe("as the group's mentor", () => {
    const reason = skipReason(mentor);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("mentor") });

    test("sees only their group's sessions, and can't download another group's", async ({ page }) => {
      await page.goto("/schedule");
      const comingUp = page.getByRole("region", { name: "Coming Up" });
      await expect(comingUp.getByRole("article").first()).toBeVisible({ timeout: 30_000 });
      await expect(comingUp.getByRole("link", { name: "Leadership Circle" })).toHaveCount(0);

      const { data: other } = await db()
        .from("sessions")
        .select("id, classes!inner(name)")
        .eq("classes.name", "Leadership Circle")
        .limit(1)
        .single();
      const res = await page.request.get(`/schedule/calendar?session=${other!.id}`);
      expect(res.status()).toBe(404);
    });
  });

  // Home pages (decided Nov 23): every home page shows the next sessions, and facilitators have
  // their own home page instead of landing on the Schedule
  test.describe("as a facilitator", () => {
    const facilitator = ACCOUNTS.find((a) => a.role === "instructor")!;
    const reason = skipReason(facilitator);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("instructor") });

    test("lands on their own home page, with their next sessions and groups", async ({ page }) => {
      await page.goto("/");
      await expect(page).toHaveURL(/\/facilitator$/, { timeout: 30_000 });
      await expect(page.getByRole("heading", { level: 1, name: /^Hi, / })).toBeVisible();
      // Their next session (uniform home pages, Dec 8: the student home's Next Session card)
      const next = page.getByRole("region", { name: /Next (Session|Bright Path)$/ });
      await expect(next.getByRole("link", { name: "See the full schedule" })).toHaveAttribute("href", "/schedule", { timeout: 30_000 });
      await expect(page.getByRole("region", { name: "My Groups" }).getByRole("link", { name: "Tech Explorers" })).toBeVisible();
    });
  });

  test.describe("as a student, on their home page", () => {
    const reason = skipReason(student);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("student") });

    // Student Home C: community first. Their next session with its date tile,
    // their badges, and what's new in their group with an Open Group Chat button.
    test("sees their next session, their badges and their group", async ({ page }) => {
      await scan(page, "/student");
      const next = page.getByRole("region", { name: /^Next (Session|Bright Path)$/ });
      await expect(next.getByRole("time")).toBeVisible({ timeout: 30_000 });
      await expect(next.getByRole("link", { name: "See the full schedule" })).toHaveAttribute("href", "/schedule");
      await expect(page.getByRole("region", { name: "My Badges" })).toBeVisible();
      const group = page.getByRole("region", { name: /Your Group$/ });
      await expect(group.getByRole("link", { name: "Open Group Chat" })).toHaveAttribute("href", /^\/messages\/group\//);
      await expect(group.getByRole("link", { name: /^(See|Go) ?: Community$/ })).toBeVisible();
    });
  });

  test.describe("as a parent", () => {
    const parent = ACCOUNTS.find((a) => a.role === "parent")!;
    const reason = skipReason(parent);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("parent") });

    // Dec 10: My Child(ren) is the first row of What's New, the page shows each child's session,
    // badges, group and the team's messages, and the top bar has a bold Log out button
    test("opens My Child from What's New, and sees a Log out button at the top", async ({ page }, testInfo) => {
      await page.goto("/parent");
      const row = page.getByRole("region", { name: /^What.s New/ }).getByRole("link", { name: /^Open ?: My Child(ren)?$/ });
      await expect(row).toBeVisible({ timeout: 30_000 });
      if (testInfo.project.name !== "phone") await expect(page.getByRole("banner").getByRole("button", { name: "Log out" })).toBeVisible();
      await row.click();
      await expect(page).toHaveURL(/\/my-child$/, { timeout: 30_000 });
      await scan(page, "/my-child");
      await expect(page.getByRole("heading", { level: 1, name: /^My Child(ren)?$/ })).toBeVisible();
      await expect(page.getByRole("region", { name: /Next (Session|Bright Path)$/ })).toBeVisible();
      await expect(page.getByRole("region", { name: /Badges$/ })).toBeVisible();
      await expect(page.getByRole("region", { name: /Group$/ })).toBeVisible();
      await expect(page.getByRole("region", { name: "Messages From Staff" }).getByRole("link", { name: "Open Messages" })).toHaveAttribute("href", "/messages");
    });

    test("sees their child's next session, without links to pages parents can't open", async ({ page }) => {
      await page.goto("/parent");
      const next = page.getByRole("region", { name: /Next (Session|Bright Path)$/ });
      await expect(next).toBeVisible({ timeout: 30_000 });
      // Only the sign-up system RSVP link, which opens another site: no links inside the app
      await expect(next.locator('a[href^="/"]')).toHaveCount(0);
    });
  });

  test.describe("as admin", () => {
    const reason = skipReason(admin);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("admin") });

    test("filters the schedule by group", async ({ page }) => {
      await page.goto("/schedule");
      const filter = page.getByRole("navigation", { name: "Filter by group" });
      await filter.getByRole("link", { name: "Leadership Circle" }).click();
      await expect(filter.getByRole("link", { name: "Leadership Circle" })).toHaveAttribute("aria-current", "page", { timeout: 30_000 });
      const comingUp = page.getByRole("region", { name: "Coming Up" });
      await expect(comingUp.getByRole("link", { name: "Leadership Circle" }).first()).toBeVisible();
      await expect(comingUp.getByRole("link", { name: "Tech Explorers" })).toHaveCount(0);
      const results = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });
  });
});

/**
 * Admin Sessions (decided Nov 23): only admins add, move or cancel sessions, with date and time
 * pickers in Eastern time. The test uses dates in June 2027 (after the demo Saturdays) and removes
 * its sessions at the end.
 */
test.describe("Managing sessions on the Schedule", () => {
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;
  const facilitator = ACCOUNTS.find((a) => a.role === "instructor")!;

  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("an admin adds a session for all groups, moves one, and cancels it", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const reason = skipReason(admin);
    test.skip(reason !== null, reason ?? "");
    // Leftovers from an interrupted run (for example when the computer went to sleep)
    await db().from("sessions").delete().like("notes", "Sessions test %");
    const marker = `Sessions test ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
    const page = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    try {
      // Sessions are managed on the Schedule (folded in Nov 24); the old address forwards there
      const old = await page.request.get("/admin/sessions", { maxRedirects: 0 });
      expect(old.headers()["location"]).toMatch(/\/schedule$/);
      await scan(page, "/schedule");
      await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });

      // Add a Saturday to every group, 10:00 to 2:30 Eastern time
      const add = page.getByRole("region", { name: "Add a Session" });
      await add.getByRole("combobox", { name: "Group" }).selectOption({ label: "All groups" });
      await add.getByLabel("Date", { exact: true }).fill("2027-06-05");
      await add.getByLabel(/This week/).fill(marker);
      await add.getByRole("button", { name: "Add the Session" }).click();
      await expect(add.getByText(/^Added for all \d+ groups\.$/)).toBeVisible({ timeout: 30_000 });
      const { data: added } = await db().from("sessions").select("id, starts_at, ends_at, class_id").eq("notes", marker);
      expect(added!.length).toBeGreaterThanOrEqual(2);
      expect(added![0].starts_at).toMatch(/^2027-06-05T14:00:00/); // 10:00 a.m. in June is 14:00 UTC
      expect(added![0].ends_at).toMatch(/^2027-06-05T18:30:00/);

      // Move Tech Explorers' to the next Saturday, 11:00 to 1:00
      const move = page.getByRole("form", { name: /^Move Tech Explorers, Saturday, Jun 5/ });
      await expect(move).toBeVisible({ timeout: 30_000 });
      await move.getByLabel("Date").fill("2027-06-12");
      await move.getByLabel("Starts").fill("11:00");
      await move.getByLabel("Ends").fill("13:00");
      await move.getByRole("button", { name: /^Move/ }).click();
      const moved = page.getByRole("article", { name: /^Saturday, Jun 12: Tech Explorers/ });
      await expect(moved).toBeVisible({ timeout: 30_000 });
      await expect(moved).toContainText("11:00 AM to 1:00 PM");

      // Cancel it, in two steps
      await page.getByRole("button", { name: /^Cancel this session: Tech Explorers, Saturday, Jun 12/ }).click();
      await page.getByRole("button", { name: /^Yes, cancel it: Tech Explorers, Saturday, Jun 12/ }).click();
      await expect(page.getByRole("article", { name: /^Saturday, Jun 12: Tech Explorers/ })).toHaveCount(0, { timeout: 30_000 });
      const { data: left } = await db().from("sessions").select("id").eq("notes", marker);
      expect(left!.length).toBe(added!.length - 1);
    } finally {
      await db().from("sessions").delete().eq("notes", marker);
      await page.context().close();
    }
  });

  test("facilitators see the Schedule without the admin tools", async ({ browser }) => {
    const reason = skipReason(facilitator);
    test.skip(reason !== null, reason ?? "");
    const page = await (await browser.newContext({ storageState: authFile("instructor") })).newPage();
    try {
      await page.goto("/schedule");
      await expect(page.getByRole("heading", { level: 2, name: "Coming Up" })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("region", { name: "Add a Session" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^Cancel this session/ })).toHaveCount(0);
    } finally {
      await page.context().close();
    }
  });
});

/**
 * Profile tags: an admin ticks "Peer Leader" for a student on the People page, and a
 * groupmate sees the tag, in words, on their profile and on their group page. Uses a groupmate of
 * the demo student (not the shared student login itself) and unticks it again at the end.
 */
test.describe("Profile tags", () => {
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;
  const student = ACCOUNTS.find((a) => a.role === "student")!;

  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("an admin makes a student a peer leader; their groupmate sees the tag", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    for (const who of [admin, student]) {
      const reason = skipReason(who);
      test.skip(reason !== null, reason ?? "");
    }

    // A student in the same group as the demo student
    const { data: me } = await db().from("profiles").select("id").ilike("email", student.email!).single();
    const { data: mine } = await db().from("enrollments").select("class_id").eq("student_id", me!.id).limit(1).single();
    const { data: mates } = await db()
      .from("enrollments")
      .select("student_id, profiles!inner(id, first_name, last_name, role, is_peer_leader)")
      .eq("class_id", mine!.class_id)
      .neq("student_id", me!.id)
      .eq("profiles.role", "student");
    // One who isn't a peer leader yet, so ticking the box really changes something
    type Mate = { id: string; first_name: string; last_name: string; is_peer_leader: boolean };
    const mate = (mates ?? []).map((m) => m.profiles as unknown as Mate).find((m) => !m.is_peer_leader)!;
    expect(mate).toBeTruthy();
    const mateName = `${mate.first_name} ${mate.last_name}`.trim();

    const adminPage = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    try {
      await adminPage.goto("/admin/people");
      const form = await personForm(adminPage, mateName);
      await form.getByRole("checkbox", { name: "Peer Leader" }).check();
      await form.getByRole("button", { name: /^Save/ }).click();
      await expect(form.getByText("Saved.")).toBeVisible({ timeout: 30_000 });

      // Their profile says "Peer Leader" in place of "Student" (scanned)
      await scan(studentPage, `/people/${mate.id}`);
      await expect(studentPage.getByText("Peer Leader", { exact: true }).first()).toBeVisible({ timeout: 30_000 });

      // And so does their card on their group page
      // (their own card: the innermost box holding the link to their profile)
      await studentPage.goto(`/my-programs/${mine!.class_id}?tab=people`);
      const card = studentPage.locator("div", { has: studentPage.locator(`a[href="/people/${mate.id}"]`) }).last();
      await expect(card.getByText("Peer Leader", { exact: true })).toBeVisible({ timeout: 30_000 });
    } finally {
      await db().from("profiles").update({ is_peer_leader: mate.is_peer_leader }).eq("id", mate.id);
      await adminPage.context().close();
      await studentPage.context().close();
    }
  });
});

/**
 * Mentor clearance (two steps): a mentor
 * has no contact with students until an admin ticks both clearance steps on the admin People page.
 * Unticking only the training certificate is enough to hide the students. Uses Casey Mentor (the college
 * mentor of Leadership Circle), so the shared Riley Mentor login other tests use is never
 * changed. If Casey has no login, the test gives them a demo login and removes it at the end.
 */
test.describe("Mentor training", () => {
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;

  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("an admin unticks one clearance step; the mentor then sees no students anywhere", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const reason = skipReason(admin);
    test.skip(reason !== null, reason ?? "");

    const email = "delivered+mentor2@messagebird.dev";
    const { data: casey } = await db()
      .from("profiles")
      .select("id, first_name, last_name, user_id, mentor_kind, screening_complete, certificate_received")
      .ilike("email", email)
      .single();
    const caseyName = `${casey!.first_name} ${casey!.last_name}`.trim();

    let createdUserId: string | null = null;
    if (!casey!.user_id) {
      const { data: created, error } = await db().auth.admin.createUser({ email, email_confirm: true });
      expect(error).toBeNull();
      createdUserId = created.user!.id;
      await db().from("profiles").update({ user_id: createdUserId, is_demo: true }).eq("id", casey!.id);
    }

    const adminPage = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    const mentorPage = await (await browser.newContext()).newPage();
    try {
      // The admin unticks Casey's training certificate on the People page (scanned); their
      // affidavit stays ticked, so one missing step is enough
      await scan(adminPage, "/admin/people");
      await expect(adminPage.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      const form = await personForm(adminPage, caseyName);
      await expect(form.getByLabel("Kind of mentor")).toHaveValue("college");
      await expect(form.getByRole("checkbox", { name: "Affidavit signed" })).toBeChecked();
      await form.getByRole("checkbox", { name: "Training certificate received" }).uncheck();
      await form.getByRole("button", { name: /^Save/ }).click();
      await expect(form.getByText(/Until both clearance steps are ticked, this mentor sees no students/)).toBeVisible({ timeout: 30_000 });

      // Casey logs in with a one-time link: their home page, groups, Community and schedule show
      // the clearance notice instead of students, and their home lists the step still missing
      await agreeToRulesFirst(email);
      await mentorPage.goto("/login");
      const { data: link } = await db().auth.admin.generateLink({ type: "magiclink", email });
      await mentorPage.goto(`/auth/confirm?token_hash=${encodeURIComponent(link.properties!.hashed_token)}&type=email&next=/mentor`);
      await expect(mentorPage).toHaveURL(/\/mentor/, { timeout: 30_000 });
      for (const path of ["/mentor", "/my-programs", "/community", "/schedule", "/projects"]) {
        await mentorPage.goto(path);
        await expect(mentorPage.getByText(/Your mentor clearance isn.t complete yet/)).toBeVisible({ timeout: 30_000 });
        await expect(mentorPage.getByRole("link", { name: "Leadership Circle" })).toHaveCount(0);
      }
      await mentorPage.goto("/mentor");
      const steps = mentorPage.getByRole("region", { name: "Your Clearance Steps" });
      await expect(steps.getByRole("listitem").filter({ hasText: "Training certificate received" })).toContainText("Not yet");
      await expect(steps.getByRole("listitem").filter({ hasText: "Affidavit signed" })).toContainText("Done");

      // Ticked again: they see their group
      await adminPage.reload();
      const again = await personForm(adminPage, caseyName);
      await again.getByRole("checkbox", { name: "Training certificate received" }).check();
      await again.getByRole("button", { name: /^Save/ }).click();
      await expect(again.getByText("Saved. This mentor is cleared.")).toBeVisible({ timeout: 30_000 });
      await mentorPage.goto("/my-programs");
      await expect(mentorPage.getByRole("link", { name: "Leadership Circle" })).toBeVisible({ timeout: 30_000 });
    } finally {
      await db()
        .from("profiles")
        .update({
          screening_complete: casey!.screening_complete,
          certificate_received: casey!.certificate_received,
          mentor_kind: casey!.mentor_kind,
        })
        .eq("id", casey!.id);
      if (createdUserId) {
        await db().from("profiles").update({ user_id: null }).eq("id", casey!.id);
        await db().auth.admin.deleteUser(createdUserId);
      }
      await adminPage.context().close();
      await mentorPage.context().close();
    }
  });
});

/**
 * Time limits: when the database doesn't answer, the person sees "Taking Longer Than
 * Usual" with Try Again, not a page that never finishes or a half-empty one. The test switch
 * (a cookie that only works in development, src/lib/time-limits.ts) makes database requests act
 * as if the database never answered. The message passes the axe scan, and once the database
 * answers again, Try Again brings the page back.
 */
test.describe("Time limits", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;

  test("a database that doesn't answer shows Taking Longer Than Usual, and Try Again", async ({ browser, baseURL }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    const reason = skipReason(student);
    test.skip(reason !== null, reason ?? "");
    test.setTimeout(120_000); // two full page loads on a fresh server

    // Its own browser, so the switch never affects other tests
    const context = await browser.newContext({ storageState: authFile("student") });
    const page = await context.newPage();
    try {
      await context.addCookies([{ name: SLOW_DATABASE_TEST_COOKIE, value: "on", url: baseURL! }]);
      await page.goto("/community");
      await expect(page.getByRole("heading", { name: "Taking Longer Than Usual" })).toBeVisible({ timeout: 30_000 });
      const tryAgain = page.getByRole("button", { name: "Try Again" });
      await expect(tryAgain).toBeVisible();
      const results = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);

      // The database answers again: Try Again brings the page back
      await context.clearCookies({ name: SLOW_DATABASE_TEST_COOKIE });
      // In development, Next.js shows its own "Console Error" pop-up for the logged time-out,
      // which covers the page (never on the live site); press the button through it
      await tryAgain.dispatchEvent("click");
      await expect(page.locator("article").filter({ hasText: /Welcome to Community!/ })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("heading", { name: "Taking Longer Than Usual" })).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
});

/**
 * The Message Log (part 3): the admin opens it from the admin home page, sees the
 * delivery totals, and filters to texts only: every message listed is a text. Both views pass
 * the axe scan. (It only reads: nothing is sent, and "Check for Updates" isn't clicked, so the
 * tests never contact Bird.)
 */
test.describe("Message Log", () => {
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;
  const reason = skipReason(admin);
  test.skip(reason !== null, reason ?? "");
  if (reason === null) test.use({ storageState: authFile("admin") });

  test("shows delivery totals and filters to texts", async ({ page }) => {
    await page.goto("/admin");
    await page.getByRole("link", { name: "Message Log" }).click();
    await expect(page).toHaveURL(/\/admin\/messages$/, { timeout: 30_000 });
    await expect(page.getByRole("table", { name: /texts and emails/ })).toBeVisible({ timeout: 30_000 });

    await page.getByLabel("Text or email").selectOption("sms");
    await page.getByRole("button", { name: "Show" }).click();
    await expect(page).toHaveURL(/channel=sms/);
    // The filtered page passes the axe scan too
    const results = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
    const messages = page.getByRole("region", { name: "Messages" }).getByRole("article");
    // The demo data has texts, so at least one is listed (otherwise the check below proves nothing)
    await expect(messages.first()).toBeVisible();
    for (const card of await messages.all()) await expect(card).toContainText("Text");
    await expect(page.getByRole("region", { name: "Messages" }).getByText("Email", { exact: true })).toHaveCount(0);
  });
});

/**
 * Suspensions (part 2), with Test Student B, so the shared Test Student A login used
 * by other tests running at the same time is never suspended. If B has no login, the test
 * gives them a demo login (like Admin, Demo logins) and removes it again at the end.
 * A held comment by B shows their history on Review. The admin suspends B for 1 day; B sees the
 * pause notice (scanned) and has no comment box. The admin lifts it; B can comment again. The
 * audit log shows the suspension. (There's no separate warning: decided Nov 19.)
 */
test.describe("Suspensions", () => {
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;

  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("an admin suspends a student, then lifts it", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    const reason = skipReason(admin);
    test.skip(reason !== null, reason ?? "");

    const email = "delivered+studentb@messagebird.dev";
    const { data: b } = await db().from("profiles").select("id, first_name, last_name, user_id").ilike("email", email).single();
    const bId = b!.id as string;
    const bName = `${b!.first_name} ${b!.last_name}`.trim(); // admins see full names
    const started = new Date().toISOString();
    const text = `Standing test ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;

    // Give B a demo login if they have none (removed again at the end)
    let createdUserId: string | null = null;
    if (!b!.user_id) {
      const { data: created, error } = await db().auth.admin.createUser({ email, email_confirm: true });
      expect(error).toBeNull();
      createdUserId = created.user!.id;
      await db().from("profiles").update({ user_id: createdUserId, is_demo: true }).eq("id", bId);
    }

    // A held comment by B on the Welcome post, for the admin to act on, and a report about it
    // (for B's history). Moderation records can't be deleted (on purpose), so the test uses a
    // report, which it removes again at the end.
    const { data: welcome } = await db().from("posts").select("id").like("body", "Welcome to Community!%").single();
    const { data: comment } = await db()
      .from("comments")
      .insert({ post_id: welcome!.id, author_id: bId, body: text, status: "held" })
      .select("id")
      .single();
    await db().from("reports").insert({
      kind: "comment",
      post_id: welcome!.id,
      comment_id: comment!.id,
      author_id: bId,
      content: text,
      reason: "other",
      note: text,
    });
    // A star B gave the Welcome post earlier: while suspended they can take it back (later list)
    const { data: hadStar } = await db().from("reactions").select("kind").eq("post_id", welcome!.id).eq("profile_id", bId).eq("kind", "star");
    await db().from("reactions").upsert({ post_id: welcome!.id, profile_id: bId, kind: "star" }, { onConflict: "post_id,profile_id,kind" });

    const adminPage = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    const bPage = await (await browser.newContext()).newPage();
    try {
      // B logs in with a one-time link
      await agreeToRulesFirst(email);
      await bPage.goto("/login");
      const { data: link } = await db().auth.admin.generateLink({ type: "magiclink", email });
      await bPage.goto(`/auth/confirm?token_hash=${encodeURIComponent(link.properties!.hashed_token)}&type=email&next=/community`);
      await expect(bPage).toHaveURL(/\/community/, { timeout: 30_000 });

      // On Review, the held comment shows B's history; there is no Warn button any more
      await adminPage.goto("/admin/review");
      const card = () => adminPage.getByRole("region", { name: /Being Checked/ }).getByRole("article").filter({ hasText: text });
      await expect(card()).toBeVisible({ timeout: 30_000 });
      await expect(card()).toContainText(/History: .*1 post or comment reported/);
      await expect(card().getByRole("button", { name: /^Warn/ })).toHaveCount(0);

      // The admin suspends B for 1 day
      await card().getByRole("button", { name: `Suspend ${bName}` }).click();
      await card().getByRole("button", { name: "For 1 day" }).click();
      await expect(card().getByText(`${bName} is suspended for 1 day.`)).toBeVisible();

      // B can read but not write: the pause notice (scanned), no post form and no comment box
      await scan(bPage, "/community");
      await expect(bPage.getByRole("complementary", { name: "Your Posting Is Paused for Now" })).toBeVisible();
      await expect(bPage.getByText(/Welcome to Community!/).first()).toBeVisible();
      await expect(bPage.getByLabel("Write a comment")).toHaveCount(0);

      // Their group's shared notes: they can read them but not edit them while suspended
      const { data: spot } = await db().from("projects").select("id").eq("title", "Homework Helper App").single();
      await bPage.goto(`/projects/${spot!.id}?tab=notes`);
      await expect(bPage.getByRole("region", { name: "Our Notes" })).toBeVisible({ timeout: 30_000 });
      await expect(bPage.getByText("Edit the notes")).toHaveCount(0);
      await bPage.goto("/community");

      // They can take back the star they gave earlier, but not add a new reaction
      const welcomePost = bPage.getByRole("article").filter({ hasText: /Welcome to Community!/ }).first();
      await expect(welcomePost.getByRole("button", { name: "Heart" })).toHaveCount(0);
      const star = welcomePost.getByRole("button", { name: "Star" });
      await expect(star).toHaveAttribute("aria-pressed", "true");
      await star.click();
      await expect(welcomePost.getByRole("button", { name: "Star" })).toHaveCount(0, { timeout: 30_000 });
      const { data: starLeft } = await db().from("reactions").select("kind").eq("post_id", welcome!.id).eq("profile_id", bId).eq("kind", "star");
      expect(starLeft).toEqual([]);

      // The admin lifts it from "Suspended Now"; B can comment again
      await adminPage.reload();
      const suspended = adminPage.getByRole("region", { name: /Suspended Now/ }).getByRole("listitem").filter({ hasText: bName });
      await expect(suspended).toBeVisible({ timeout: 30_000 });
      await suspended.getByRole("button", { name: `Lift suspension for ${bName}` }).click();
      await expect(adminPage.getByRole("region", { name: /Suspended Now/ }).getByRole("listitem").filter({ hasText: bName })).toHaveCount(0);
      await bPage.reload();
      await expect(bPage.getByLabel("Write a comment").first()).toBeVisible({ timeout: 30_000 });
      await expect(bPage.getByRole("complementary", { name: "Your Posting Is Paused for Now" })).toHaveCount(0);

      // In the audit log, filtered to "Suspended"
      await adminPage.goto("/admin/audit-log?action=suspend");
      await expect(adminPage.getByText(new RegExp(`suspended ${bName} \\(student\\) for 1 day`)).first()).toBeVisible({
        timeout: 30_000,
      });
    } finally {
      await db().from("account_actions").delete().eq("person_id", bId).gte("created_at", started);
      // This test's own audit log entries (suspended, lifted), so test runs don't fill the log
      await db().from("moderation_actions").delete().eq("kind", "person").eq("author_id", bId).gte("created_at", started);
      await db().from("comments").delete().eq("body", text);
      await db().from("reports").delete().eq("note", text);
      // B's star on the Welcome post: back to how it was before the test
      if (hadStar?.length) {
        await db().from("reactions").upsert({ post_id: welcome!.id, profile_id: bId, kind: "star" }, { onConflict: "post_id,profile_id,kind" });
      } else {
        await db().from("reactions").delete().eq("post_id", welcome!.id).eq("profile_id", bId).eq("kind", "star");
      }
      if (createdUserId) {
        await db().from("profiles").update({ user_id: null }).eq("id", bId);
        await db().auth.admin.deleteUser(createdUserId);
      }
      await adminPage.context().close();
      await bPage.context().close();
    }
  });
});

/**
 * Block, as part of Report. Test Student A reports a post by Test
 * Student B (who has no login, so their post is added straight to the database) and also blocks
 * them: B's post disappears, the admin sees the block with the report on Review, and Unblock
 * brings the post back. The block option is only offered for students' posts. A block works
 * both ways: when B blocks A, A no longer sees B's posts.
 */
test.describe("Block, as part of Report", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;

  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  /** Their id, and their name as other students see it ("Nickname or first name" + last name, Dec 11) */
  async function person(email: string) {
    const { data } = await db().from("profiles").select("id, first_name, last_name, nickname").ilike("email", email).single();
    const first = (data!.nickname as string | null)?.trim() || (data!.first_name as string);
    return { id: data!.id as string, name: `${first} ${data!.last_name as string}` };
  }

  test("a student reports and blocks another student, then unblocks them", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    for (const a of [student, admin]) {
      const reason = skipReason(a);
      test.skip(reason !== null, reason ?? "");
    }

    const [{ id: a }, { id: b, name: bName }] = await Promise.all([
      person("delivered+studenta@messagebird.dev"),
      person("delivered+studentb@messagebird.dev"),
    ]);
    const tag = Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8);
    const text = `Block test ${tag}`;
    const note = `Block test note ${tag}`;
    const clearBlocks = () => db().from("blocks").delete().in("blocker_id", [a, b]).in("blocked_id", [a, b]);
    await clearBlocks(); // in case an earlier run stopped halfway
    await db().from("posts").insert({ author_id: b, body: text, status: "visible" });

    const page = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    const adminPage = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    try {
      await page.goto("/community");
      await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });

      // The facilitator's post: Report, but no block option (nobody can block staff)
      const welcome = page.locator("article").filter({ hasText: "Welcome to Community!" });
      await welcome.getByRole("button", { name: "Report this post" }).click();
      await expect(welcome.getByRole("radio", { name: "Something else" })).toBeVisible();
      await expect(welcome.getByRole("checkbox")).toHaveCount(0);
      await welcome.getByRole("button", { name: "Cancel" }).click();

      // Student B's post: report it and also block them
      const post = page.locator("article").filter({ hasText: text });
      await post.getByRole("button", { name: "Report this post" }).click();
      await post.getByRole("radio", { name: "Something else" }).check();
      await post.getByLabel(/Anything else staff should know/).fill(note);
      await post.getByRole("checkbox", { name: /Also block this student/ }).check();
      await post.getByRole("button", { name: "Send report" }).click();
      await expect(page.getByRole("status").filter({ hasText: "You also blocked this student" })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText(text)).toHaveCount(0);

      // Saved with the report
      const { data: report } = await db().from("reports").select("id").eq("note", note).single();
      const { data: block } = await db().from("blocks").select("report_id").eq("blocker_id", a).eq("blocked_id", b).single();
      expect(block?.report_id).toBe(report?.id);

      // The admin sees it with the report on Review
      await adminPage.goto("/admin/review");
      const card = adminPage.getByRole("article").filter({ hasText: note });
      await expect(card).toBeVisible({ timeout: 30_000 });
      await expect(card).toContainText("also blocked the writer");
      await expect(card).toContainText("no longer see each other");

      // On their Blocked list (which passes the axe scan); unblock, and the post is back
      await scan(page, "/blocked");
      await page.getByRole("button", { name: `Unblock ${bName}` }).click();
      await expect(page.getByRole("status").filter({ hasText: "Unblocked." })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("button", { name: `Unblock ${bName}` })).toHaveCount(0);
      await page.goto("/community");
      await expect(page.getByText(text)).toBeVisible({ timeout: 30_000 });

      // Review still shows that the report came with a block (kept on the report), now unblocked
      await adminPage.goto("/admin/review");
      await expect(adminPage.getByRole("article").filter({ hasText: note })).toContainText("has since unblocked", {
        timeout: 30_000,
      });

      // A block works both ways: when B blocks A, A no longer sees B's posts
      await db().from("blocks").insert({ blocker_id: b, blocked_id: a });
      await page.goto("/community");
      await expect(page.locator("article").filter({ hasText: /Welcome to Community!/ })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText(text)).toHaveCount(0);
    } finally {
      await clearBlocks();
      await db().from("reports").delete().eq("note", note);
      await db().from("posts").delete().eq("body", text);
      await page.context().close();
      await adminPage.context().close();
    }
  });
});

/**
 * Profiles: a student opens their mentor's profile from their home page,
 * a mentor opens their student's profile, both pass the axe scan, the student's last name shows
 * only as an initial to the mentor, and nobody can open a profile they aren't connected to.
 * The safety filter stops contact details in a bio.
 */
test.describe("Profiles", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const mentor = ACCOUNTS.find((a) => a.role === "mentor")!;

  /**
   * LinkedIn links: Riley Mentor adds theirs on My Profile (a page that isn't
   * LinkedIn is refused), and Test Student A sees it on Riley's profile. A student's own link needs
   * "I'm 16 or older" ticked (Dec 14). Both links are removed at the end. Computer size only.
   */
  test("a mentor adds their LinkedIn link, and a student sees it on their profile", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    const reason = skipReason(mentor) ?? skipReason(student);
    test.skip(reason !== null, reason ?? "");
    const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: riley } = await db.from("profiles").select("id").ilike("email", mentor.email!).single();
    const mentorPage = await (await browser.newContext({ storageState: authFile("mentor") })).newPage();
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    try {
      await mentorPage.goto("/profile");
      const box = mentorPage.getByLabel("LinkedIn profile");
      await expect(box).toBeVisible({ timeout: 30_000 });
      await expect(mentorPage.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      await box.fill("https://example.com/in/riley");
      await mentorPage.getByRole("button", { name: /^Save/ }).click();
      await expect(mentorPage.getByText(/LinkedIn: please paste your profile/)).toBeVisible({ timeout: 30_000 });
      await box.fill("linkedin.com/in/riley-mentor-demo");
      await mentorPage.getByRole("button", { name: /^Save/ }).click();
      await expect(mentorPage.getByText("Saved! Your profile is up to date.")).toBeVisible({ timeout: 30_000 });

      await studentPage.goto(`/people/${riley!.id}`);
      await expect(studentPage.getByRole("link", { name: /LinkedIn profile/ })).toHaveAttribute(
        "href",
        "https://www.linkedin.com/in/riley-mentor-demo",
        { timeout: 30_000 },
      );
      await scan(studentPage, `/people/${riley!.id}`);
      // Dec 14: a student can add theirs too, but only after ticking "I'm 16 or older"
      await studentPage.goto("/profile");
      const linkedInField = studentPage.getByLabel("LinkedIn profile");
      await expect(linkedInField).toBeVisible({ timeout: 30_000 });
      await expect(studentPage.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      await linkedInField.fill("linkedin.com/in/ana-demo-test");
      await studentPage.getByRole("button", { name: /^Save/ }).click();
      await expect(studentPage.getByText(/Please tick .I.m 16 or older. to show your LinkedIn link/)).toBeVisible({ timeout: 30_000 });
      // Ticked: saved, and their mentor sees it on their profile
      await studentPage.getByLabel("LinkedIn profile").fill("linkedin.com/in/ana-demo-test");
      await studentPage.getByLabel(/I.m 16 or older/).check();
      await studentPage.getByRole("button", { name: /^Save/ }).click();
      await expect(studentPage.getByText("Saved! Your profile is up to date.")).toBeVisible({ timeout: 30_000 });
      const { data: ana } = await db.from("profiles").select("id").ilike("email", exactEmail(student.email!)).single();
      await mentorPage.goto(`/people/${ana!.id}`);
      await expect(mentorPage.getByRole("link", { name: /LinkedIn profile/ })).toHaveAttribute(
        "href",
        "https://www.linkedin.com/in/ana-demo-test",
        { timeout: 30_000 },
      );
      // Without the tick the database hides it, whatever is saved
      await db.from("profiles").update({ linkedin_age_ok: false }).eq("id", ana!.id);
      await mentorPage.reload();
      await expect(mentorPage.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 30_000 });
      await expect(mentorPage.getByRole("link", { name: /LinkedIn profile/ })).toHaveCount(0);
    } finally {
      await db.from("profiles").update({ linkedin_url: null }).eq("id", riley!.id);
      await db.from("profiles").update({ linkedin_url: null, linkedin_age_ok: false }).ilike("email", exactEmail(student.email!));
      await mentorPage.context().close();
      await studentPage.context().close();
    }
  });

  test.describe("as a student", () => {
    const reason = skipReason(student);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("student") });

    test("opens their mentor's profile from their home page", async ({ page }) => {
      await page.goto("/student");
      const link = page.locator('a[href^="/people/"]').first();
      await expect(link).toBeVisible({ timeout: 30_000 });
      const href = (await link.getAttribute("href"))!;
      await scan(page, href);
      // The role label (CSS shows it in capitals): their kind of mentor if an admin set it
      await expect(page.getByText(/^(mentor|Industry Mentor|College Mentor)$/)).toBeVisible();
    });

    // The page streams (Cache Components), so the status is already 200 when the database
    // says no. What matters is that they see "not found" and no profile.
    test("can't open a profile they aren't connected to", async ({ page }) => {
      await page.goto("/people/00000000-0000-0000-0000-000000000000");
      await expect(page.getByText("This page could not be found.")).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("heading", { level: 1, name: /could not be found|404/ })).toHaveCount(1);
    });

    /**
     * Opens My profile, fills in some fields and presses Save. Waits until the app has
     * started up in the browser first: typing sooner can add the text in front of what's
     * already there instead of replacing it (that happened on Nov 15 and saved the text).
     */
    async function saveProfileWith(page: Page, fields: Record<string, string>) {
      await page.goto("/profile");
      await expect(page.getByText("Loading…")).toHaveCount(0, { timeout: 30_000 });
      await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      for (const [label, value] of Object.entries(fields)) {
        // Typed the way a person would: select what's there, delete it, type key by key
        const box = page.getByLabel(label);
        await box.click();
        await box.press("ControlOrMeta+a");
        await box.press("Delete");
        await expect(box).toHaveValue("");
        await box.pressSequentially(value);
        await expect(box).toHaveValue(value);
      }
      await page.getByRole("button", { name: "Save my profile" }).click();
    }

    // The avatar choices are on their own page, opened from the pen on their picture
    test("opens their avatar builder on its own page, from the pen on their picture", async ({ page }) => {
      await page.goto("/profile");
      await expect(page.getByRole("heading", { level: 2, name: "About You" })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText("Hair and Head Coverings")).toHaveCount(0);
      await page.getByRole("link", { name: "Edit my avatar" }).click();
      await expect(page).toHaveURL(/\/profile\/avatar$/, { timeout: 30_000 });
      await expect(page.getByRole("heading", { level: 1, name: "Edit My Avatar" })).toBeVisible();
      await expect(page.getByText("Hair and Head Coverings")).toBeVisible();
      await expect(page.getByRole("button", { name: "Save my avatar" })).toBeVisible();
    });

    // Each of these is refused, so the demo profile is never changed
    test("the safety filter blocks a phone number in their bio", async ({ page }) => {
      await saveProfileWith(page, { Bio: "Text me at 555 555 0123" });
      await expect(page.getByText(/Phone numbers can't be shared here/)).toBeVisible();
      await expect(page.getByText("Saved!")).toHaveCount(0);
    });

    // Automatic moderation: disguised spellings, and patterns across fields
    test("automatic moderation catches a disguised swear word in their bio", async ({ page }) => {
      await saveProfileWith(page, { Bio: "my project is s.h.1.t" });
      await expect(page.getByText(/Bio: Please choose different words/)).toBeVisible();
      await expect(page.getByText("Saved!")).toHaveCount(0);
    });

    test("automatic moderation catches a phone number split across fields", async ({ page }) => {
      await saveProfileWith(page, { Bio: "call 555", Interests: "555", "Ask me about…": "0123" });
      await expect(page.getByText(/Ask me about: A staff member would need to check this/)).toBeVisible();
      await expect(page.getByText("Saved!")).toHaveCount(0);
    });
  });

  test.describe("as a mentor", () => {
    const reason = skipReason(mentor);
    test.skip(reason !== null, reason ?? "");
    if (reason === null) test.use({ storageState: authFile("mentor") });

    test("sees their student's full name (Dec 11)", async ({ page }) => {
      await page.goto("/mentor");
      const link = page.locator('a[href^="/people/"]').first();
      await expect(link).toBeVisible({ timeout: 30_000 });
      await expect(link).not.toHaveText(/ \S\.$/); // not "Test Student A D." any more
      await scan(page, (await link.getAttribute("href"))!);
    });
  });
});

/**
 * App feel on phones: every role gets a tab bar at the bottom at phone size
 * (not on computers). Home, Community and Messages come first for everyone; parents also
 * get My Child (or My Children), admins get Review (decided Nov 12). The app can be installed.
 */
test.describe("Tab bar", () => {
  for (const account of ACCOUNTS) {
    const label = account.role === "instructor" ? "facilitator" : account.role;

    test.describe(`as ${label}`, () => {
      const reason = skipReason(account);
      test.skip(reason !== null, reason ?? "");
      if (reason === null) test.use({ storageState: authFile(account.role) });

      test("shows the right tabs at phone size only", async ({ page }, testInfo) => {
        const home = TABS[account.role][0].href;
        await page.goto(home);
        await expect(page.getByText("Loading…")).toHaveCount(0, { timeout: 30_000 });
        const tabs = page.getByRole("navigation", { name: "Tabs" });

        if (testInfo.project.name !== "phone") {
          await expect(tabs).toBeHidden();
          return;
        }
        await expect(tabs).toBeVisible();

        // The same tabs as TABS in src/lib/nav.ts, in order ("My Child" may say "My Children")
        // Review may carry a count badge when reports are waiting ("3" and, for screen readers, " (3 to review)")
        // Community may carry the new-post count when another test has just posted
        const names = TABS[account.role].map((t) =>
          t.label === "My Child"
            ? /^My Child(ren)?$/
            : t.label === "Review"
              ? /^(\d+|9\+)?Review(\s*\(\d+ to review(, \d+ about safety)?\))?$/
              : t.label === "Community"
                ? /^(\d+|9\+)?Community(\s*\(\d+\+? new posts?\))?$/
                : t.label,
        );
        await expect(tabs.getByRole("link")).toHaveText(names);
        await expect(tabs.getByRole("link", { name: "Profile" })).toHaveCount(0); // it's in the avatar menu

        // The tab you're on is marked, and moving to another tab moves the mark
        await expect(tabs.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
        // Wait until the app has started up in the browser before tapping, like a real person
        // would. Tapping sooner (on slow computers, like GitHub's) can catch the page half
        // started. The automatic logout timer marks its hidden dialog once the app is running.
        await expect(page.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
        await tabs.getByRole("link", { name: "Messages" }).click();
        await expect(page).toHaveURL(/\/messages$/);
        // The dev server can be slow to build a page the first time, like the other checks here
        await expect(page.getByText("Loading…")).toHaveCount(0, { timeout: 30_000 });
        await expect(tabs.getByRole("link", { name: "Messages" })).toHaveAttribute("aria-current", "page", {
          timeout: 30_000,
        });
        await expect(tabs.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current", "page");
      });
    });
  }
});

test("the app can be installed: manifest and icons load", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest.short_name).toBe("Bright Path");
  expect(manifest.display).toBe("standalone");
  expect(manifest.theme_color).toBe("#4338CA");
  for (const path of [...manifest.icons.map((i: { src: string }) => i.src), "/apple-icon.png", "/icon.png"]) {
    expect((await request.get(path)).ok(), `${path} should load`).toBe(true);
  }
});

/**
 * Community rules on first login. A temporary demo student (deleted at the end), so
 * no other test's account is touched: until they agree, every page sends them to the rules; "I
 * agree" records it and takes their home; the rules stay in their account menu afterwards.
 */
test.describe("Community rules", () => {
  test("a new login sees the rules first, agrees, and can read them again later", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.skip(!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY, "Needs the Supabase secret key");
    const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const email = `delivered+rulestest${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 6)}@messagebird.dev`;
    const { data: created, error } = await db.auth.admin.createUser({ email, email_confirm: true });
    expect(error).toBeNull();
    const userId = created.user!.id;
    const { data: profile, error: profileError } = await db
      .from("profiles")
      .insert({ user_id: userId, role: "student", first_name: "Rules", last_name: "Test", email, is_demo: true })
      .select("id")
      .single();
    expect(profileError).toBeNull();

    const page = await (await browser.newContext()).newPage();
    try {
      // They log in with a one-time link and land on the welcome (step 1: Our
      // Promises), not their home page
      await page.goto("/login");
      const { data: link } = await db.auth.admin.generateLink({ type: "magiclink", email });
      await page.goto(`/auth/confirm?token_hash=${encodeURIComponent(link.properties!.hashed_token)}&type=email&next=/account`);
      await expect(page).toHaveURL(/\/welcome(\?|$)/, { timeout: 30_000 });
      await expect(page.getByText("Step 1 of 2")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1, name: "Our Promises" })).toBeVisible();

      // Any other page sends them back until they agree, remembering where they were going
      for (const path of ["/student", "/messages", "/community"]) {
        await page.goto(path);
        await expect(page).toHaveURL(new RegExp(`/welcome\\?next=${encodeURIComponent(path)}$`), { timeout: 30_000 });
      }

      // Step 1 passes the axe scan (once it has loaded); "Next" goes to step 2, the rules (which
      // pass it too)
      await expect(page.getByRole("heading", { level: 1, name: "Our Promises" })).toBeVisible({ timeout: 30_000 });
      let results = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
      await page.getByRole("link", { name: "Next: Our Community Rules" }).click();
      await expect(page).toHaveURL(/\/rules\?next=%2Fcommunity$/, { timeout: 30_000 });
      await expect(page.getByText("Step 2 of 2")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1, name: "Our Community Rules" })).toBeVisible();
      results = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);

      // "I agree" needs "I've read the community rules" ticked first. The browser won't send the
      // form without it: they stay on the rules and nothing is saved.
      const rulesUrl = page.url();
      await page.getByRole("button", { name: "I agree" }).click();
      await expect(page).toHaveURL(rulesUrl);
      const unsaved = async () =>
        (await db.from("profiles").select("rules_version").eq("id", profile!.id).single()).data!.rules_version;
      expect(await unsaved()).toBeNull();

      // The server checks it too: sent without the browser's check, it's refused with a message
      await page.locator("form:has(button:text-is('I agree'))").evaluate((f) => ((f as HTMLFormElement).noValidate = true));
      await page.getByRole("button", { name: "I agree" }).click();
      await expect(page.getByRole("alert").filter({ hasText: /Please tick/ })).toBeVisible({ timeout: 30_000 });
      await expect(page).toHaveURL(/\/rules\?problem=read&next=%2Fcommunity$/);
      expect(await unsaved()).toBeNull();

      await page.getByRole("checkbox", { name: /read the community rules/ }).check();

      // "I agree": recorded with the current version, and they go on to the page they were
      // opening (Community)
      await page.getByRole("button", { name: "I agree" }).click();
      await expect(page).toHaveURL(/\/community$/, { timeout: 30_000 });
      const { data: saved } = await db.from("profiles").select("rules_version, rules_accepted_at").eq("id", profile!.id).single();
      expect(saved!.rules_version).toBe(RULES_VERSION);
      expect(saved!.rules_accepted_at).not.toBeNull();

      // Now other pages open normally, and the rules are in the account menu to read again
      await page.goto("/messages");
      await expect(page).toHaveURL(/\/messages$/);
      await page.getByRole("button", { name: /Account menu/ }).click();
      await page.getByRole("link", { name: "Community rules" }).click();
      await expect(page).toHaveURL(/\/rules$/);
      await expect(page.getByText(/You agreed to these rules on/)).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("button", { name: "I agree" })).toHaveCount(0);
    } finally {
      await page.context().close();
      // Always remove the temporary login, even if making their profile failed
      if (profile) await db.from("profiles").delete().eq("id", profile.id);
      await db.auth.admin.deleteUser(userId);
    }
  });
});

/**
 * Notification Settings: a student's new-message alerts start off; they
 * turns them on and saves, and the page shows them on. Parents see no new-message alerts. The demo
 * student's setting is put back to "not chosen" at the end.
 */
test.describe("Notification settings", () => {
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const parent = ACCOUNTS.find((a) => a.role === "parent")!;
  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("a student turns new-message alerts on; parents don't have them", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    const reason = skipReason(student) ?? skipReason(parent);
    test.skip(reason !== null, reason ?? "");
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    const parentPage = await (await browser.newContext({ storageState: authFile("parent") })).newPage();
    try {
      await db().from("profiles").update({ message_alerts: null }).ilike("email", student.email!);
      await studentPage.goto("/student");
      await studentPage.getByRole("button", { name: "Account menu" }).click();
      await studentPage.getByRole("link", { name: "Notification settings" }).click();
      await expect(studentPage).toHaveURL(/\/settings$/, { timeout: 30_000 });
      await expect(studentPage.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      const alerts = studentPage.getByLabel("New-message alerts");
      await expect(alerts).not.toBeChecked(); // off until they turn them on
      // Quiet hours for students: nights, school hours and Bright Path Saturdays
      await expect(studentPage.getByText(/No alerts at night \(7 pm to 7 am, or 9 pm to 7 am on Friday and Saturday nights\), from 7 am to 3 pm on weekdays/)).toBeVisible();
      await alerts.check();
      await studentPage.getByRole("button", { name: "Save my settings" }).click();
      await expect(studentPage.getByText("Saved! Your notification settings are up to date.")).toBeVisible({ timeout: 30_000 });
      await studentPage.reload();
      await expect(studentPage.getByLabel("New-message alerts")).toBeChecked({ timeout: 30_000 });

      await scan(parentPage, "/settings");
      await expect(parentPage.getByLabel("Emails from the Bright Path team")).toBeVisible();
      await expect(parentPage.getByLabel("New-message alerts")).toHaveCount(0);
      // Parents get no new-message alerts
      await expect(parentPage.getByText("Parents don't get new-message alerts.", { exact: false })).toBeVisible();
    } finally {
      await db().from("profiles").update({ message_alerts: null }).ilike("email", student.email!);
      await studentPage.context().close();
      await parentPage.context().close();
    }
  });
});

/**
 * Morning peer groups (Dec 16): an admin's Peer Groups page lists a group with its peer leader and
 * students; the peer leader (Test Student A, made one for this test) sees it as a "Peer Group" card on
 * My Groups (not a menu item, Dec 16), opens its page (its students and their check-ins), ticks
 * one that stays ticked, has the group's chat in Messages and their huddles on the Schedule. The group
 * is deleted and their tag put back at the end. Computer size only.
 */
test.describe("Peer groups", () => {
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("a peer leader sees their group, ticks a check-in and has the group chat", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(150_000);
    for (const who of [admin, student]) {
      const reason = skipReason(who);
      test.skip(reason !== null, reason ?? "");
    }
    const { data: me } = await db().from("profiles").select("id, is_peer_leader").ilike("email", exactEmail(student.email!)).single();
    // Their own peer group if an admin made one for the demo ("Morning Group A"): used
    // as it is, with only the test's own tick taken back. Otherwise a test group, deleted at the end.
    const { data: memberships } = await db()
      .from("enrollments")
      .select("class_id, classes!inner(kind, name, leader_id)")
      .eq("student_id", me!.id)
      .eq("classes.kind", "peer")
      .limit(1);
    type Membership = { class_id: string; classes: { name: string; leader_id: string | null } };
    const existing = (memberships?.[0] as unknown as Membership | undefined) ?? null;
    let groupId: string;
    let name: string;
    let leads: boolean;
    if (existing) {
      groupId = existing.class_id;
      name = existing.classes.name;
      leads = existing.classes.leader_id === me!.id && me!.is_peer_leader;
    } else {
      // Another demo student who isn't in a peer group yet
      const { data: others } = await db().from("profiles").select("id").eq("role", "student").eq("is_demo", true).neq("id", me!.id);
      const { data: inPeer } = await db().from("enrollments").select("student_id, classes!inner(kind)").eq("classes.kind", "peer");
      const taken = new Set((inPeer ?? []).map((r) => r.student_id as string));
      const mate = (others ?? []).find((o) => !taken.has(o.id as string));
      test.skip(!mate, "No free demo students for a peer group right now");
      name = `Peer test ${Array.from({ length: 6 }, () => "abcdefghjkmnpqrstuvwxyz"[Math.floor(Math.random() * 23)]).join("")}`;
      await db().from("profiles").update({ is_peer_leader: true }).eq("id", me!.id);
      const { data: group } = await db().from("classes").insert({ name, kind: "peer", leader_id: me!.id }).select("id").single();
      groupId = group!.id as string;
      await db().from("enrollments").insert([
        { class_id: groupId, student_id: me!.id },
        { class_id: groupId, student_id: mate!.id },
      ]);
      leads = true;
    }

    let tickStudent: string | null = null;
    let tickDay: string | null = null;
    let tickedBefore = false;
    const adminPage = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    try {
      // The admin's Peer Groups page lists it with its students (scanned)
      await scan(adminPage, "/admin/peer-groups");
      const card = adminPage.getByRole("listitem").filter({ has: adminPage.getByRole("heading", { name }) });
      await expect(card.getByRole("list", { name: `Students in ${name}` }).getByRole("listitem").first()).toBeVisible({ timeout: 30_000 });

      // A "Peer Group" card on their My Groups (scanned), no menu item of its own
      await scan(studentPage, "/my-programs");
      const peerCard = studentPage.getByRole("listitem").filter({ hasText: "Peer Group" }).filter({ has: studentPage.getByRole("link", { name }) });
      await expect(peerCard).toBeVisible({ timeout: 30_000 });
      await expect(studentPage.getByRole("link", { name: "My Peer Group" })).toHaveCount(0);
      // Its page (scanned): its students, and for its peer leader a check-in that stays ticked
      await scan(studentPage, `/my-programs/${groupId}`);
      await expect(studentPage.getByRole("heading", { name, level: 1 })).toBeVisible({ timeout: 30_000 });
      if (leads) {
        // One student's tick for the next Saturday: saved (checked in the database), still there after
        // a reload, and put back the way it was at the end (only their row, code review)
        const row = studentPage.locator("[data-student]").first();
        await expect(row).toBeVisible({ timeout: 30_000 });
        tickStudent = (await row.getAttribute("data-student"))!;
        const box = row.getByRole("checkbox");
        const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
        const { data: days } = await db().from("program_days").select("day, theme, session_name, skill, spotlight, good_to_know").gte("day", today).order("day");
        tickDay = (days ?? []).find(
          (d) => new Date(`${d.day as string}T12:00:00Z`).getUTCDay() === 6 && (d.theme || d.session_name || d.skill || d.spotlight || d.good_to_know),
        )?.day as string;
        expect(tickDay).toBeTruthy();
        const saved = async (): Promise<number> => {
          const { data } = await db().from("peer_checkins").select("student_id").eq("class_id", groupId).eq("student_id", tickStudent!).eq("saturday", tickDay!);
          return (data ?? []).length;
        };
        tickedBefore = (await saved()) > 0;
        if (tickedBefore) {
          await box.uncheck();
          await expect.poll(saved, { timeout: 30_000 }).toBe(0);
        }
        await box.check();
        await expect.poll(saved, { timeout: 30_000 }).toBe(1);
        await studentPage.reload();
        await expect(studentPage.locator(`[data-student="${tickStudent}"]`).getByRole("checkbox")).toBeChecked({ timeout: 30_000 });
      }

      // The group's chat is in Messages (its page scanned, worded for a peer group); their huddles are on the Schedule
      await studentPage.goto("/messages");
      await expect(studentPage.getByRole("link", { name: new RegExp(name) }).first()).toBeVisible({ timeout: 30_000 });
      await scan(studentPage, `/messages/group/${groupId}`);
      await expect(studentPage.getByText("Everyone in this group can read it, and so can Bright Path staff.")).toBeVisible({ timeout: 30_000 });
      if (leads) {
        await studentPage.goto("/schedule");
        await expect(studentPage.getByRole("heading", { name: "Huddles" })).toBeVisible({ timeout: 30_000 });
      }
    } finally {
      if (existing) {
        // Only that student's tick goes back the way it was; the demo group stays as it was set up
        if (tickStudent && tickDay && !tickedBefore) {
          await db().from("peer_checkins").delete().eq("class_id", groupId).eq("student_id", tickStudent).eq("saturday", tickDay);
        }
      } else {
        await db().from("classes").delete().eq("id", groupId);
        await db().from("profiles").update({ is_peer_leader: me!.is_peer_leader }).eq("id", me!.id);
      }
      await adminPage.context().close();
      await studentPage.context().close();
    }
  });
});

test.describe("Career groups", () => {
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("an admin makes a career group, adds a student, and taking them off asks first", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(150_000);
    for (const who of [admin, student]) {
      const reason = skipReason(who);
      test.skip(reason !== null, reason ?? "");
    }
    const { data: me } = await db().from("profiles").select("id").ilike("email", exactEmail(student.email!)).single();
    // Any test group a stopped run left behind (empty, named "Group test ..."), so it doesn't show on demo pages
    const { data: stale } = await db().from("classes").select("id").eq("kind", "career").like("name", "Group test %");
    for (const g of stale ?? []) {
      await db().from("enrollments").delete().eq("class_id", g.id);
      await db().from("classes").delete().eq("id", g.id);
    }
    const name = `Group test ${Array.from({ length: 6 }, () => "abcdefghjkmnpqrstuvwxyz"[Math.floor(Math.random() * 23)]).join("")}`;
    const page = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    try {
      await scan(page, "/admin/groups");
      // Make it: name, grade and career field
      const make = page.getByRole("region", { name: "Make a Career Group" });
      await make.getByLabel("Group name", { exact: true }).fill(name);
      await make.getByLabel("Grade", { exact: true }).selectOption("11-12");
      await make.getByLabel("Career field", { exact: true }).selectOption("healthcare");
      await make.getByRole("button", { name: "Make the Group" }).click();
      await expect(make.getByRole("status")).toContainText(name, { timeout: 30_000 });
      const { data: made } = await db().from("classes").select("id, kind, tier, cluster").eq("name", name).single();
      expect(made).toMatchObject({ kind: "career", tier: "11-12", cluster: "healthcare" });

      // Add the demo student
      const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name }) });
      await expect(card).toBeVisible({ timeout: 30_000 });
      await card.getByLabel(`Add a student to ${name}`, { exact: true }).selectOption(me!.id as string);
      await card.getByRole("button", { name: /^Add to the Group\s*:\s*Add a student,/ }).click();
      const people = card.getByRole("list", { name: `People in ${name}` });
      await expect(people.getByRole("listitem")).toHaveCount(1, { timeout: 30_000 });
      await scan(page, "/admin/groups");

      // Take Off asks first: Cancel leaves them in the group, Yes takes them off
      await people.getByRole("button", { name: /^Take Off/ }).click();
      const asking = people.getByRole("group", { name: /^Take .+ off this group\?$/ });
      await expect(asking).toBeVisible();
      await asking.getByRole("button", { name: "Cancel" }).click();
      await expect(asking).toHaveCount(0);
      await expect(people.getByRole("listitem")).toHaveCount(1);
      await people.getByRole("button", { name: /^Take Off/ }).click();
      await people.getByRole("button", { name: /^Yes, Take Off/ }).click();
      await expect(card.getByRole("list", { name: `People in ${name}` })).toHaveCount(0, { timeout: 30_000 });
      const { data: left } = await db().from("enrollments").select("student_id").eq("class_id", made!.id).eq("student_id", me!.id);
      expect(left ?? []).toHaveLength(0);
    } finally {
      // The test's own group, and anything in it, goes again
      const { data: mine } = await db().from("classes").select("id").eq("name", name);
      for (const g of mine ?? []) {
        await db().from("enrollments").delete().eq("class_id", g.id);
        await db().from("classes").delete().eq("id", g.id);
      }
      await page.context().close();
    }
  });
});

/**
 * Project teams (the Capstone Challenge): the demo Team
 * Northside Library (Homework Helper App, client Northside Library, Build). Test Student A (Ana, the
 * Project Manager) sees it as a "Project Team" card on My Groups, its page shows the brief, their
 * role and the Capstone Challenge milestones, and on the project's steps a step for another role
 * (the Builder's) has no checkbox for them. The admin's Project Teams page lists the team. Computer
 * size only.
 */
test.describe("Project teams", () => {
  const admin = ACCOUNTS.find((a) => a.role === "admin")!;
  const student = ACCOUNTS.find((a) => a.role === "student")!;
  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("a student sees their team, their role and only their role's steps to tick", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(120_000);
    for (const who of [admin, student]) {
      const reason = skipReason(who);
      test.skip(reason !== null, reason ?? "");
    }
    const { data: team } = await db().from("classes").select("id").eq("kind", "team").eq("name", "Team Lantern").maybeSingle();
    test.skip(!team, "The demo Team Lantern isn't there");
    const { data: project } = await db().from("projects").select("id").eq("class_id", team!.id).single();
    const { data: me } = await db().from("profiles").select("id").ilike("email", exactEmail(student.email!)).single();
    const { data: mine } = await db().from("enrollments").select("team_role").eq("class_id", team!.id).eq("student_id", me!.id).maybeSingle();
    test.skip(mine?.team_role !== "project_manager", "Test Student A isn't Team Lantern's Project Manager right now");
    // The Builder's step, set here so the test doesn't depend on other tests (or an older test
    // run) leaving the demo roles as they were; put back at the end
    const { data: builderStep } = await db().from("project_steps").select("id, role").eq("project_id", project!.id).eq("title", "Build the first page").single();
    await db().from("project_steps").update({ role: "builder" }).eq("id", builderStep!.id);

    const adminPage = await (await browser.newContext({ storageState: authFile("admin") })).newPage();
    const studentPage = await (await browser.newContext({ storageState: authFile("student") })).newPage();
    try {
      // The admin's Project Teams page lists it with its students and their roles (scanned)
      await scan(adminPage, "/admin/teams");
      await expect(adminPage.getByRole("list", { name: "Students on Team Lantern" })).toContainText("Project Manager", { timeout: 30_000 });
      // "Take Off" asks first (Dec 18); Cancel leaves them on the team
      const students = adminPage.getByRole("list", { name: "Students on Team Lantern" });
      await expect(adminPage.locator('dialog[data-timer="on"]')).toBeAttached({ timeout: 30_000 });
      await students.getByRole("button", { name: /^Take Off/ }).first().click();
      const question = adminPage.getByRole("group", { name: /^Take .+ off this team\?$/ });
      await expect(question).toBeVisible();
      await question.getByRole("button", { name: "Cancel" }).click();
      await expect(question).toHaveCount(0);
      await expect(students.getByRole("listitem")).toHaveCount(4);

      // A "Project Team" card on their My Groups
      await studentPage.goto("/my-programs");
      const card = studentPage
        .getByRole("listitem")
        .filter({ hasText: "Project Team" })
        .filter({ has: studentPage.getByRole("link", { name: "Team Lantern" }) });
      await expect(card).toContainText("Homework Helper App", { timeout: 30_000 });

      // The team's page (scanned): the brief, their role and the Capstone Challenge
      await scan(studentPage, `/my-programs/${team!.id}`);
      await expect(studentPage.getByText("Your role:")).toContainText("Project Manager");
      await expect(studentPage.getByRole("region", { name: "Capstone Challenge" })).toContainText("Research check-in");

      // The project's steps: the Builder's step is tagged and isn't theirs to tick
      await studentPage.goto(`/projects/${project!.id}`);
      const steps = studentPage.getByRole("region", { name: "Steps" });
      await expect(steps.getByText("For the Builder")).toBeVisible({ timeout: 30_000 });
      await expect(steps.getByRole("checkbox", { name: /Build the first page/ })).toHaveCount(0);
      await expect(steps.getByRole("checkbox", { name: /Choose the problem to solve/ })).toBeVisible();
    } finally {
      await db().from("project_steps").update({ role: builderStep!.role ?? "builder" }).eq("id", builderStep!.id);
      await adminPage.context().close();
      await studentPage.context().close();
    }
  });
});

/**
 * Projects belong to project teams (Dec 17: "the project team is the work unit"): a career
 * group's page has no project section, and its project page doesn't open. Computer size only.
 */
test.describe("Career groups have no project", () => {
  const facilitator = ACCOUNTS.find((a) => a.role === "instructor")!;
  const db = () =>
    createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  test("no Our Project section, and no project edit page", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "Runs at computer size only");
    test.setTimeout(90_000);
    const reason = skipReason(facilitator);
    test.skip(reason !== null, reason ?? "");
    const { data: group } = await db().from("classes").select("id").eq("name", "Tech Explorers").single();
    const page = await (await browser.newContext({ storageState: authFile("instructor") })).newPage();
    try {
      await page.goto(`/my-programs/${group!.id}`);
      await expect(page.getByRole("heading", { level: 1, name: "Tech Explorers" })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("region", { name: "Our Project" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: /^(Add|Edit) the project$/ })).toHaveCount(0);
      // (the page streams in, so "not found" shows the not-found page rather than a 404 status)
      await page.goto(`/my-programs/${group!.id}/project`);
      await expect(page.getByText("This page could not be found.")).toBeVisible({ timeout: 30_000 });
      await expect(page.getByLabel("Project name")).toHaveCount(0);
    } finally {
      await page.context().close();
    }
  });
});
