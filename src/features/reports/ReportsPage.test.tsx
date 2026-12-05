import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ReportsPage } from "./ReportsPage";

const mocks = vi.hoisted(() => ({
  exportAccountData: vi.fn(),
  downloadInternshipCsvReport: vi.fn()
}));

vi.mock("../../lib/firebase/client", () => ({
  getFirebaseClient: vi.fn(async () => ({ getFirestore: () => ({}) }))
}));

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ user: { uid: "user-1", displayName: "Tester", email: "tester@example.test" } })
}));

vi.mock("../account/accountService", () => mocks);

vi.mock("../notifications/NotificationPageLayout", () => ({
  NotificationPageLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>
}));

describe("ReportsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.exportAccountData.mockResolvedValue({
      schemaVersion: 11,
      exportedAt: "2026-12-05T12:00:00.000Z",
      profile: {},
      internships: [{
        id: "internship-1",
        data: {
          company: "Example",
          position: "Software Intern",
          status: "active",
          startDate: "2026-01-01",
          endDate: "2026-12-31"
        },
        revisions: [],
        objectives: [],
        responsibilities: [],
        contacts: [],
        milestones: [],
        scheduleExceptions: [],
        scheduleSnapshots: [],
        reviews: [],
        dailyLogs: [
          { id: "2026-11-29", data: { businessDate: "2026-11-29", isLate: true } },
          { id: "2026-11-30", data: { businessDate: "2026-11-30", isLate: true } },
          { id: "2026-12-01", data: { businessDate: "2026-12-01", isLate: true } }
        ],
        activities: [],
        tasks: [],
        skills: [{ id: "skill-active" }, { id: "skill-archived" }],
        learningActivities: [],
        learningPaths: [],
        goals: [{ id: "goal-1" }],
        weeklyReviews: [],
        dailyFocus: [],
        events: [],
        calendarEvents: [],
        knowledgeNotes: [],
        achievements: [],
        leaveRequests: [],
        overtimeRequests: [],
        feedback: [],
        attendanceDays: []
      }],
      notifications: [],
      notificationPreferences: null,
      legalAcceptances: []
    });
  });

  afterEach(cleanup);

  it("renders real account report totals and filters", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <ReportsPage />
        </QueryClientProvider>
      </MemoryRouter>
    );

    expect(await screen.findByRole("heading", { name: "Internship reports" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Internship record summary" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Software Intern · Example" })).toBeInTheDocument();
  });

  it("uses the Monday-start calendar week and filters late journal entries by period", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <ReportsPage />
        </QueryClientProvider>
      </MemoryRouter>
    );

    await screen.findByText("Late journal entries");
    const lateEntryCount = () => screen.getByText("Late journal entries").closest("article")?.querySelector("strong");
    expect(lateEntryCount()).toHaveTextContent("1");
    expect(screen.getByText("Skills (all records)")).toBeInTheDocument();
    expect(screen.getByText("Goals (all records)")).toBeInTheDocument();

    const periodSelect = screen.getByRole("combobox", { name: "Period" }).parentElement?.querySelector("select");
    expect(periodSelect).not.toBeNull();
    fireEvent.change(periodSelect!, { target: { value: "week" } });
    await waitFor(() => expect(lateEntryCount()).toHaveTextContent("2"));
  });

  it("allows retrying report generation after a load failure", async () => {
    mocks.exportAccountData.mockRejectedValueOnce(new Error("Temporary report failure"));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <ReportsPage />
        </QueryClientProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText("Temporary report failure")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: "Internship record summary" })).toBeInTheDocument();
  });
});
