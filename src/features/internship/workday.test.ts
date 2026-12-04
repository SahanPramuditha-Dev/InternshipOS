import { describe, expect, it } from "vitest";
import { getScheduledWorkdayProgress } from "./workday";

describe("scheduled workday progress", () => {
  it("counts scheduled weekdays through today without counting future days", () => {
    const progress = getScheduledWorkdayProgress(
      "2026-01-02",
      "2026-01-06",
      [1, 2, 3, 4, 5],
      "UTC",
      new Date("2026-01-05T12:00:00.000Z")
    );

    expect(progress).toEqual({ elapsed: 2, total: 3 });
  });

  it("uses the user's timezone for the current date boundary", () => {
    const progress = getScheduledWorkdayProgress(
      "2026-01-04",
      "2026-01-05",
      [0, 1],
      "America/Los_Angeles",
      new Date("2026-01-05T00:30:00.000Z")
    );

    expect(progress).toEqual({ elapsed: 1, total: 2 });
  });
});
