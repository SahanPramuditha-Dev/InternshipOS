import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { DevelopmentPage } from "./DevelopmentPage";
import type { Internship } from "../internship/internshipService";

const mocks = vi.hoisted(() => ({
  listKnowledgeNotes: vi.fn(),
  listAchievements: vi.fn(),
  listTasks: vi.fn(),
  listDailyLogs: vi.fn(),
  saveKnowledgeNote: vi.fn(),
  saveAchievement: vi.fn(),
  setKnowledgeNoteArchived: vi.fn()
}));

vi.mock("../../lib/firebase/client", () => ({
  getFirebaseClient: vi.fn(async () => ({ getFirestore: () => ({}) }))
}));

vi.mock("./developmentService", () => mocks);

vi.mock("../productivity/productivityService", () => ({
  listTasks: mocks.listTasks,
  listDailyLogs: mocks.listDailyLogs
}));

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ user: { uid: "user-1", displayName: "Tester", email: "tester@example.test" } })
}));

vi.mock("../notifications/NotificationPageLayout", () => ({
  NotificationPageLayout: ({ children, title, hidePageTitle }: { children: ReactNode; title: string; hidePageTitle?: boolean }) => (
    <div>{!hidePageTitle && <h1>{title}</h1>}{children}</div>
  )
}));

const internship = { id: "internship-1", company: "Example", position: "Intern" } as Internship;

function renderPage(mode: "knowledge" | "achievements") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <DevelopmentPage mode={mode} internship={internship} timezone="Asia/Colombo" />
      </QueryClientProvider>
    </MemoryRouter>
  );
}

describe("DevelopmentPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listKnowledgeNotes.mockResolvedValue([]);
    mocks.listAchievements.mockResolvedValue([]);
    mocks.listTasks.mockResolvedValue([
      { id: "task-1", title: "Finalize tests", status: "todo", archivedAt: null },
      { id: "task-2", title: "Write release notes", status: "todo", archivedAt: null }
    ]);
    mocks.listDailyLogs.mockResolvedValue([{ businessDate: "2026-12-04", title: "Pairing session" }]);
  });

  afterEach(cleanup);

  it("creates a reusable knowledge note", async () => {
    const user = userEvent.setup();
    renderPage("knowledge");

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(await screen.findByRole("button", { name: "Create a note" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New note" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create a note" }));
    await user.type(screen.getByLabelText("Title"), "API troubleshooting");
    await user.type(screen.getByLabelText("Note"), "Restart the emulator and clear generated indexes.");
    await user.type(screen.getByLabelText("Tags"), "firebase, troubleshooting");
    await user.click(await screen.findByRole("checkbox", { name: "Finalize tests" }));
    await user.click(await screen.findByRole("checkbox", { name: /Pairing session/ }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.saveKnowledgeNote).toHaveBeenCalledWith(
      {},
      "user-1",
      "internship-1",
      expect.objectContaining({
        title: "API troubleshooting",
        tags: ["firebase", "troubleshooting"],
        taskIds: ["task-1"],
        journalDates: ["2026-12-04"]
      }),
      undefined
    ));
  });

  it("preserves selected task references while filtering the picker", async () => {
    const user = userEvent.setup();
    renderPage("knowledge");

    await user.click(await screen.findByRole("button", { name: "Create a note" }));
    await user.type(screen.getByLabelText("Title"), "Release checklist");
    await user.type(screen.getByLabelText("Note"), "Use this checklist before release.");
    await user.click(await screen.findByRole("checkbox", { name: "Finalize tests" }));
    await user.type(screen.getByRole("searchbox", { name: "Search related tasks" }), "no matching task");

    expect(screen.getByText("No records match this filter.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.saveKnowledgeNote).toHaveBeenCalledWith(
      {},
      "user-1",
      "internship-1",
      expect.objectContaining({ taskIds: ["task-1"] }),
      undefined
    ));
  });

  it("records an achievement", async () => {
    const user = userEvent.setup();
    renderPage("achievements");

    expect(await screen.findAllByRole("button", { name: "Record an achievement" })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Record an achievement" }));
    await user.type(screen.getByLabelText("Title"), "Shipped the search endpoint");
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-05" } });
    await user.type(screen.getByLabelText("Description"), "Implemented and tested the endpoint.");
    await user.click(await screen.findByRole("checkbox", { name: "Finalize tests" }));
    await user.type(screen.getByLabelText(/Evidence record IDs/), "evidence-1");
    expect(screen.getByLabelText("Title")).toHaveValue("Shipped the search endpoint");
    expect(screen.getByLabelText("Date")).toHaveValue("2026-12-05");
    expect(screen.getByRole("checkbox", { name: "Finalize tests" })).toBeChecked();
    expect(screen.getByLabelText(/Evidence record IDs/)).toHaveValue("evidence-1");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.saveAchievement).toHaveBeenCalledWith(
      {},
      "user-1",
      "internship-1",
      expect.objectContaining({
        title: "Shipped the search endpoint",
        date: "2026-12-05",
        taskIds: ["task-1"],
        evidenceIds: ["evidence-1"]
      }),
      undefined
    ));
  });

  it("preserves existing references outside the recent picker results", async () => {
    const user = userEvent.setup();
    mocks.listKnowledgeNotes.mockResolvedValue([{
      id: "note-1",
      title: "Older note",
      body: "Keep these references.",
      tags: [],
      sourceUrl: "",
      taskIds: ["older-task"],
      journalDates: ["2024-01-02"],
      archived: false,
      revision: 1
    }]);
    renderPage("knowledge");

    expect(await screen.findByRole("button", { name: "New note" })).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    expect(await screen.findByRole("checkbox", { name: "Existing task (older-task)" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /2024/ })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.saveKnowledgeNote).toHaveBeenCalledWith(
      {},
      "user-1",
      "internship-1",
      expect.objectContaining({ taskIds: ["older-task"], journalDates: ["2024-01-02"] }),
      expect.objectContaining({ id: "note-1" })
    ));
  });

  it("uses an accessible dialog and restores focus after Escape", async () => {
    const user = userEvent.setup();
    renderPage("knowledge");
    const trigger = await screen.findByRole("button", { name: "Create a note" });
    await user.click(trigger);

    expect(screen.getByRole("dialog", { name: "New knowledge note" })).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveFocus();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
