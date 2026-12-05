import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { PrivacyDataPage } from "./PrivacyDataPage";
import { defaultAccountExportSections } from "../account/accountService";

const mocks = vi.hoisted(() => ({
  getFirebaseClient: vi.fn(),
  getUserProfile: vi.fn(),
  listLegalAcceptances: vi.fn(),
  listInternships: vi.fn(),
  exportAccountData: vi.fn(),
  downloadAccountExport: vi.fn(),
  downloadAccountCsvExport: vi.fn()
}));

vi.mock("../../lib/firebase/client", () => ({
  getFirebaseClient: mocks.getFirebaseClient
}));

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({
    user: { uid: "user-1", providerData: [] },
    signOut: vi.fn()
  })
}));

vi.mock("../auth/profile", () => ({
  getUserProfile: mocks.getUserProfile
}));

vi.mock("../legal/legalConsent", () => ({
  listLegalAcceptances: mocks.listLegalAcceptances
}));

vi.mock("../internship/internshipService", () => ({
  listInternships: mocks.listInternships
}));

vi.mock("../account/accountService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../account/accountService")>();
  return {
    ...actual,
    exportAccountData: mocks.exportAccountData,
    downloadAccountExport: mocks.downloadAccountExport,
    downloadAccountCsvExport: mocks.downloadAccountCsvExport,
    requestAccountDataReset: vi.fn(),
    requestAccountDeletion: vi.fn(),
    requestInternshipDataDeletion: vi.fn()
  };
});

vi.mock("../notifications/NotificationPageLayout", () => ({
  NotificationPageLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>
}));

describe("PrivacyDataPage exports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getFirebaseClient.mockResolvedValue({
      getFirestore: () => ({}),
      getFunctions: () => ({})
    });
    mocks.getUserProfile.mockResolvedValue({
      displayName: "Tester",
      email: "tester@example.test",
      timezone: "UTC"
    });
    mocks.listLegalAcceptances.mockResolvedValue([]);
    mocks.listInternships.mockResolvedValue({ items: [] });
    mocks.exportAccountData.mockResolvedValue({
      schemaVersion: 11,
      exportedAt: "2026-12-05T12:00:00.000Z",
      exportedSections: [],
      profile: null,
      internships: [],
      notifications: [],
      notificationPreferences: null,
      legalAcceptances: []
    });
  });

  afterEach(cleanup);

  it("exports only selected sections in the chosen format", async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <PrivacyDataPage />
        </QueryClientProvider>
      </MemoryRouter>
    );

    await screen.findByRole("button", { name: "Export account data" });
    await user.click(screen.getByRole("checkbox", { name: "Profile" }));
    await user.selectOptions(screen.getByLabelText("Export format"), "csv");
    await user.click(screen.getByRole("button", { name: "Export account data" }));

    const selectedSections = defaultAccountExportSections.filter((section) => section !== "profile");
    await waitFor(() => {
      expect(mocks.exportAccountData).toHaveBeenCalledWith({}, "user-1", selectedSections);
      expect(mocks.downloadAccountCsvExport).toHaveBeenCalled();
    });
    expect(mocks.downloadAccountExport).not.toHaveBeenCalled();
  });
});
