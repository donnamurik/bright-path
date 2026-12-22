import { test, expect } from "@playwright/test";
import { cleanLinkedIn, needsAgeTick, usesLinkedIn } from "../src/lib/profile-fields";

/** LinkedIn links on adults' profiles: only LinkedIn profile pages, tidied */
test.describe("LinkedIn links", () => {
  test("accepts a LinkedIn profile page, written a few ways, and tidies it", () => {
    expect(cleanLinkedIn("https://www.linkedin.com/in/riley-mentor")).toBe("https://www.linkedin.com/in/riley-mentor");
    expect(cleanLinkedIn("linkedin.com/in/riley-mentor/")).toBe("https://www.linkedin.com/in/riley-mentor");
    expect(cleanLinkedIn("http://es.linkedin.com/in/riley-mentor?trk=x")).toBe("https://www.linkedin.com/in/riley-mentor");
    // From the code review: the phone address and a language ending
    expect(cleanLinkedIn("https://m.linkedin.com/in/jane-doe")).toBe("https://www.linkedin.com/in/jane-doe");
    expect(cleanLinkedIn("https://www.linkedin.com/in/jane-doe/en")).toBe("https://www.linkedin.com/in/jane-doe");
  });

  test("refuses anything else", () => {
    for (const bad of ["https://example.com/in/riley", "https://www.linkedin.com/company/example-youth-org", "riley", "https://linkedin.com.evil.com/in/x", ""]) {
      expect(cleanLinkedIn(bad), bad).toBeNull();
    }
  });

  test("adults, and students who tick \"I'm 16 or older\" (Dec 14); never parents", () => {
    expect(usesLinkedIn("mentor")).toBe(true);
    expect(usesLinkedIn("instructor")).toBe(true);
    expect(usesLinkedIn("admin")).toBe(true);
    expect(usesLinkedIn("student")).toBe(true);
    expect(needsAgeTick("student")).toBe(true);
    expect(needsAgeTick("mentor")).toBe(false);
    expect(usesLinkedIn("parent")).toBe(false);
  });
});
