import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmProvider } from "../../app/ConfirmProvider";
import { JournalEditor } from "./ProductivityPage";

describe("JournalEditor", () => {
  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
    vi.useRealTimers();
  });

  it("recovers a session draft and autosaves it", async () => {
    vi.useFakeTimers();
    const recoveryKey = "internshipos.journal.user.internship.2024-01-01";
    const onSave = vi.fn(async (entry: { revision: number }) => entry.revision + 1);
    window.sessionStorage.setItem(recoveryKey, JSON.stringify({
      businessDate: "2024-01-01",
      timezone: "UTC",
      title: "Recovered title",
      summary: "Recovered summary",
      body: "Recovered notes",
      priorities: "",
      accomplishments: "",
      learning: "",
      challenges: "",
      solutions: "",
      reflection: "",
      achievements: "",
      tomorrowFocus: "",
      tags: [],
      relatedTaskIds: [],
      relatedSkillIds: [],
      relatedGoalIds: [],
      relatedEventIds: [],
      status: "draft",
      revision: 0
    }));

    render(
      <ConfirmProvider>
        <JournalEditor
          userId="user-1"
          internshipId="internship-1"
          today="2024-01-01"
          timezone="UTC"
          recoveryKey={recoveryKey}
          log={null}
          saving={false}
          tasks={[]}
          skills={[]}
          goals={[]}
          events={[]}
          onSave={onSave}
          onDelete={vi.fn(async () => undefined)}
          onRestore={vi.fn(async () => undefined)}
          onDateChange={vi.fn()}
        />
      </ConfirmProvider>
    );

    expect(screen.getByLabelText("Title")).toHaveValue("Recovered title");
    expect(screen.getByRole("status")).toHaveTextContent("Your unsaved writing was recovered");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(900);
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toMatchObject({
      title: "Recovered title",
      revision: 0,
      businessDate: "2024-01-01"
    });
    expect(window.sessionStorage.getItem(recoveryKey)).toBeNull();
  });

  it("keeps local edits available when autosave fails", async () => {
    vi.useFakeTimers();
    const recoveryKey = "internshipos.journal.user.internship.2024-01-02";
    const onSave = vi.fn(async () => {
      throw new Error("offline");
    });
    render(
      <ConfirmProvider>
        <JournalEditor
          userId="user-1"
          internshipId="internship-1"
          today="2024-01-02"
          timezone="UTC"
          recoveryKey={recoveryKey}
          log={null}
          saving={false}
          tasks={[]}
          skills={[]}
          goals={[]}
          events={[]}
          onSave={onSave}
          onDelete={vi.fn(async () => undefined)}
          onRestore={vi.fn(async () => undefined)}
          onDateChange={vi.fn()}
        />
      </ConfirmProvider>
    );

    fireEvent.change(screen.getByLabelText("A few words to remember"), { target: { value: "Local work notes" } });
    expect(window.sessionStorage.getItem(recoveryKey)).toContain("Local work notes");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(900);
    });
    expect(screen.getByText(/offline/i)).toBeInTheDocument();
    expect(window.sessionStorage.getItem(recoveryKey)).toContain("Local work notes");
  });
});
