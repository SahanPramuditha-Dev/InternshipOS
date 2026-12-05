import { describe, expect, it } from "vitest";
import { buildCumulativeHoursData, getDashboardDateRange, getScheduledWorkdayProgress, resolveScheduledDayType, startOfWeek } from "./dashboardCalculations";

describe("dashboard date ranges", () => {
  it("keeps scheduled workday progress within the internship dates", () => {
    expect(getScheduledWorkdayProgress(
      "2026-12-07",
      "2026-12-11",
      "2026-12-09",
      [1, 2, 3, 4, 5]
    )).toEqual({ elapsed: 3, total: 5, percent: 60 });

    expect(getScheduledWorkdayProgress(
      "2026-12-07",
      "2026-12-11",
      "2026-12-14",
      [1, 2, 3, 4, 5]
    )).toEqual({ elapsed: 5, total: 5, percent: 100 });

    expect(getScheduledWorkdayProgress(
      "2026-12-07",
      "2026-12-11",
      "2026-12-06",
      [1, 2, 3, 4, 5]
    )).toEqual({ elapsed: 0, total: 5, percent: 0 });
  });

  it("uses exceptions and schedule snapshots consistently for today's day type", () => {
    expect(resolveScheduledDayType(
      "2026-12-05",
      { scheduledWeekdays: [1, 2, 3, 4, 5] },
      [],
      []
    )).toBe("nonWorkingDay");

    expect(resolveScheduledDayType(
      "2026-12-05",
      { scheduledWeekdays: [1, 2, 3, 4, 5] },
      [],
      [{ date: "2026-12-05", type: "specialWorkingDay" }]
    )).toBe("work");

    expect(resolveScheduledDayType(
      "2026-12-05",
      { scheduledWeekdays: [1, 2, 3, 4, 5] },
      [{ effectiveFrom: "2026-12-01", scheduledWeekdays: [1, 2, 3, 4, 5, 6], workingHoursPerDay: 8 }],
      []
    )).toBe("work");
  });
  it("uses Monday-based calendar weeks without local-time drift", () => {
    expect(startOfWeek("2026-12-06")).toBe("2026-11-30");
    expect(getDashboardDateRange("2026-12-06", "lastWeek", { start: "", end: "" }))
      .toEqual({ start: "2026-11-23", end: "2026-11-29" });
  });

  describe("cumulative working hours", () => {
    it("compares saved activity time with scheduled hours within internship dates", () => {
      const result = buildCumulativeHoursData({
        dates: ["2026-12-04", "2026-12-05", "2026-12-06"],
        actualMinutesByDate: new Map([
          ["2026-12-04", 360],
          ["2026-12-05", 120]
        ]),
        internshipStartDate: "2026-12-04",
        lifecycleEndDate: "2026-12-05",
        scheduledWeekdays: [1, 2, 3, 4, 5],
        workingHoursPerDay: 8
      });

      expect(result).toEqual([
        { date: "2026-12-04", actualMinutes: 360, expectedMinutes: 480 },
        { date: "2026-12-05", actualMinutes: 480, expectedMinutes: 480 },
        { date: "2026-12-06", actualMinutes: 480, expectedMinutes: 480 }
      ]);
    });

    it("does not count activity after the actual completion date or outside the internship", () => {
      const result = buildCumulativeHoursData({
        dates: ["2026-12-03", "2026-12-04", "2026-12-05"],
        actualMinutesByDate: new Map([
          ["2026-12-03", 120],
          ["2026-12-04", 300],
          ["2026-12-05", 120]
        ]),
        internshipStartDate: "2026-12-04",
        lifecycleEndDate: "2026-12-04",
        scheduledWeekdays: [1, 2, 3, 4, 5],
        workingHoursPerDay: 8
      });

      expect(result).toEqual([
        { date: "2026-12-03", actualMinutes: 0, expectedMinutes: 0 },
        { date: "2026-12-04", actualMinutes: 300, expectedMinutes: 480 },
        { date: "2026-12-05", actualMinutes: 300, expectedMinutes: 480 }
      ]);
    });
  });

  it("handles month boundaries and leap February", () => {
    expect(getDashboardDateRange("2024-03-01", "lastMonth", { start: "", end: "" }))
      .toEqual({ start: "2024-02-01", end: "2024-02-29" });
  });

  it("caps custom ranges at 31 inclusive days", () => {
    expect(getDashboardDateRange("2026-12-31", "custom", { start: "2026-11-01", end: "2026-12-31" }))
      .toEqual({ start: "2026-12-01", end: "2026-12-31" });
  });

  it("falls back to the current week for invalid or reversed custom dates", () => {
    expect(getDashboardDateRange("2026-12-04", "custom", { start: "2026-12-05", end: "2026-12-04" }))
      .toEqual({ start: "2026-11-30", end: "2026-12-04" });
    expect(getDashboardDateRange("2026-12-04", "custom", { start: "2026-02-30", end: "2026-03-02" }))
      .toEqual({ start: "2026-11-30", end: "2026-12-04" });
  });
});
