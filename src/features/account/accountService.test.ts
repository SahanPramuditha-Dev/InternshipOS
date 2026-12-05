import { describe, expect, it } from "vitest";
import {
  accountActionError,
  escapeCsvValue,
  serializeAccountCsvExport,
  type AccountExport
} from "./accountService";

describe("CSV export safety", () => {
  it("neutralizes spreadsheet formulas and preserves ordinary values", () => {
    expect(escapeCsvValue("=SUM(A1:A2)")).toBe("\"'=SUM(A1:A2)\"");
    expect(escapeCsvValue("+123")).toBe("\"'+123\"");
    expect(escapeCsvValue("@name")).toBe("\"'@name\"");
    expect(escapeCsvValue("Software Intern")).toBe("\"Software Intern\"");
  });

  it("serializes selected account records into traceable, formula-safe rows", () => {
    const data: AccountExport = {
      schemaVersion: 11,
      exportedAt: "2026-12-05T12:00:00.000Z",
      exportedSections: ["tasks"],
      profile: null,
      internships: [{
        id: "internship-1",
        data: { company: "Example", position: "Developer" },
        revisions: [],
        objectives: [],
        responsibilities: [],
        contacts: [],
        milestones: [],
        scheduleExceptions: [],
        scheduleSnapshots: [],
        leaveRequests: [],
        overtimeRequests: [],
        reviews: [],
        dailyLogs: [],
        activities: [],
        tasks: [{
          id: "task-1",
          data: { title: "=HYPERLINK(\"https://example.test\")", status: "todo" },
          updates: [{ id: "update-1", data: { note: "Follow up" } }]
        }],
        skills: [],
        learningActivities: [],
        learningPaths: [],
        goals: [],
        weeklyReviews: [],
        dailyFocus: [],
        events: [],
        feedback: [],
        calendarEvents: [],
        knowledgeNotes: [],
        achievements: [],
        attendanceDays: []
      }],
      notifications: [],
      notificationPreferences: null,
      legalAcceptances: []
    };

    const csv = serializeAccountCsvExport(data);

    expect(csv).toContain('"Record type","Internship ID","Record ID","Field","Value"');
    expect(csv).toContain('"tasks","internship-1","task-1","tasks[0].data.title","\'=HYPERLINK(""https://example.test"")"');
    expect(csv).toContain('"tasks","internship-1","update-1","tasks[0].updates[0].data.note","Follow up"');
    expect(csv).not.toContain('"profile"');
  });

  it("explains unavailable callables and warns that a failed destructive operation may be partial", () => {
    expect(accountActionError({ code: "functions/not-found" }, "Workspace reset"))
      .toContain("callable is not deployed");
    expect(accountActionError({ code: "functions/internal" }, "Internship deletion"))
      .toContain("verify the current data state before retrying");
  });
});
