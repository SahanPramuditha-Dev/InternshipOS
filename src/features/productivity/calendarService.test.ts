import { describe, expect, it } from "vitest";
import { buildCalendarItems, type CalendarSourceData } from "./calendarService";
import type { Internship } from "../internship/internshipService";

const internship: Internship = {
  id: "internship-1",
  company: "Example Studio",
  logoURL: "",
  position: "Intern",
  department: "",
  location: "",
  type: "Internship",
  startDate: "2026-12-01",
  endDate: "2026-12-31",
  plannedEndDate: "2026-12-31",
  scheduledWeekdays: [1, 2, 3, 4, 5],
  workingHoursPerDay: 8,
  startTime: "09:00",
  endTime: "17:00",
  breakDurationMinutes: 0,
  timezone: "Asia/Colombo",
  workArrangement: "onsite",
  supervisor: { name: "", position: "", department: "", email: "", phone: "" },
  universityCoordinator: { name: "", position: "", department: "", email: "", phone: "" },
  objectives: "",
  description: "",
  status: "active",
  revision: 1,
  actualEndDate: null
};

const source: CalendarSourceData = {
  tasks: [{
    id: "task-1",
    searchTitle: "submit report",
    title: "Submit weekly report",
    description: "Summarize this week",
    category: "Documentation",
    priority: "high",
    startDate: "2026-12-01",
    dueDate: "2026-12-07",
    status: "todo",
    source: "self",
    assigner: "",
    instructions: "",
    expectedOutcome: "",
    evidenceLinks: [],
    notes: "",
    estimatedMinutes: null,
    parentTaskId: null,
    blockerIds: [],
    tags: [],
    subtasks: [],
    goalIds: [],
    skillIds: [],
    projectId: null,
    responsibilityId: null,
    archivedAt: null,
    completedAt: null,
    createdAt: null,
    updatedAt: null,
    revision: 1
  }],
  attendanceDays: [{ businessDate: "2026-12-08", timezone: "Asia/Colombo", dayType: "work", leaveType: "", note: "Worked onsite", activeSessionId: null, revision: 1 }],
  dashboardEvents: [{ id: "event-1", title: "Supervisor meeting", date: "2026-12-09", type: "meeting", revision: 1 }],
  goals: [{
    id: "goal-1",
    title: "Deliver project demo",
    description: "Prepare and present the demo",
    category: "Project delivery",
    priority: "medium",
    startDate: "2026-12-01",
    targetDate: "2026-12-10",
    completedAt: null,
    status: "in_progress",
    successCriteria: [],
    expectedOutcome: "",
    skillIds: [],
    internshipObjectiveIds: [],
    projectId: null,
    notes: "",
    resources: [],
    milestones: [{
      id: "goal-milestone-1",
      title: "Submit demo",
      description: "",
      targetDate: "2026-12-10",
      status: "not_started",
      completed: false,
      completedAt: null,
      taskIds: [],
      skillIds: [],
      evidenceIds: [],
      notes: "",
      order: 0,
      revision: 1
    }],
    revision: 1
  }],
  milestones: [
    { id: "milestone-duplicate", title: "Submit demo", date: "2026-12-10", type: "milestone", notes: "", goalId: "goal-1", revision: 1 },
    { id: "milestone-unique", title: "Release candidate", date: "2026-12-11", type: "project", notes: "", goalId: null, revision: 1 }
  ],
  scheduleExceptions: [],
  reviews: [],
  learningActivities: [{
    id: "learning-activity-1",
    title: "React hooks practice",
    description: "Reviewed hooks",
    skillIds: ["skill-1"],
    learningPathId: "",
    activityType: "exercise",
    customType: "",
    activityDate: "2026-12-08",
    durationMinutes: 45,
    resourceUrl: "",
    keyTakeaways: "State and effects",
    practicalApplication: "Applied in the app",
    linkedTaskIds: [],
    linkedJournalDates: [],
    revision: 1
  }],
  userEvents: [{
    id: "calendar-event-1",
    title: "Learning session",
    description: "",
    category: "learning",
    startDate: "2026-12-08",
    endDate: "2026-12-08",
    startTime: "13:00",
    endTime: "14:00",
    allDay: false,
    timezone: "Asia/Colombo",
    location: "",
    meetingUrl: "",
    revision: 1
  }]
};

describe("buildCalendarItems", () => {
  it("integrates source records without duplicating linked goal milestones", () => {
    const items = buildCalendarItems(source, internship, "2026-12-05", "2026-12-11");

    expect(items.some((item) => item.id === "task:task-1" && item.category === "tasks")).toBe(true);
    expect(items.some((item) => item.id === "attendance:2026-12-08")).toBe(true);
    expect(items.some((item) => item.id === "dashboard-event:event-1" && item.category === "meetings")).toBe(true);
    expect(items.filter((item) => item.date === "2026-12-10" && item.title === "Submit demo")).toHaveLength(1);
    expect(items.some((item) => item.id === "internship-milestone:milestone-unique")).toBe(true);
    expect(items.some((item) => item.id === "learning-activity:learning-activity-1" && item.category === "learning")).toBe(true);
    expect(items.some((item) => item.id === "calendar-event:calendar-event-1" && item.startTime === "13:00")).toBe(true);
  });

  it("generates scheduled workdays without replacing saved attendance records", () => {
    const items = buildCalendarItems(source, internship, "2026-12-07", "2026-12-09");

    expect(items.some((item) => item.id === "schedule:2026-12-07" && item.startTime === "09:00")).toBe(true);
    expect(items.some((item) => item.id === "schedule:2026-12-08")).toBe(false);
    expect(items.some((item) => item.id === "attendance:2026-12-08" && item.description === "Worked onsite")).toBe(true);
  });
});
