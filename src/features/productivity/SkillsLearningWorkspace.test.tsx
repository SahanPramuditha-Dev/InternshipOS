import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { ConfirmProvider } from "../../app/ConfirmProvider";
import type { Internship } from "../internship/internshipService";
import { SkillsLearningWorkspace } from "./SkillsLearningWorkspace";

const mocks = vi.hoisted(() => ({
  listSkillsPage: vi.fn(),
  listAllSkills: vi.fn(),
  listLearningActivitiesPage: vi.fn(),
  listLearningActivitiesInRange: vi.fn(),
  getLearningActivityCount: vi.fn(),
  getSkillOverviewSummary: vi.fn(),
  listLearningPaths: vi.fn(),
  listSkillAssessmentsPage: vi.fn(),
  listSkillEvidencePage: vi.fn(),
  createSkill: vi.fn(),
  createLearningActivity: vi.fn(),
  updateLearningActivity: vi.fn(),
  deleteLearningActivity: vi.fn(),
  createLearningPath: vi.fn(),
  createSkillEvidence: vi.fn(),
  deleteSkillEvidence: vi.fn(),
  recordSkillAssessment: vi.fn(),
  updateSkill: vi.fn(),
  updateLearningPath: vi.fn(),
  setSkillArchived: vi.fn()
}));

vi.mock("../../lib/firebase/client", () => ({
  getFirebaseClient: vi.fn(async () => ({ getFirestore: () => ({}) }))
}));

vi.mock("./skillsLearningService", () => mocks);

const internship = {
  id: "internship-1",
  company: "Example",
  startDate: "2026-01-01",
  plannedEndDate: "2026-12-31"
} as Internship;

const skill = {
  id: "skill-react",
  name: "React",
  category: "Technical",
  description: "Build interactive user interfaces.",
  startingLevel: 1,
  currentLevel: 3,
  targetLevel: 4,
  lastAssessedDate: "2026-12-01",
  lastPractisedDate: "2026-12-04",
  status: "practising" as const,
  archived: false,
  evidenceCount: 2,
  revision: 1
};
const activity = {
  id: "activity-1",
  title: "React workshop",
  description: "Practised components.",
  skillIds: ["skill-react"],
  activityType: "workshop" as const,
  customType: "",
  activityDate: "2026-12-04",
  durationMinutes: 90,
  resourceUrl: "https://example.com/workshop",
  keyTakeaways: "Keep components focused.",
  practicalApplication: "Applied the pattern.",
  linkedTaskIds: ["task-1"],
  linkedJournalDates: ["2026-12-04"],
  revision: 1,
  learningPathId: ""
};
const learningPath = {
  id: "path-1",
  title: "Frontend foundations",
  description: "Build stronger frontend skills.",
  targetDate: "2027-01-30",
  skillIds: ["skill-react"],
  objectives: ["Build accessible components"],
  resources: ["https://example.com/guide"],
  milestones: [{ title: "Build a component", targetDate: "2027-01-10", status: "inProgress" as const }],
  completionCriteria: "Ship a reusable component.",
  status: "active" as const,
  revision: 1
};

function renderWorkspace() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<ConfirmProvider><MemoryRouter><QueryClientProvider client={queryClient}>
    <SkillsLearningWorkspace userId="user-1" internship={internship} today="2026-12-05" />
  </QueryClientProvider></MemoryRouter></ConfirmProvider>);
}

