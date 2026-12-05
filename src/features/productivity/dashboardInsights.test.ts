import { describe, expect, it } from "vitest";
import { getDashboardInsights } from "./dashboardInsights";

const noInsights = {
  overdueTaskCount: 0,
  hasOpenTasks: false,
  hasOpenFocusedTask: false,
  activityMinutesToday: 0,
  hasJournalEntryToday: false,
  skillCount: 1,
  skillsAvailable: true
};

describe("dashboard insights", () => {
  it("suggests actions only when the saved records support them", () => {
    expect(getDashboardInsights({
      ...noInsights,
      overdueTaskCount: 2,
      hasOpenTasks: true,
      activityMinutesToday: 90,
      hasJournalEntryToday: false
    }).map((insight) => insight.id)).toEqual([
      "overdue-tasks",
      "journal-reflection",
      "daily-focus"
    ]);

    expect(getDashboardInsights({
      ...noInsights,
      activityMinutesToday: 90,
      hasJournalEntryToday: true,
      hasOpenTasks: true,
      hasOpenFocusedTask: true
    })).toEqual([]);
  });

  it("does not interpret unloaded skills as a recommendation", () => {
    expect(getDashboardInsights({
      ...noInsights,
      skillCount: 0,
      skillsAvailable: false
    })).toEqual([]);
  });

  it("provides direct routes for each suggested follow-up", () => {
    expect(getDashboardInsights({
      ...noInsights,
      overdueTaskCount: 1,
      activityMinutesToday: 30,
      skillCount: 0
    }).map(({ id, href }) => [id, href])).toEqual([
      ["overdue-tasks", "/tasks"],
      ["journal-reflection", "/journal"],
      ["track-skill", "/skills"]
    ]);
  });
});
