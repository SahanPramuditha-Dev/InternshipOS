import { describe, expect, it } from "vitest";
import { prepareInternshipInput, type InternshipInput } from "./internshipService";

const validInput: InternshipInput = {
  company: "  Example Inc. ",
  logoURL: "",
  position: "Intern",
  department: "",
  location: "",
  type: "Internship",
  startDate: "2026-01-01",
  endDate: "2026-06-30",
  plannedEndDate: "",
  scheduledWeekdays: [1, 2, 3, 4, 5],
  workingHoursPerDay: 8,
  startTime: "09:00",
  endTime: "17:00",
  breakDurationMinutes: 30,
  timezone: "America/New_York",
  workArrangement: "hybrid",
  supervisor: { name: "", position: "", department: "", email: "", phone: "" },
  universityCoordinator: { name: "", position: "", department: "", email: "", phone: "" },
  objectives: "",
  description: ""
};

describe("prepareInternshipInput", () => {
  it("normalizes identity and preserves the initial expected end date", () => {
    const result = prepareInternshipInput(validInput);

    expect(result.company).toBe("Example Inc.");
    expect(result.plannedEndDate).toBe("2026-06-30");
    expect(result.timezone).toBe("America/New_York");
    expect(result.breakDurationMinutes).toBe(30);
  });

  it("rejects invalid daily schedules and timezone identifiers", () => {
    expect(() => prepareInternshipInput({ ...validInput, endTime: "08:00" })).toThrow(/start and end time/i);
    expect(() => prepareInternshipInput({ ...validInput, timezone: "Mars/Olympus" })).toThrow(/timezone/i);
  });
});
