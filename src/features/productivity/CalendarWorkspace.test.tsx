import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmProvider } from "../../app/ConfirmProvider";
import { CalendarWorkspace } from "./CalendarWorkspace";
import type { CalendarSourceData } from "./calendarService";
import type { Internship } from "../internship/internshipService";

const mocks = vi.hoisted(() => ({
  listCalendarSourceData: vi.fn()
}));

vi.mock("../../lib/firebase/client", () => ({
  getFirebaseClient: vi.fn().mockResolvedValue({ getFirestore: () => ({}) })
}));

vi.mock("./calendarService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./calendarService")>();
  return { ...actual, listCalendarSourceData: mocks.listCalendarSourceData };
});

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
  tasks: [],
  attendanceDays: [],
  dashboardEvents: [{ id: "meeting-1", title: "Supervisor check-in", date: "2026-12-05", type: "meeting", revision: 1 }],
  goals: [],
  milestones: [],
  scheduleExceptions: [],
  reviews: [],
  learningActivities: [],
  userEvents: []
};

function renderCalendar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<ConfirmProvider><QueryClientProvider client={queryClient}>
    <CalendarWorkspace userId="user-1" internship={internship} today="2026-12-05" timezone="Asia/Colombo" />
  </QueryClientProvider></ConfirmProvider>);
}

describe("CalendarWorkspace", () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    mocks.listCalendarSourceData.mockReset();
  });

  it("shows a real-data month grid and opens source records from agenda", async () => {
    mocks.listCalendarSourceData.mockResolvedValue(source);
    renderCalendar();

    expect(await screen.findByRole("grid", { name: "Monthly calendar" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "agenda" }));

    await waitFor(() => expect(mocks.listCalendarSourceData).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("heading", { name: /^Today/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Supervisor check-in/ }));
    expect(screen.getByRole("dialog", { name: "Supervisor check-in" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open original record/ })).toHaveAttribute("href", "/dashboard");
  });

  it("remembers the selected calendar view for this user", async () => {
    mocks.listCalendarSourceData.mockResolvedValue(source);
    renderCalendar();
    await screen.findByRole("grid", { name: "Monthly calendar" });

    fireEvent.click(screen.getByRole("button", { name: "week" }));

    expect(window.localStorage.getItem("internshipos.calendar.view.user-1")).toBe("week");
    expect(await screen.findByRole("region", { name: "week schedule" })).toBeInTheDocument();
  });

  it("uses the shared select for event type and identifies all-day events in details", async () => {
    mocks.listCalendarSourceData.mockResolvedValue({
      ...source,
      userEvents: [{
        id: "focus-day",
        title: "Focus day",
        description: "",
        category: "personal",
        startDate: "2026-12-05",
        endDate: "2026-12-05",
        startTime: "",
        endTime: "",
        allDay: true,
        timezone: "Asia/Colombo",
        location: "",
        meetingUrl: "",
        revision: 1
      }]
    });
    renderCalendar();
    await screen.findByRole("grid", { name: "Monthly calendar" });

    fireEvent.click(screen.getByRole("button", { name: "Create event" }));
    expect(screen.getByRole("combobox", { name: "Type" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Close event form/ }));
    fireEvent.click(screen.getByRole("button", { name: "Focus day" }));
    expect(screen.getByRole("dialog", { name: "Focus day" })).toHaveTextContent("All day");
  });
});
