import { test, expect } from "@playwright/test";
import { isQuietHours, inSessionHours, localDate, quietFor } from "../src/lib/quiet-hours";
import { alertsOn } from "../src/lib/alert-rules";

/**
 * Quiet hours, the current choice until the program director confirms: nights 7 pm
 * to 7 am every day for everyone (9 pm on Friday and Saturday nights, Dec 11); school hours 7 am to 3 pm on weekdays and 10 am to 2:30 pm on
 * Bright Path Saturdays for students only (Dec 8), in Eastern time. The times below are written with Eastern time's offset in December
 * (-05:00) and January (-05:00).
 */
const local = (iso: string) => new Date(`${iso}-05:00`);

test.describe("Quiet hours", () => {
  test("weekdays: quiet at night and during school hours, open from 3 pm to 7 pm", () => {
    // Wednesday, December 2, 2026
    expect(isQuietHours(local("2026-12-02T06:59"))).toBe(true); // night
    expect(isQuietHours(local("2026-12-02T07:00"))).toBe(true); // school starts
    expect(isQuietHours(local("2026-12-02T14:59"))).toBe(true); // still school
    expect(isQuietHours(local("2026-12-02T15:00"))).toBe(false); // after school
    expect(isQuietHours(local("2026-12-02T18:59"))).toBe(false);
    expect(isQuietHours(local("2026-12-02T19:00"))).toBe(true); // night starts
    expect(isQuietHours(local("2026-12-02T23:30"))).toBe(true);
  });

  test("weekends that aren't Bright Path days: open from 7 am to 7 pm", () => {
    // Saturday, December 5, 2026 (no session)
    expect(isQuietHours(local("2026-12-05T06:59"))).toBe(true);
    expect(isQuietHours(local("2026-12-05T07:00"))).toBe(false);
    expect(isQuietHours(local("2026-12-05T12:00"))).toBe(false);
    // Saturday night starts at 9 pm (Dec 11)
    expect(isQuietHours(local("2026-12-05T20:59"))).toBe(false);
    expect(isQuietHours(local("2026-12-05T21:00"))).toBe(true);
    // Sunday, December 6, 2026: a school night again, so 7 pm
    expect(isQuietHours(local("2026-12-06T10:00"))).toBe(false);
    expect(isQuietHours(local("2026-12-06T19:00"))).toBe(true);
  });

  test("Friday and Saturday nights start at 9 pm, for students and adults (Dec 11)", () => {
    // Friday, December 4, 2026
    expect(isQuietHours(local("2026-12-04T19:30"))).toBe(false);
    expect(isQuietHours(local("2026-12-04T21:00"))).toBe(true);
    expect(isQuietHours(local("2026-12-04T20:00"), false, "adult")).toBe(false);
    expect(isQuietHours(local("2026-12-04T21:00"), false, "adult")).toBe(true);
    // Saturday morning is still quiet until 7 am
    expect(isQuietHours(local("2026-12-05T06:00"))).toBe(true);
    // Thursday night is a school night: 7 pm
    expect(isQuietHours(local("2026-12-03T19:30"))).toBe(true);
  });

  test("Bright Path Saturdays: also quiet from 10 am to 2:30 pm", () => {
    // Saturday, January 9, 2027 (Session 4)
    expect(isQuietHours(local("2027-01-09T09:59"), true)).toBe(false);
    expect(isQuietHours(local("2027-01-09T10:00"), true)).toBe(true); // session starts
    expect(isQuietHours(local("2027-01-09T14:29"), true)).toBe(true);
    expect(isQuietHours(local("2027-01-09T14:30"), true)).toBe(false); // session over
    expect(isQuietHours(local("2027-01-09T21:00"), true)).toBe(true); // night (9 pm on Saturdays)
    expect(inSessionHours(local("2027-01-09T12:00"))).toBe(true);
    expect(inSessionHours(local("2027-01-09T15:00"))).toBe(false);
    // Sessions are on Saturdays: a Sunday at noon is never session hours, even with details
    expect(inSessionHours(local("2027-01-10T12:00"))).toBe(false);
    expect(isQuietHours(local("2027-01-10T12:00"), true)).toBe(false);
  });

  // Dec 8: adults (parents, facilitators, mentors, admins) are quiet only at night
  test("students have the students' quiet hours; every other role, the adults'", () => {
    expect(quietFor("student")).toBe("student");
    for (const role of ["parent", "instructor", "mentor", "admin"]) expect(quietFor(role)).toBe("adult");
  });

  test("adults: quiet only from 7 pm to 7 am, not during school hours or Bright Path", () => {
    // Wednesday, December 2, 2026: school hours are quiet for students, not adults
    expect(isQuietHours(local("2026-12-02T10:00"), false, "student")).toBe(true);
    expect(isQuietHours(local("2026-12-02T10:00"), false, "adult")).toBe(false);
    // Saturday, January 9, 2027 (Session 4): a session is quiet for students, not adults
    expect(isQuietHours(local("2027-01-09T12:00"), true, "student")).toBe(true);
    expect(isQuietHours(local("2027-01-09T12:00"), true, "adult")).toBe(false);
    // Night is quiet for everyone
    expect(isQuietHours(local("2026-12-02T06:59"), false, "adult")).toBe(true);
    expect(isQuietHours(local("2026-12-02T19:00"), false, "adult")).toBe(true);
    expect(isQuietHours(local("2026-12-02T07:00"), false, "adult")).toBe(false);
  });

  test("uses Eastern time, wherever the server is", () => {
    // 11 pm UTC on a Wednesday is 6 pm in local time: open
    expect(isQuietHours(new Date("2026-12-02T23:00Z"))).toBe(false);
    // 1 am UTC on a Thursday is 8 pm Wednesday in local time: quiet
    expect(isQuietHours(new Date("2026-12-03T01:00Z"))).toBe(true);
    // The local date, for looking up program days: still Wednesday
    expect(localDate(new Date("2026-12-03T01:00Z"))).toBe("2026-12-02");
  });
});

/** New-message alerts: off for students and mentors until they turn them on, on for staff */
test.describe("New-message alert defaults", () => {
  test("each role's default, and their own choice wins", () => {
    expect(alertsOn("student", null)).toBe(false);
    expect(alertsOn("mentor", null)).toBe(false);
    expect(alertsOn("instructor", null)).toBe(true);
    expect(alertsOn("admin", null)).toBe(true);
    expect(alertsOn("student", true)).toBe(true);
    expect(alertsOn("instructor", false)).toBe(false);
  });

  test("parents are never alerted (they aren't in chats)", () => {
    expect(alertsOn("parent", null)).toBe(false);
    expect(alertsOn("parent", true)).toBe(false);
  });
});
