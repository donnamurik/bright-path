import { test, expect } from "@playwright/test";
import { calendarFile } from "../src/lib/ics";
import type { ScheduleItem } from "../src/lib/schedule";

/**
 * "Add to calendar": the calendar file that Google Calendar, Apple Calendar and
 * Outlook open. Runs without a browser.
 */
const session: ScheduleItem = {
  id: "11111111-2222-3333-4444-555555555555",
  groupId: "66666666-7777-8888-9999-000000000000",
  groupName: "Coding Club",
  startsAt: "2026-11-28T15:00:00.000Z",
  endsAt: "2026-11-28T19:30:00.000Z",
  kind: "visit",
  location: "A local tech company, Springfield; IL",
  notes: "Wear comfortable shoes.\nBring water.",
  facilitators: [],
  day: null,
};

test.describe("calendar file", () => {
  const file = calendarFile([session], new Date("2026-11-23T12:00:00.000Z"));

  test("is a calendar with one event, in UTC", () => {
    expect(file.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(file.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(file).toContain("BEGIN:VEVENT");
    expect(file).toContain("DTSTART:20261128T150000Z");
    expect(file).toContain("DTEND:20261128T193000Z");
    expect(file).toContain("DTSTAMP:20261123T120000Z");
    expect(file).toContain("UID:11111111-2222-3333-4444-555555555555@brightpath.example.org");
  });

  test("names the group and the kind of day, and escapes commas, semicolons and line breaks", () => {
    expect(file).toContain("SUMMARY:Bright Path: Coding Club (Site visit)");
    expect(file).toContain("LOCATION:A local tech company\\, Springfield\\; IL");
    expect(file.replace(/\r\n /g, "")).toContain("DESCRIPTION:This week: Wear comfortable shoes.\\nBring water.");
  });

  test("keeps every line to 75 bytes", () => {
    const long = calendarFile([{ ...session, notes: "A very long note. ".repeat(20) }]);
    for (const line of long.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });

  test("turns a lone carriage return into a line break too, and folds long lines with emoji", () => {
    const odd = calendarFile([{ ...session, notes: "Line one\rLine two " + "🌟".repeat(40) }]);
    expect(odd).not.toMatch(/[^\n]\r[^\n]/);
    expect(odd.replace(/\r\n /g, "")).toContain("This week: Line one\\nLine two");
    for (const line of odd.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });

  test("has no events when there are no sessions", () => {
    expect(calendarFile([])).not.toContain("BEGIN:VEVENT");
  });
});
