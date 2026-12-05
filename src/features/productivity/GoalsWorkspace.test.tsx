import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { GoalsWorkspace, type GoalInput } from "./GoalsWorkspace";
import type { DashboardGoal, GoalMilestone } from "./dashboardService";
import type { Task } from "./productivityService";

const mocks = vi.hoisted(() => ({
  listTaskPage: vi.fn(),
  listDashboardSkills: vi.fn()
}));

vi.mock("../../lib/firebase/client", () => ({
  getFirebaseClient: vi.fn(async () => ({ getFirestore: () => ({}) }))
}));

vi.mock("./productivityService", () => ({
  getTaskById: vi.fn(async () => null),
  listTaskPage: mocks.listTaskPage,
  listTasksForGoal: vi.fn(async () => [])
}));

vi.mock("./dashboardService", () => ({
  listDashboardSkills: mocks.listDashboardSkills
}));

const taskOption: Task = {
  id: "task-1", searchTitle: "review api", title: "Review API documentation", description: "",
  category: "Learning", priority: "medium", startDate: "2026-12-05", dueDate: "2026-12-06",
  status: "todo", source: "self", assigner: "", instructions: "", expectedOutcome: "",
  evidenceLinks: [], notes: "", estimatedMinutes: null, parentTaskId: null, blockerIds: [],
  tags: [], subtasks: [], goalIds: [], skillIds: [], projectId: null, responsibilityId: null,
  archivedAt: null, completedAt: null, createdAt: null, updatedAt: null, revision: 1
};

const skillOption = {
  id: "skill-1", name: "TypeScript", startingLevel: 1, currentLevel: 2, targetLevel: 4,
  lastAssessedDate: null, revision: 1
};

const milestone: GoalMilestone = {
  id: "milestone-1",
  title: "Add keyboard navigation",
  description: "Support keyboard users throughout the page.",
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
};

const goal: DashboardGoal = {
  id: "goal-1",
  title: "Ship an accessible project page",
  description: "Deliver a responsive page with keyboard support.",
  category: "Project delivery",
  priority: "high",
  startDate: "2026-12-05",
  targetDate: "2026-12-20",
  completedAt: null,
  status: "in_progress",
  successCriteria: ["Keyboard navigation works"],
  expectedOutcome: "A usable project page.",
  skillIds: [],
  internshipObjectiveIds: [],
  projectId: null,
  notes: "",
  resources: [],
  milestones: [milestone],
  revision: 1
};

function renderGoals(overrides: {
  goals?: DashboardGoal[];
  onSave?: (value: GoalInput) => Promise<boolean>;
} = {}) {
  const onSave = overrides.onSave ?? vi.fn().mockResolvedValue(true);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    onSave,
    ...render(<QueryClientProvider client={queryClient}><MemoryRouter>
      <GoalsWorkspace
        userId="user-1"
        internshipId="internship-1"
        goals={overrides.goals ?? [goal]}
        today="2026-12-05"
        saving={false}
        error=""
        hasNextPage={false}
        loadingMore={false}
        onSave={onSave}
        onLoadMore={vi.fn()}
        onLinkTask={vi.fn().mockResolvedValue(true)}
      />
    </MemoryRouter></QueryClientProvider>)
  };
}

