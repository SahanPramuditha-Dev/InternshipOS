import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OnboardingPage } from "./OnboardingPage";

const mocks = vi.hoisted(() => ({
  getFirebaseClient: vi.fn(),
  getUserProfile: vi.fn(),
  getNotificationPreferences: vi.fn(),
  completeOnboarding: vi.fn(),
  refreshProfile: vi.fn(),
  user: { uid: "new-user", email: "avery@example.com" },
  defaultPreferences: {
    enabled: true,
    categories: {
      tasks: true,
      attendance: true,
      goals: true,
      journal: true,
      learning: true,
      meetings: true,
      internship: true,
      system: true
    },
    channels: { inApp: true, email: false, push: false },
    quietHours: { enabled: false, start: "22:00", end: "08:00" },
    dailyDigest: { enabled: false, time: "08:00" },
    weeklyDigest: { enabled: false, day: 1, time: "08:00" },
    workingDays: [1, 2, 3, 4, 5],
    weekendReminders: false,
    advanceIntervalsMinutes: [60, 1440],
    preferredReminderTime: "09:00"
  }
}));

vi.mock("../../lib/firebase/client", () => ({
  getFirebaseClient: mocks.getFirebaseClient
}));

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ user: mocks.user, refreshProfile: mocks.refreshProfile })
}));

vi.mock("../auth/profile", () => ({
  getUserProfile: mocks.getUserProfile
}));

vi.mock("../notifications/notificationService", () => ({
  defaultNotificationPreferences: mocks.defaultPreferences,
  getNotificationPreferences: mocks.getNotificationPreferences
}));

vi.mock("./onboardingService", () => ({
  completeOnboarding: mocks.completeOnboarding
}));

function renderOnboarding() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>{children}</MemoryRouter>
      </QueryClientProvider>
    );
  }
  return render(<OnboardingPage />, { wrapper: Wrapper });
}

describe("first-time onboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getFirebaseClient.mockResolvedValue({ getFirestore: async () => ({}) });
    mocks.getUserProfile.mockResolvedValue({
      displayName: "Avery",
      email: "avery@example.com",
      timezone: "Asia/Colombo"
    });
    mocks.getNotificationPreferences.mockResolvedValue(structuredClone(mocks.defaultPreferences));
    mocks.completeOnboarding.mockResolvedValue(undefined);
    mocks.refreshProfile.mockResolvedValue(undefined);
  });

  afterEach(cleanup);

  it("supports skipping the internship while saving profile, workdays, timezone, and notification choices", async () => {
    renderOnboarding();

    expect(await screen.findByRole("heading", { name: /make your internship count/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Get started" }));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Avery Perera" } });
    fireEvent.change(screen.getByLabelText(/Timezone/), { target: { value: "Asia/Colombo" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    fireEvent.click(screen.getByRole("radio", { name: /skip for now/i }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("heading", { name: "Choose how to stay informed" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "In-app notifications" }));
    fireEvent.click(screen.getByRole("button", { name: "Finish setup" }));

    await vi.waitFor(() => expect(mocks.completeOnboarding).toHaveBeenCalledWith(
      {},
      "new-user",
      expect.objectContaining({
        displayName: "Avery Perera",
        timezone: "Asia/Colombo",
        initialInternship: undefined,
        notificationPreferences: expect.objectContaining({
          workingDays: [1, 2, 3, 4, 5],
          channels: expect.objectContaining({ inApp: false })
        })
      })
    ));
    expect(mocks.refreshProfile).toHaveBeenCalledOnce();
  });

  it("collects internship dates and objectives when the user chooses to create one", async () => {
    renderOnboarding();
    fireEvent.click(await screen.findByRole("button", { name: "Get started" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    fireEvent.change(screen.getByLabelText("Company"), { target: { value: "Northstar Labs" } });
    fireEvent.change(screen.getByLabelText("Position"), { target: { value: "Software Intern" } });
    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-01-12" } });
    fireEvent.change(screen.getByLabelText("Expected end date"), { target: { value: "2026-06-30" } });
    fireEvent.change(screen.getByLabelText("Initial objectives"), { target: { value: "Build and test a reporting feature." } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Finish setup" }));

    await vi.waitFor(() => expect(mocks.completeOnboarding).toHaveBeenCalledWith(
      {},
      "new-user",
      expect.objectContaining({
        initialInternship: expect.objectContaining({
          company: "Northstar Labs",
          position: "Software Intern",
          startDate: "2026-01-12",
          endDate: "2026-06-30",
          objectives: "Build and test a reporting feature."
        })
      })
    ));
  });
});
