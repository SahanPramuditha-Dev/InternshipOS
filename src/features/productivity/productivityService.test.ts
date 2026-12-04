import { describe, expect, it } from "vitest";
import { localDateTimeToInstant } from "./productivityService";

describe("localDateTimeToInstant", () => {
  it("converts a local time using the selected timezone rather than the browser timezone", () => {
    expect(localDateTimeToInstant("2026-06-01", "09:30", "America/New_York").toISOString())
      .toBe("2026-06-01T13:30:00.000Z");
  });

  it("rejects local times skipped by a daylight-saving transition", () => {
    expect(() => localDateTimeToInstant("2026-03-08", "02:30", "America/New_York"))
      .toThrow(/does not exist/i);
  });

  it("rejects ambiguous local times during a daylight-saving rollback", () => {
    expect(() => localDateTimeToInstant("2026-11-01", "01:30", "America/New_York"))
      .toThrow(/occurs twice/i);
  });
});
