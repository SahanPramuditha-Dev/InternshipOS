import { describe, expect, it } from "vitest";
import {
  filterInternshipHistory,
  internshipHistoryDate,
  internshipHistoryDurationDays,
  type InternshipHistoryRecord
} from "./internshipHistory";

const records: Array<InternshipHistoryRecord & { id: string }> = [
  {
    id: "completed",
    status: "completed",
    actualEndDate: "2025-06-30",
    startDate: "2025-01-01",
    endDate: "2025-07-31",
    company: "Northwind",
    position: "Engineer",
    department: "Platform",
    location: "",
    description: "Built internal tools"
  },
  {
    id: "archived",
    status: "archived",
    actualEndDate: null,
    startDate: "2024-02-01",
    endDate: "2024-05-01",
    company: "Contoso",
    position: "Analyst",
    department: "Research",
    location: "Remote",
    description: ""
  },
  {
    id: "active",
    status: "active",
    actualEndDate: null,
    startDate: "2026-01-01",
    endDate: "2026-12-31",
    company: "Fabrikam",
    position: "Intern",
    department: "",
    location: "",
    description: ""
  },
  {
    id: "cancelled",
    status: "cancelled",
    actualEndDate: null,
    startDate: "2023-01-01",
    endDate: "2023-02-01",
    company: "Adventure Works",
    position: "Intern",
    department: "",
    location: "",
    description: ""
  }
];

describe("internship history filters", () => {
  it("only includes completed and archived records and filters by completion year and search", () => {
    expect(filterInternshipHistory(records, {
      search: "internal tools",
      status: "all",
      year: "2025",
      sort: "newest"
    }).map((internship) => internship.id)).toEqual(["completed"]);
    expect(filterInternshipHistory(records, {
      search: "",
      status: "all",
      year: "all",
      sort: "newest"
    }).map((internship) => internship.id)).toEqual(["completed", "archived"]);
  });

  it("sorts completed history by company and uses actual completion for duration", () => {
    expect(filterInternshipHistory(records, {
      search: "",
      status: "all",
      year: "all",
      sort: "company"
    }).map((internship) => internship.id)).toEqual(["archived", "completed"]);
    expect(internshipHistoryDate(records[0])).toBe("2025-06-30");
    expect(internshipHistoryDurationDays(records[0])).toBe(181);
  });
});
