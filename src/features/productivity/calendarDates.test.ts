import { describe, expect, it } from "vitest";
import { formatCalendarRange, getCalendarDateRange, getCalendarDays, shiftCalendarDate } from "./calendarDates";

describe("calendar date ranges", () => {
  it("builds a complete Monday-first month grid across adjacent months", () => {
    const range = getCalendarDateRange("month", "2024-02-14");

    expect(range).toEqual({ start: "2024-01-29", end: "2024-03-03" });
    expect(getCalendarDays(range)).toHaveLength(35);
  });

  it("uses Monday through Sunday for week view", () => {
    expect(getCalendarDateRange("week", "2026-12-05"))
      .toEqual({ start: "2026-11-30", end: "2026-12-06" });
  });

  it("bounds agenda loading to thirty days and moves by the visible span", () => {
    expect(getCalendarDateRange("agenda", "2026-12-05"))
      .toEqual({ start: "2026-12-05", end: "2027-01-03" });
    expect(shiftCalendarDate("agenda", "2026-12-05", 1)).toBe("2027-01-04");
  });

  it("formats the current month and advances from month boundaries safely", () => {
    expect(formatCalendarRange("month", "2026-12-05", "en-US")).toBe("December 2026");
    expect(shiftCalendarDate("month", "2026-12-31", 1)).toBe("2027-01-01");
  });
});
