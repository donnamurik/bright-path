import { test, expect } from "@playwright/test";
import { localToUtc, utcToLocal } from "../src/lib/local-dates";

/**
 * Eastern time for the admin Sessions page: dates and times typed in Eastern time are saved in UTC,
 * across the switch to and from daylight saving time. Runs without a browser.
 */
test.describe("Eastern time", () => {
  test("a Saturday in October (daylight saving: 4 hours behind UTC)", () => {
    expect(localToUtc("2026-10-03", "10:00")).toBe("2026-10-03T14:00:00.000Z");
  });

  test("a Saturday in January (standard time: 5 hours behind UTC)", () => {
    expect(localToUtc("2027-01-09", "10:00")).toBe("2027-01-09T15:00:00.000Z");
    expect(localToUtc("2027-01-09", "14:30")).toBe("2027-01-09T19:30:00.000Z");
  });

  test("the days around the clock changes", () => {
    expect(localToUtc("2027-03-13", "10:00")).toBe("2027-03-13T15:00:00.000Z"); // the day before clocks go forward
    expect(localToUtc("2027-03-14", "10:00")).toBe("2027-03-14T14:00:00.000Z");
    expect(localToUtc("2026-11-01", "10:00")).toBe("2026-11-01T15:00:00.000Z"); // clocks went back that night
  });

  test("refuses dates and times that don't exist", () => {
    expect(localToUtc("2027-02-30", "10:00")).toBeNull();
    expect(localToUtc("2027-01-09", "25:00")).toBeNull();
    expect(localToUtc("2027-03-14", "02:30")).toBeNull(); // skipped when clocks go forward
    expect(localToUtc("Jan 9", "10:00")).toBeNull();
    expect(localToUtc("0027-01-09", "10:00")).toBeNull(); // would otherwise be read as 1927
  });

  test("shows a saved moment as the local date and time", () => {
    expect(utcToLocal("2027-01-09T15:00:00.000Z")).toEqual({ date: "2027-01-09", time: "10:00" });
    expect(utcToLocal("2026-10-03T18:30:00.000Z")).toEqual({ date: "2026-10-03", time: "14:30" });
  });
});