describe("GoalsWorkspace", () => {
  beforeEach(() => {
    mocks.listTaskPage.mockReset().mockResolvedValue({ items: [taskOption], nextCursor: null });
    mocks.listDashboardSkills.mockReset().mockResolvedValue([skillOption]);
  });

  afterEach(cleanup);

  it("creates a goal with measurable dates and milestones", async () => {
    const user = userEvent.setup();
    const { onSave } = renderGoals({ goals: [] });
    expect(screen.queryByRole("button", { name: "Create goal" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create your first goal" }));
    fireEvent.change(screen.getByLabelText("Goal title"), { target: { value: "Build a project portfolio" } });
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Collect internship work into a clear portfolio." } });
    fireEvent.change(screen.getByLabelText("Target date"), { target: { value: "2026-12-30" } });
    await user.click(screen.getByRole("button", { name: "Add milestone" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Milestone 1 title" }), { target: { value: "Choose two project examples" } });
    await user.click(screen.getAllByRole("button", { name: "Create goal" }).at(-1)!);

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      title: "Build a project portfolio",
      description: "Collect internship work into a clear portfolio.",
      category: "Technical development",
      startDate: "2026-12-05",
      targetDate: "2026-12-30",
      status: "not_started",
      milestones: [expect.objectContaining({
        title: "Choose two project examples",
        status: "not_started",
        completed: false,
        order: 0
      })]
    }));
  });

  it("links milestones and goals to readable task and skill records", async () => {
    const user = userEvent.setup();
    const { onSave } = renderGoals({ goals: [] });
    await user.click(screen.getByRole("button", { name: "Create your first goal" }));
    fireEvent.change(screen.getByLabelText("Goal title"), { target: { value: "Improve frontend delivery" } });
    fireEvent.change(screen.getByLabelText("Target date"), { target: { value: "2026-12-30" } });
    await user.click(screen.getByRole("button", { name: "Add milestone" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Milestone 1 title" }), { target: { value: "Review the implementation" } });

    const goalSkills = Array.from(screen.getByRole("combobox", { name: "Add to Related skills" }).parentElement?.querySelectorAll("select") ?? []).at(-1);
    const milestoneTasks = Array.from(screen.getByRole("combobox", { name: "Add to Milestone 1 tasks" }).parentElement?.querySelectorAll("select") ?? []).at(-1);
    const milestoneSkills = Array.from(screen.getByRole("combobox", { name: "Add to Milestone 1 skills" }).parentElement?.querySelectorAll("select") ?? []).at(-1);
    expect(goalSkills).not.toBeNull();
    expect(milestoneTasks).not.toBeNull();
    expect(milestoneSkills).not.toBeNull();
    await waitFor(() => {
      expect(mocks.listTaskPage).toHaveBeenCalled();
      expect(mocks.listDashboardSkills).toHaveBeenCalled();
    });
    await expect(mocks.listTaskPage.mock.results[0]?.value).resolves.toEqual({ items: [taskOption], nextCursor: null });
    await waitFor(() => {
      expect(milestoneTasks!.querySelector('option[value="task-1"]')).toBeInTheDocument();
      expect(milestoneSkills!.querySelector('option[value="skill-1"]')).toBeInTheDocument();
      expect(goalSkills!.querySelector('option[value="skill-1"]')).toBeInTheDocument();
    });
    fireEvent.change(goalSkills!, { target: { value: "skill-1" } });
    fireEvent.change(milestoneTasks!, { target: { value: "task-1" } });
    fireEvent.change(milestoneSkills!, { target: { value: "skill-1" } });
    await user.click(screen.getAllByRole("button", { name: "Create goal" }).at(-1)!);

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      skillIds: ["skill-1"],
      milestones: [expect.objectContaining({
        title: "Review the implementation",
        taskIds: ["task-1"],
        skillIds: ["skill-1"]
      })]
    }));
  });

  it("searches milestones and marks completion without merging progress measures", async () => {
    const user = userEvent.setup();
    const { onSave } = renderGoals();
    await user.type(screen.getByRole("textbox", { name: "Search goals" }), "keyboard");

    const card = screen.getByRole("button", { name: "Open goal details for Ship an accessible project page" })
      .closest<HTMLElement>(".goal-card");
    expect(card).not.toBeNull();
    await user.click(within(card!).getByRole("button", { name: "Open goal details for Ship an accessible project page" }));
    await user.click(screen.getByRole("tab", { name: "Milestones" }));
    await user.click(screen.getByRole("button", { name: /Add keyboard navigation/ }));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      ...goal,
      milestones: [expect.objectContaining({
        ...milestone,
        completed: true,
        status: "completed",
        completedAt: "2026-12-05"
      })]
    }));
  });

  it("filters loaded goals by status", async () => {
    renderGoals({ goals: [
      goal,
      { ...goal, id: "goal-2", title: "Complete final evaluation", status: "completed" }
    ] });

    const statusSelect = screen.getByRole("combobox", { name: "Filter by status" })
      .parentElement?.querySelector("select");
    expect(statusSelect).not.toBeNull();
    fireEvent.change(statusSelect!, { target: { value: "completed" } });
    expect(screen.getByRole("button", { name: "Open goal details for Complete final evaluation" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open goal details for Ship an accessible project page" })).not.toBeInTheDocument();
  });

  it("edits a goal while preserving unrelated milestone fields", async () => {
    const user = userEvent.setup();
    const { onSave } = renderGoals();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const title = screen.getByRole("textbox", { name: "Goal title" });
    fireEvent.change(title, { target: { value: "Deliver an accessible project page" } });
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      ...goal,
      title: "Deliver an accessible project page",
      milestones: [milestone]
    }));
  });

  it("archives the existing goal record", async () => {
    const user = userEvent.setup();
    const { onSave } = renderGoals();
    await user.click(screen.getByRole("button", { name: `Archive ${goal.title}` }));
    expect(onSave).toHaveBeenCalledWith({ ...goal, status: "archived", completedAt: null });
  });

  it("excludes completed, archived, and cancelled goals from upcoming deadlines", () => {
    const openGoal = { ...goal, targetDate: "2026-12-18" };
    const closedGoals = (["completed", "archived", "cancelled"] as const).map((status) => ({
      ...goal,
      id: `goal-${status}`,
      title: `${status} goal`,
      status,
      targetDate: "2026-12-10",
      milestones: [{ ...milestone, id: `milestone-${status}`, targetDate: "2026-12-10" }]
    }));
    renderGoals({ goals: [openGoal, ...closedGoals] });

    const deadlineMetric = screen.getByText("Upcoming deadlines").closest("article");
    expect(deadlineMetric).toHaveTextContent("2");

    const upcomingTargets = screen.getByRole("heading", { name: "Upcoming targets" }).parentElement!;
    expect(within(upcomingTargets).getByText(openGoal.title)).toBeInTheDocument();
    for (const closedGoal of closedGoals) {
      expect(within(upcomingTargets).queryByText(closedGoal.title)).not.toBeInTheDocument();
    }
  });
});
