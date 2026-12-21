import { test, expect } from "@playwright/test";
import { hideContacts } from "../src/lib/text";

/**
 * hideContacts (decided Nov 23): facilitators see names only, so a send error from Bird that
 * quotes an email address or phone number is shown without it. Runs without a browser.
 */
test.describe("hideContacts", () => {
  test("hides email addresses", () => {
    expect(hideContacts("invalid recipient delivered+x@messagebird.dev")).toBe("invalid recipient [contact]");
  });

  test("hides phone numbers in any common format", () => {
    expect(hideContacts("Error: +1 (555) 555-0100 is not valid")).toBe("Error: [contact] is not valid");
    expect(hideContacts("to 3055550100 failed")).toBe("to [contact] failed");
    expect(hideContacts("to 555.555.0100 failed")).toBe("to [contact] failed");
  });

  test("leaves dates, status codes and empty errors alone", () => {
    expect(hideContacts("status 422 at 2026-11-23")).toBe("status 422 at 2026-11-23");
    expect(hideContacts(null)).toBeNull();
  });
});
