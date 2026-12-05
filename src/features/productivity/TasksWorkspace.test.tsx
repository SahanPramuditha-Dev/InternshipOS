import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { ConfirmProvider } from "../../app/ConfirmProvider";
import { TasksWorkspace } from "./TasksWorkspace";
import type { Task } from "./productivityService";

const task: Task = {
  id: "task-1",
  searchTitle: "review api",
  title: "Review API documentation",
  description: "Check request and response examples",
  category: "Learning",
  priority: "medium",
  startDate: "2026-12-05",
  dueDate: "2026-12-06",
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
  tags: ["api"],
  subtasks: [{ id: "sub-1", title: "Read endpoint docs", completed: false }],
  goalIds: [],
  skillIds: [],
  projectId: null,
  responsibilityId: null,
  archivedAt: null,
  completedAt: null,
  createdAt: null,
  updatedAt: null,
  revision: 1
};

function renderWorkspace(overrides: Partial<ComponentProps<typeof TasksWorkspace>> = {}) {
  const props: ComponentProps<typeof TasksWorkspace> = {
    userId: "user-1",
    internshipId: "internship-1",
    tasks: [task],
    activities: [],
    goals: [],
    skills: [],
    linkError: "",
    onRetryLinks: vi.fn(),
    today: "2026-12-05",
    timezone: "Asia/Colombo",
    completedOn: "",
    saving: false,
    hasNextPage: false,
    loadingMore: false,
    error: "",
    onLoadMore: vi.fn(),
    onSave: vi.fn().mockResolvedValue(true),
    onStatusChange: vi.fn(),
    onPriorityChange: vi.fn(),
    onToggleSubtask: vi.fn().mockResolvedValue(true),
    onArchive: vi.fn(),
    onDelete: vi.fn().mockResolvedValue(true),
    onBulkStatusChange: vi.fn(),
    onBulkArchive: vi.fn(),
    onBulkDelete: vi.fn(),
    undoCount: 0,
    onUndoDelete: vi.fn(),
    onDismissUndo: vi.fn(),
    onCompletedOnClear: vi.fn(),
    ...overrides
  };
  return { ...render(<ConfirmProvider><MemoryRouter><TasksWorkspace {...props} /></MemoryRouter></ConfirmProvider>), props };
}

