import { test, expect } from "@playwright/test";
import { isStaffEmail, staffGoogleAllowed } from "../src/lib/staff-google";

/**
 * Staff sign-in with Google: only existing admin and facilitator accounts
 * with an @example.org address. Everyone else uses the email link.
 */
test.describe("Staff sign-in with Google", () => {
  test("only example.org addresses count as staff email", () => {
    expect(isStaffEmail("staff@example.org")).toBe(true);
    expect(isStaffEmail("  Staff@Example.org ")).toBe(true);
    expect(isStaffEmail("someone@example.com")).toBe(false);
    expect(isStaffEmail("staff@example.org.example.com")).toBe(false);
    expect(isStaffEmail("staff@mail.example.org")).toBe(false);
    expect(isStaffEmail("example.org")).toBe(false);
    expect(isStaffEmail("@example.org")).toBe(false);
    expect(isStaffEmail("a@b@example.org")).toBe(false);
    expect(isStaffEmail(null)).toBe(false);
    expect(isStaffEmail(undefined)).toBe(false);
  });

  test("only existing admins and facilitators may come in", () => {
    const email = "staff@example.org";
    const hd = "example.org";
    expect(staffGoogleAllowed(email, "admin", hd)).toBe(true);
    expect(staffGoogleAllowed(email, "instructor", hd)).toBe(true);
    expect(staffGoogleAllowed(email, "mentor", hd)).toBe(false);
    expect(staffGoogleAllowed(email, "student", hd)).toBe(false);
    expect(staffGoogleAllowed(email, "parent", hd)).toBe(false);
    expect(staffGoogleAllowed(email, null, hd)).toBe(false); // no account: invitation only
    expect(staffGoogleAllowed("someone@example.com", "admin", hd)).toBe(false);
  });

  test("the Google account must belong to the example.org Workspace", () => {
    const email = "staff@example.org";
    // A personal Google account made with a work address has no Workspace ("hd")
    expect(staffGoogleAllowed(email, "admin", undefined)).toBe(false);
    expect(staffGoogleAllowed(email, "admin", "")).toBe(false);
    expect(staffGoogleAllowed(email, "admin", "example.com")).toBe(false);
    expect(staffGoogleAllowed(email, "admin", "Example.org")).toBe(true);
  });
});