describe("SkillsLearningWorkspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listSkillsPage.mockResolvedValue({ items: [skill], nextCursor: null });
    mocks.listAllSkills.mockResolvedValue([skill]);
    mocks.listLearningActivitiesPage.mockResolvedValue({ items: [], nextCursor: null });
    mocks.listLearningActivitiesInRange.mockResolvedValue([]);
    mocks.getLearningActivityCount.mockResolvedValue(0);
    mocks.getSkillOverviewSummary.mockResolvedValue({ total: 1, activelyLearning: 1, withEvidence: 1 });
    mocks.listLearningPaths.mockResolvedValue([]);
    mocks.updateLearningPath.mockResolvedValue(undefined);
    mocks.updateLearningActivity.mockResolvedValue(undefined);
    mocks.deleteLearningActivity.mockResolvedValue(undefined);
    mocks.deleteSkillEvidence.mockResolvedValue(undefined);
    mocks.listSkillAssessmentsPage.mockResolvedValue({ items: [{
      id: "assessment-1",
      previousLevel: 2,
      currentLevel: 3,
      targetLevel: 4,
      assessedDate: "2026-12-01",
      reason: "Completed practical components independently.",
      confidence: 4,
      evidenceIds: [],
      createdAt: 1
    }], nextCursor: null });
    mocks.listSkillEvidencePage.mockResolvedValue({ items: [], nextCursor: null });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows real skill values and labels proficiency as self-assessed", async () => {
    renderWorkspace();

    expect(await screen.findByText("React")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add skill" })).toBeInTheDocument();
    expect(screen.getByText("Intermediate")).toBeInTheDocument();
    expect(screen.getByText("Skills with evidence")).toBeInTheDocument();
    expect(screen.getByText("Proficiency is self-assessed, never inferred from hours.")).toBeInTheDocument();
  });

  it("opens a skill detail and shows its preserved assessment history", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await user.click(await screen.findByRole("button", { name: "Open React skill details" }));
    await user.click(screen.getByRole("tab", { name: "Development history" }));

    expect(await screen.findByText("Completed practical components independently.")).toBeInTheDocument();
    expect(screen.getByText("Basic → Intermediate")).toBeInTheDocument();
    expect(mocks.listSkillAssessmentsPage).toHaveBeenCalledWith({}, "user-1", "internship-1", "skill-react", null);
  });

  it("loads older assessment pages without losing the existing history", async () => {
    const cursor = {} as QueryDocumentSnapshot;
    const earlierAssessment = {
      id: "assessment-1",
      previousLevel: 2,
      currentLevel: 3,
      targetLevel: 4,
      assessedDate: "2026-12-01",
      reason: "Completed practical components independently.",
      confidence: 4,
      evidenceIds: ["evidence-1"],
      createdAt: 1
    };
    mocks.listSkillAssessmentsPage
      .mockResolvedValueOnce({ items: [earlierAssessment], nextCursor: cursor })
      .mockResolvedValueOnce({ items: [{ ...earlierAssessment, id: "assessment-older", assessedDate: "2026-11-01" }], nextCursor: null });
    const user = userEvent.setup();
    const { container } = renderWorkspace();
    await user.click(await screen.findByRole("button", { name: "Open React skill details" }));
    await user.click(screen.getByRole("tab", { name: "Development history" }));
    expect(await screen.findByText("Evidence record IDs: evidence-1")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Load older assessments" }));
    await waitFor(() => expect(mocks.listSkillAssessmentsPage).toHaveBeenLastCalledWith({}, "user-1", "internship-1", "skill-react", cursor));
    await waitFor(() => expect(container.querySelectorAll(".skills-assessment-row time")).toHaveLength(2));
    expect(container.textContent).toContain("Nov 1, 2026");
  });

  it("searches skills beyond the first page", async () => {
    const vueSkill = { ...skill, id: "skill-vue", name: "Vue", category: "Frontend" };
    mocks.listAllSkills.mockResolvedValue([skill, vueSkill]);
    const user = userEvent.setup();
    renderWorkspace();
    await user.type(await screen.findByRole("textbox", { name: "Search skills" }), "Vue");

    expect(await screen.findByRole("button", { name: "Open Vue skill details" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open React skill details" })).not.toBeInTheDocument();
  });

  it("shows complete activity totals and skill categories in analytics", async () => {
    mocks.listLearningActivitiesInRange.mockResolvedValue([{
      id: "activity-1",
      title: "React workshop",
      description: "",
      skillIds: ["skill-react"],
      activityType: "workshop",
      customType: "",
      activityDate: "2026-12-04",
      durationMinutes: 90,
      resourceUrl: "",
      keyTakeaways: "",
      practicalApplication: "",
      linkedTaskIds: [],
      linkedJournalDates: [],
      revision: 1,
      learningPathId: ""
    }]);
    mocks.getLearningActivityCount.mockResolvedValue(1);
    const user = userEvent.setup();
    renderWorkspace();
    await user.click(await screen.findByRole("tab", { name: "Insights" }));

    expect(await screen.findByText(/all 1 matching activity record/)).toBeInTheDocument();
    expect(screen.getByText("Skills by category")).toBeInTheDocument();
    expect(screen.getByText("Weekly learning-time trend")).toBeInTheDocument();
    expect(screen.getAllByText("1h 30m").length).toBeGreaterThan(0);
  });

  it("offers a useful empty state and opens the add-skill form", async () => {
    mocks.listSkillsPage.mockResolvedValue({ items: [], nextCursor: null });
    const user = userEvent.setup();
    renderWorkspace();
    expect(await screen.findByText("Build your skills profile")).toBeInTheDocument();
    expect(screen.getByText("Set your target")).toBeInTheDocument();
    expect(screen.getByText("Link your evidence")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add skill" })).not.toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Add a skill" }));

    expect(screen.getByRole("dialog", { name: "Add a skill" })).toBeInTheDocument();
    expect(screen.getByLabelText("Skill name")).toBeInTheDocument();
    expect(screen.getByLabelText("Why are you at this level?")).toBeRequired();
  });

  it("records learning separately from a skill assessment", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await user.click(await screen.findByRole("tab", { name: /Learning activities/ }));
    expect(await screen.findAllByRole("button", { name: "Log learning" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Log activity" })).not.toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Log learning" }));

    expect(screen.getByRole("dialog", { name: "Log learning activity" })).toBeInTheDocument();
    expect(screen.getByText("Skills practised (up to 8)")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Activity title"), "React hooks practice");
    await user.click(screen.getByRole("checkbox", { name: "React" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.createLearningActivity).toHaveBeenCalledWith(
      {},
      "user-1",
      "internship-1",
      expect.objectContaining({ title: "React hooks practice", skillIds: ["skill-react"] })
    ));
    expect(mocks.recordSkillAssessment).not.toHaveBeenCalled();
  });

  it("edits activity details without changing linked records or practice dates", async () => {
    mocks.listLearningActivitiesPage.mockResolvedValue({ items: [activity], nextCursor: null });
    const user = userEvent.setup();
    renderWorkspace();
    await user.click(await screen.findByRole("tab", { name: /Learning activities/ }));
    expect(await screen.findByRole("button", { name: "Log activity" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Log learning" })).not.toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Edit React workshop" }));
    expect(screen.getByText("Linked records are kept unchanged while editing.")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Activity title"));
    await user.type(screen.getByLabelText("Activity title"), "React accessibility workshop");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mocks.updateLearningActivity).toHaveBeenCalledWith(
      {},
      "user-1",
      "internship-1",
      expect.objectContaining({
        id: "activity-1",
        title: "React accessibility workshop",
        skillIds: ["skill-react"],
        activityDate: "2026-12-04",
        linkedTaskIds: ["task-1"],
        linkedJournalDates: ["2026-12-04"]
      })
    ));
  });

  it("confirms before deleting an activity and calls the service", async () => {
    mocks.listLearningActivitiesPage.mockResolvedValue({ items: [activity], nextCursor: null });
    const user = userEvent.setup();
    renderWorkspace();
    await user.click(await screen.findByRole("tab", { name: /Learning activities/ }));
    await user.click(await screen.findByRole("button", { name: "Delete React workshop" }));
    await user.click(await screen.findByRole("button", { name: "Delete activity" }));

    await waitFor(() => expect(mocks.deleteLearningActivity).toHaveBeenCalledWith({}, "user-1", "internship-1", activity));
  });

  it("edits learning paths and exposes their resources and completion criteria", async () => {
    mocks.listLearningPaths.mockResolvedValue([learningPath]);
    const user = userEvent.setup();
    renderWorkspace();
    await user.click(await screen.findByRole("tab", { name: /Learning paths/ }));
    expect(await screen.findByRole("button", { name: "Create path" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create learning path" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "https://example.com/guide" })).toHaveAttribute("href", "https://example.com/guide");
    expect(screen.getByText("Ship a reusable component.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit path" }));
    await user.clear(screen.getByLabelText("Path title"));
    await user.type(screen.getByLabelText("Path title"), "Accessible frontend foundations");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mocks.updateLearningPath).toHaveBeenCalledWith(
      {},
      "user-1",
      "internship-1",
      expect.objectContaining({
        id: "path-1",
        revision: 1,
        title: "Accessible frontend foundations",
        milestones: [expect.objectContaining({ status: "inProgress" })]
      })
    ));
  });

  it("uses a single contextual action when there are no learning paths", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await user.click(await screen.findByRole("tab", { name: /Learning paths/ }));

    expect(await screen.findAllByRole("button", { name: "Create learning path" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Create path" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create learning path" }));
    expect(screen.getByRole("dialog", { name: "Create learning path" })).toBeInTheDocument();
  });

  it("archives learning paths from the roadmap and preserves the record", async () => {
    mocks.listLearningPaths.mockResolvedValue([learningPath]);
    const user = userEvent.setup();
    renderWorkspace();
    await user.click(await screen.findByRole("tab", { name: /Learning paths/ }));
    await user.click(screen.getByRole("button", { name: "Archive" }));

    await waitFor(() => expect(mocks.updateLearningPath).toHaveBeenCalledWith(
      {},
      "user-1",
      "internship-1",
      expect.objectContaining({ id: "path-1", status: "archived" })
    ));
  });

  it("links an optional private attachment to original evidence metadata", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await user.click(await screen.findByRole("button", { name: "Open React skill details" }));
    await user.click(screen.getByRole("tab", { name: "Evidence" }));
    await user.click((await screen.findAllByRole("button", { name: "Link evidence" }))[0]!);

    await user.type(screen.getByLabelText("Original record ID or URL"), "task-42");
    await user.type(screen.getByLabelText("Evidence title"), "Implemented accessible form controls");
    const file = new window.File(["evidence"], "form-proof.pdf", { type: "application/pdf" });
    const fileInput = screen.getByLabelText("Attachment (optional, max 10 MB)");
    await user.upload(fileInput, file);
    expect((fileInput as HTMLInputElement).files?.[0]).toBe(file);
    const formElement = screen.getByRole("dialog", { name: "Link evidence" }).querySelector("form")!;
    await user.click(formElement.querySelector('button[type="submit"]')!);

    await waitFor(() => expect(mocks.createSkillEvidence).toHaveBeenCalledWith(
      {},
      "user-1",
      "internship-1",
      "skill-react",
      expect.objectContaining({ sourceId: "task-42", title: "Implemented accessible form controls" }),
      file
    ));
  });

  it("removes an evidence link only after confirmation and preserves the source", async () => {
    mocks.listSkillEvidencePage.mockResolvedValue({
      items: [{
        id: "evidence-1",
        sourceType: "task",
        sourceId: "task-42",
        title: "Implemented accessible form controls",
        date: "2026-12-04",
        description: "",
        resourceUrl: ""
      }],
      nextCursor: null
    });
    const user = userEvent.setup();
    renderWorkspace();
    await user.click(await screen.findByRole("button", { name: "Open React skill details" }));
    await user.click(screen.getByRole("tab", { name: "Evidence" }));
    await user.click(await screen.findByRole("button", { name: "Remove Implemented accessible form controls evidence" }));
    await user.click(await screen.findByRole("button", { name: "Remove link" }));

    await waitFor(() => expect(mocks.deleteSkillEvidence).toHaveBeenCalledWith({}, "user-1", "internship-1", "skill-react", "evidence-1"));
  });

  it("loads additional evidence pages on demand", async () => {
    const cursor = {} as QueryDocumentSnapshot;
    mocks.listSkillEvidencePage
      .mockResolvedValueOnce({
        items: [{
          id: "evidence-1",
          sourceType: "certificate",
          sourceId: "",
          title: "First certificate",
          date: "2026-12-04",
          description: "",
          resourceUrl: ""
        }],
        nextCursor: cursor
      })
      .mockResolvedValueOnce({
        items: [{
          id: "evidence-2",
          sourceType: "certificate",
          sourceId: "",
          title: "Second certificate",
          date: "2026-12-03",
          description: "",
          resourceUrl: ""
        }],
        nextCursor: null
      });
    const user = userEvent.setup();
    renderWorkspace();
    await user.click(await screen.findByRole("button", { name: "Open React skill details" }));
    await user.click(screen.getByRole("tab", { name: "Evidence" }));

    expect(await screen.findByText("First certificate")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Load more evidence" }));
    expect(await screen.findByText("Second certificate")).toBeInTheDocument();
    expect(mocks.listSkillEvidencePage).toHaveBeenLastCalledWith({}, "user-1", "internship-1", "skill-react", cursor);
  });
});
