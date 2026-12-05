import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { NotificationPreferencesPage } from "./NotificationPreferencesPage";

const mocks = vi.hoisted(() => ({
  getNotificationPreferences: vi.fn(),
  saveNotificationSettings: vi.fn()
}));

vi.mock("../../lib/firebase/client", () => ({
  getFirebaseClient: vi.fn(async () => ({ getFirestore: () => ({}) }))
}));

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ user: { uid: "user-1" } })
}));

vi.mock("../auth/profile", () => ({
  getUserProfile: vi.fn(async () => ({ timezone: "Asia/Colombo" }))
}));

vi.mock("./notificationService", async (importOriginal) => {
  const original = await importOriginal<typeof import("./notificationService")>();
  return {
    ...original,
    getNotificationPreferences: mocks.getNotificationPreferences,
    saveNotificationSettings: mocks.saveNotificationSettings
  };
});

vi.mock("./NotificationPageLayout", () => ({
  NotificationPageLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>
}));

describe("NotificationPreferencesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getNotificationPreferences.mockResolvedValue({
      enabled: true,
      categories: {
        tasks: true, attendance: true, goals: true, journal: true,
        learning: true, meetings: true, internship: true, system: true
      },
      channels: { inApp: true, email: false, push: false },
      quietHours: { enabled: false, start: "22:00", end: "08:00" },
      dailyDigest: { enabled: true, time: "09:00" },
      weeklyDigest: { enabled: true, day: 1, time: "09:00" },
      workingDays: [1, 2, 3, 4, 5],
      weekendReminders: false,
      advanceIntervalsMinutes: [15],
      preferredReminderTime: "09:00"
    });
  });

  afterEach(cleanup);

  it("disables unsupported categories and inactive delivery settings without erasing saved values", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <NotificationPreferencesPage />
      </QueryClientProvider>
    );

    expect(await screen.findByRole("checkbox", {
      name: "Goals and milestones (not available yet)"
    })).toBeDisabled();
    expect(screen.getAllByText("Not available yet · no notifications are generated")).toHaveLength(3);
    expect(screen.getByRole("checkbox", { name: "Enable daily digest" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Enable daily digest" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Enable weekly digest" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Enable weekly digest" })).toBeDisabled();
    expect(screen.getAllByText("Digest delivery is not available. Saved settings are preserved but will not send.")).toHaveLength(2);
  });
});