describe("TasksWorkspace", () => {
  beforeEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it("shows task summaries and filters loaded tasks by search", async () => {
    const user = userEvent.setup();
    renderWorkspace();

    expect(screen.getByRole("region", { name: "Task summary" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New task" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review API documentation" })).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Search tasks" }), "missing");
    expect(screen.queryByRole("button", { name: "Review API documentation" })).not.toBeInTheDocument();
    expect(screen.getByText("No tasks match these filters.")).toBeInTheDocument();
  });

  it("opens the task editor and saves an existing checklist state", async () => {
    const user = userEvent.setup();
    const { props } = renderWorkspace();

    const trigger = screen.getByRole("button", { name: "Review API documentation" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Edit task" });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Task title" })).toHaveFocus();
    expect(document.body.style.overflow).toBe("hidden");
    const subtask = screen.getByRole("checkbox", { name: "Read endpoint docs" });
    await user.click(subtask);
    expect(props.onToggleSubtask).toHaveBeenCalledWith("task-1", "sub-1", true);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Edit task" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(document.body.style.overflow).toBe("");
  });

  it("uses an inline carry-forward form instead of browser prompts", async () => {
    const user = userEvent.setup();
    renderWorkspace();

    await user.click(screen.getByRole("button", { name: "Review API documentation" }));
    await user.click(screen.getByRole("button", { name: "Carry forward task" }));

    expect(screen.getByRole("heading", { name: "Carry this task forward" })).toBeInTheDocument();
    const dateInput = screen.getByLabelText("New due date");
    const reasonInput = screen.getByRole("textbox", { name: "Reason" });
    fireEvent.change(dateInput, { target: { value: "2026-12-10" } });
    await user.type(reasonInput, "Waiting on review feedback");
    expect(screen.getByRole("button", { name: "Update deadline" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Cancel carry forward" }));
    expect(screen.queryByRole("heading", { name: "Carry this task forward" })).not.toBeInTheDocument();
  });

  it("opens a full task form and persists optional tags and subtasks", async () => {
    const user = userEvent.setup();
    const { props } = renderWorkspace({ tasks: [] });

    expect(screen.queryByRole("button", { name: "New task" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create your first task" }));
    await user.type(screen.getByRole("textbox", { name: "Task title" }), "Prepare a test plan");
    await user.type(screen.getByRole("textbox", { name: /Tags/ }), "testing, quality");
    await user.type(screen.getByRole("textbox", { name: /Subtasks/ }), "List edge cases");
    fireEvent.submit(screen.getByRole("button", { name: "Create task" }).closest("form")!);

    expect(props.onSave).toHaveBeenCalledWith(null, expect.objectContaining({
      title: "Prepare a test plan",
      tags: ["testing", "quality"],
      subtasks: [expect.objectContaining({ title: "List edge cases", completed: false })]
    }));
  });

  it("links selected goals and skills when saving a task", async () => {
    const user = userEvent.setup();
    const { props } = renderWorkspace({
      tasks: [],
      goals: [{ id: "goal-1", title: "Improve testing practice", status: "active" }],
      skills: [{ id: "skill-1", name: "TypeScript" }]
    });

    await user.click(screen.getByRole("button", { name: "Create your first task" }));
    await user.type(screen.getByRole("textbox", { name: "Task title" }), "Add API tests");
    await user.click(screen.getByRole("checkbox", { name: /Improve testing practice/ }));
    await user.click(screen.getByRole("checkbox", { name: /TypeScript/ }));
    fireEvent.submit(screen.getByRole("button", { name: "Create task" }).closest("form")!);

    expect(props.onSave).toHaveBeenCalledWith(null, expect.objectContaining({
      goalIds: ["goal-1"],
      skillIds: ["skill-1"]
    }));
  });

  it("remembers a selected workspace view per user", async () => {
    const user = userEvent.setup();
    const { container } = renderWorkspace();

    await user.click(screen.getByRole("button", { name: "Board view" }));
    expect(window.localStorage.getItem("internshipos.tasks.view.user-1")).toBe("board");
    expect(screen.getByRole("button", { name: "Board view" })).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelector(".tasks-board")).toBeInTheDocument();
  });

  it("uses calendar dates to prefill a new task deadline", async () => {
    const user = userEvent.setup();
    const { container } = renderWorkspace();

    await user.click(screen.getByRole("button", { name: "Calendar view" }));
    expect(screen.getByRole("heading", { name: "December 2026" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add task due Dec 6" }));

    expect(container.querySelector<HTMLInputElement>('input[name="dueDate"]')?.value).toBe("2026-12-06");
  });

  it("reveals calendar tasks hidden beyond the first three", async () => {
    const user = userEvent.setup();
    const tasks = [1, 2, 3, 4].map((number) => ({
      ...task,
      id: `task-${number}`,
      title: number === 4 ? "Overflow task" : `Calendar task ${number}`,
      dueDate: "2026-12-06"
    }));
    renderWorkspace({ tasks });
    await user.click(screen.getByRole("button", { name: "Calendar view" }));

    const revealButton = screen.getByRole("button", { name: "Show 1 more task for Dec 6" });
    expect(screen.queryByRole("button", { name: "Overflow task" })).not.toBeInTheDocument();
    await user.click(revealButton);
    expect(revealButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "Overflow task" })).toBeInTheDocument();
  });

  it("allows a reschedule reason when the editor inherits the same calendar date", async () => {
    const user = userEvent.setup();
    const { props, container } = renderWorkspace();

    await user.click(screen.getByRole("button", { name: "Calendar view" }));
    await user.click(screen.getByRole("button", { name: "Add task due Dec 6" }));
    await user.type(screen.getByRole("textbox", { name: "Task title" }), "Prepare a test plan");
    fireEvent.submit(screen.getByRole("button", { name: "Create task" }).closest("form")!);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Create a task" })).not.toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Review API documentation" }));
    const reason = screen.getByRole("textbox", { name: /Reschedule reason/ });
    const dueDateInput = container.querySelector<HTMLInputElement>('.tasks-form input[name="dueDate"]');
    expect(dueDateInput).not.toBeNull();
    fireEvent.change(dueDateInput!, { target: { value: "2026-12-07" } });
    expect(dueDateInput).toHaveValue("2026-12-07");
    await user.type(reason, "Move to the next day");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(props.onSave).toHaveBeenCalledTimes(2));

    expect(props.onSave).toHaveBeenLastCalledWith("task-1", expect.objectContaining({
      dueDate: "2026-12-07",
      rescheduleReason: "Move to the next day"
    }));
  });
});