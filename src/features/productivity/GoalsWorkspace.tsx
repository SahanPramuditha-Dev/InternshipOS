import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  Archive, ArrowDown, ArrowUp, CalendarDays, Check, ChevronRight, Circle, Clock3,
  Download, ExternalLink, Plus, Search, Target, X
} from "lucide-react";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { AppSelect } from "../../app/AppSelect";
import { useModalFocus } from "../../app/useModalFocus";
import { getFirebaseClient } from "../../lib/firebase/client";
import type { Task } from "./productivityService";
import { getTaskById, listTaskPage, listTasksForGoal } from "./productivityService";
import {
  listDashboardSkills,
  type DashboardGoal,
  type GoalMilestone,
  type GoalPriority,
  type GoalStatus
} from "./dashboardService";
import {
  createGoalCheckIn,
  createGoalEvidence,
  downloadGoalEvidence,
  listGoalActivity,
  listGoalCheckIns,
  listGoalEvidence,
  type GoalActivity,
  type GoalCheckIn,
  type GoalEvidence,
  type GoalEvidenceType
} from "./goalsService";

type GoalView = "cards" | "list" | "timeline" | "progress";
type GoalTab = "overview" | "milestones" | "tasks" | "skills" | "evidence" | "activity";
type GoalDraft = Omit<DashboardGoal, "id" | "revision"> & { customCategory: string };
export type GoalInput = Omit<DashboardGoal, "id" | "revision"> | DashboardGoal;

const categories = [
  "Technical development", "Professional development", "Project delivery", "Learning and certifications",
  "Communication and teamwork", "Career development"
];
const goalStatuses: Array<{ value: Exclude<GoalStatus, "active">; label: string }> = [
  { value: "not_started", label: "Not started" },
  { value: "in_progress", label: "In progress" },
  { value: "at_risk", label: "At risk" },
  { value: "completed", label: "Completed" },
  { value: "paused", label: "Paused" },
  { value: "cancelled", label: "Cancelled" },
  { value: "archived", label: "Archived" }
];
const priorities: GoalPriority[] = ["low", "medium", "high", "urgent"];
const tabs: Array<{ id: GoalTab; label: string }> = [
  { id: "overview", label: "Overview" }, { id: "milestones", label: "Milestones" },
  { id: "tasks", label: "Tasks" }, { id: "skills", label: "Skills" },
  { id: "evidence", label: "Evidence" }, { id: "activity", label: "Activity" }
];
const evidenceTypes: Array<{ value: GoalEvidenceType; label: string }> = [
  { value: "task", label: "Task" }, { value: "journal", label: "Journal entry" },
  { value: "skill", label: "Skill" }, { value: "project", label: "Project" },
  { value: "certificate", label: "Certificate" }, { value: "deliverable", label: "Deliverable" },
  { value: "feedback", label: "Supervisor feedback" }, { value: "document", label: "Document" },
  { value: "link", label: "Link" }
];

export function GoalsWorkspace({
  userId, internshipId, goals, today, saving, error, hasNextPage, loadingMore,
  onSave, onLoadMore, onLinkTask
}: {
  userId: string;
  internshipId: string;
  goals: DashboardGoal[];
  today: string;
  saving: boolean;
  error: string;
  hasNextPage: boolean;
  loadingMore: boolean;
  onSave: (goal: GoalInput) => Promise<boolean>;
  onLoadMore: () => void;
  onLinkTask: (taskId: string, goalId: string, linked: boolean) => Promise<boolean>;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [view, setView] = useState<GoalView>("cards");
  const [analyticsRange, setAnalyticsRange] = useState<"month" | "all">("all");
  const [editor, setEditor] = useState<DashboardGoal | null | undefined>();
  const [draft, setDraft] = useState<GoalDraft>(emptyDraft(today));
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get("goalId"));
  const [tab, setTab] = useState<GoalTab>("overview");
  const [taskToLink, setTaskToLink] = useState("");
  const [message, setMessage] = useState("");
  const [feedbackError, setFeedbackError] = useState("");
  const selectedGoal = goals.find((goal) => goal.id === selectedId) ?? null;
  const editorDialogRef = useRef<HTMLFormElement | null>(null);
  const detailDialogRef = useRef<HTMLElement | null>(null);
  useModalFocus(editorDialogRef, editor !== undefined, () => setEditor(undefined));
  useModalFocus(detailDialogRef, selectedGoal && editor === undefined ? selectedGoal.id : null, closeDetail);

  const categoryOptions = useMemo(() => [...new Set([...categories, ...goals.map((goal) => goal.category)])]
    .filter(Boolean).sort(), [goals]);
  const visibleGoals = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return goals.filter((goal) => {
      if (statusFilter !== "all" && normalizeStatus(goal.status) !== statusFilter) return false;
      if (categoryFilter !== "all" && goal.category !== categoryFilter) return false;
      if (priorityFilter !== "all" && goal.priority !== priorityFilter) return false;
      return !needle || [
        goal.title, goal.description, goal.category, ...goal.successCriteria,
        ...goal.milestones.map((milestone) => `${milestone.title} ${milestone.description}`)
      ].join(" ").toLocaleLowerCase().includes(needle);
    }).sort((left, right) => (left.targetDate ?? "9999-12-31").localeCompare(right.targetDate ?? "9999-12-31"));
  }, [categoryFilter, goals, priorityFilter, search, statusFilter]);
  const activeCount = goals.filter((goal) => ["not_started", "in_progress", "at_risk"].includes(normalizeStatus(goal.status))).length;
  const allGoalSkillIds = (goal: DashboardGoal) => [...new Set([
    ...goal.skillIds, ...goal.milestones.flatMap((milestone) => milestone.skillIds)
  ])];
  const hasLinkedSkills = goals.some((goal) => allGoalSkillIds(goal).length > 0);
  const completedCount = goals.filter((goal) => goal.status === "completed").length;
  const completedMilestones = goals.reduce((sum, goal) =>
    sum + goal.milestones.filter((milestone) => milestone.status === "completed" || milestone.completed).length, 0);
  const milestoneTotal = goals.reduce((sum, goal) => sum + goal.milestones.length, 0);
  const goalsWithUpcomingWork = goals.filter((goal) => {
    const status = normalizeStatus(goal.status);
    return status !== "completed" && status !== "archived" && status !== "cancelled";
  });
  const upcomingWindowEnd = addDays(today, 14);
  const upcoming = goalsWithUpcomingWork.reduce((sum, goal) => sum
    + Number(Boolean(goal.targetDate && goal.targetDate >= today && goal.targetDate <= upcomingWindowEnd))
    + goal.milestones.filter((milestone) => milestone.status !== "completed" && !milestone.completed && milestone.targetDate
      && milestone.targetDate >= today && milestone.targetDate <= upcomingWindowEnd).length, 0);

  const skillsQuery = useQuery({
    queryKey: ["goals-linked-skills", userId, internshipId],
    enabled: hasLinkedSkills || editor !== undefined,
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      return listDashboardSkills(await client.getFirestore(), userId, internshipId);
    }
  });
  const linkedTasksQuery = useQuery({
    queryKey: ["goal-detail-tasks", userId, internshipId, selectedId],
    enabled: Boolean(selectedGoal),
    queryFn: async () => {
      if (!selectedGoal) return [];
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      const linked = await listTasksForGoal(firestore, userId, internshipId, selectedGoal.id);
      const linkedIds = new Set(linked.map((task) => task.id));
      const milestoneIds = [...new Set(selectedGoal.milestones.flatMap((milestone) => milestone.taskIds))]
        .filter((id) => !linkedIds.has(id)).slice(0, 20);
      const milestoneTasks = await Promise.all(milestoneIds.map((id) =>
        getTaskById(firestore, userId, internshipId, id)
      ));
      return [...linked, ...milestoneTasks.filter((task): task is Task => task !== null)];
    }
  });
  const availableTasksQuery = useQuery({
    queryKey: ["goal-task-picker", userId, internshipId],
    enabled: Boolean(selectedGoal && tab === "tasks"),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      return listTaskPage(await client.getFirestore(), userId, internshipId, null);
    }
  });
  const milestoneTaskOptionsQuery = useInfiniteQuery({
    queryKey: ["goal-milestone-task-options", userId, internshipId],
    enabled: editor !== undefined,
    initialPageParam: null as QueryDocumentSnapshot | null,
    queryFn: async ({ pageParam }) => {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      return listTaskPage(await client.getFirestore(), userId, internshipId, pageParam);
    },
    getNextPageParam: (page) => page.nextCursor
  });
  const milestoneTaskOptions = (milestoneTaskOptionsQuery.data?.pages.flatMap((page) => page.items) ?? [])
    .filter((task) => !task.archivedAt && task.status !== "cancelled")
    .map((task) => ({ id: task.id, label: task.title }));
  const milestoneSkillOptions = (skillsQuery.data ?? [])
    .filter((skill) => !skill.archived)
    .map((skill) => ({ id: skill.id, label: skill.name }));
  const checkInsQuery = useInfiniteQuery({
    queryKey: ["goal-checkins", userId, internshipId, selectedId],
    enabled: Boolean(selectedGoal && tab === "activity"),
    initialPageParam: null as QueryDocumentSnapshot | null,
    queryFn: async ({ pageParam }) => {
      const client = await getFirebaseClient();
      if (!client || !selectedGoal) throw new Error("Your session is no longer available.");
      return listGoalCheckIns(await client.getFirestore(), userId, internshipId, selectedGoal.id, pageParam);
    },
    getNextPageParam: (page) => page.nextCursor
  });
  const evidenceQuery = useInfiniteQuery({
    queryKey: ["goal-evidence", userId, internshipId, selectedId],
    enabled: Boolean(selectedGoal && (tab === "evidence" || tab === "activity")),
    initialPageParam: null as QueryDocumentSnapshot | null,
    queryFn: async ({ pageParam }) => {
      const client = await getFirebaseClient();
      if (!client || !selectedGoal) throw new Error("Your session is no longer available.");
      return listGoalEvidence(await client.getFirestore(), userId, internshipId, selectedGoal.id, pageParam);
    },
    getNextPageParam: (page) => page.nextCursor
  });
  const activityQuery = useInfiniteQuery({
    queryKey: ["goal-activity", userId, internshipId, selectedId],
    enabled: Boolean(selectedGoal && tab === "activity"),
    initialPageParam: null as QueryDocumentSnapshot | null,
    queryFn: async ({ pageParam }) => {
      const client = await getFirebaseClient();
      if (!client || !selectedGoal) throw new Error("Your session is no longer available.");
      return listGoalActivity(await client.getFirestore(), userId, internshipId, selectedGoal.id, pageParam);
    },
    getNextPageParam: (page) => page.nextCursor
  });

  useEffect(() => {
    const requested = searchParams.get("goalId");
    if (!requested) return;
    if (goals.some((goal) => goal.id === requested)) {
      setSelectedId(requested);
      setFeedbackError("");
    } else if (hasNextPage && !loadingMore) {
      onLoadMore();
    } else if (!hasNextPage && !loadingMore) {
      setFeedbackError("The linked goal could not be found in this internship.");
    }
  }, [goals, hasNextPage, loadingMore, onLoadMore, searchParams]);

  useEffect(() => {
    if (!selectedId || goals.some((goal) => goal.id === selectedId)) return;
    setSelectedId(null);
  }, [goals, selectedId]);

  function selectGoal(id: string) {
    setSelectedId(id);
    setTab("overview");
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set("goalId", id);
      return next;
    }, { replace: true });
  }

  function closeDetail() {
    setSelectedId(null);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("goalId");
      return next;
    }, { replace: true });
  }

  async function handleTaskLink(taskId: string, goalId: string, linked: boolean) {
    if (await onLinkTask(taskId, goalId, linked)) {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["goal-detail-tasks", userId, internshipId, goalId] }),
        queryClient.invalidateQueries({ queryKey: ["goal-task-picker", userId, internshipId] })
      ]);
      setTaskToLink("");
      return true;
    }
    return false;
  }

  function startCreate() {
    setMessage("");
    setDraft(emptyDraft(today));
    setEditor(null);
  }

  function startEdit(goal: DashboardGoal) {
    const normalized = normalizeStatus(goal.status);
    const customCategory = categories.includes(goal.category) ? "" : goal.category;
    setMessage("");
    setDraft({
      ...goal,
      status: normalized,
      startDate: goal.startDate || today,
      successCriteria: [...goal.successCriteria],
      skillIds: [...goal.skillIds],
      resources: [...goal.resources],
      milestones: goal.milestones.map((milestone) => ({ ...milestone })),
      customCategory
    });
    setEditor(goal);
  }

  async function submitGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const category = draft.customCategory.trim() || draft.category;
    const milestones = draft.milestones.map((milestone, index) => ({
      ...milestone,
      order: index,
      taskIds: [...new Set(splitLines(milestone.taskIds))],
      skillIds: [...new Set(splitLines(milestone.skillIds))],
      status: milestone.completed ? "completed" as const : milestone.status,
      completedAt: milestone.completed
        ? milestone.completedAt ?? today
        : milestone.status === "completed" ? milestone.completedAt ?? today : null
    }));
    const { customCategory: _customCategory, ...goalFields } = draft;
    const input = {
      ...goalFields,
      category,
      status: draft.status === "active" ? "in_progress" as const : draft.status,
      successCriteria: splitLines(draft.successCriteria),
      resources: splitLines(draft.resources),
      skillIds: [...new Set(splitLines(draft.skillIds))],
      milestones
    };
    if (!input.title.trim() || !input.category.trim() || !input.startDate || !input.targetDate
      || input.startDate > input.targetDate || input.successCriteria.length > 20
      || input.resources.length > 20 || input.skillIds.length > 20 || milestones.length > 20) {
      setMessage("Enter a title, category, valid date range, and no more than 20 items in each list.");
      return;
    }
    const value = editor ? { ...input, id: editor.id, revision: editor.revision } : input;
    if (await onSave(value)) {
      setEditor(undefined);
      setMessage(editor ? "Goal updated." : "Goal created.");
    }
  }

  async function changeStatus(goal: DashboardGoal, status: GoalStatus) {
    const completedAt = status === "completed" ? goal.completedAt ?? today
      : status === "archived" ? goal.completedAt : null;
    if (await onSave({ ...goal, status, completedAt })) setMessage(`Goal status changed to ${statusLabel(status)}.`);
  }

  async function toggleMilestone(goal: DashboardGoal, milestone: GoalMilestone) {
    const completed = milestone.status !== "completed";
    const milestones = goal.milestones.map((item) => item.id === milestone.id
      ? {
        ...item, completed, status: completed ? "completed" as const : "in_progress" as const,
        completedAt: completed ? today : null
      }
      : item);
    if (await onSave({ ...goal, milestones })) {
      setMessage(completed ? "Milestone completed." : "Milestone reopened.");
    }
  }

  async function recordCheckIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedGoal) return;
    const form = event.currentTarget;
    const data = new FormData(event.currentTarget);
    const input = {
      date: String(data.get("date") ?? ""),
      accomplishments: String(data.get("accomplishments") ?? ""),
      challenges: String(data.get("challenges") ?? ""),
      remainingWork: String(data.get("remainingWork") ?? ""),
      nextActions: String(data.get("nextActions") ?? ""),
      confidence: Number(data.get("confidence")),
      evidenceIds: String(data.get("evidenceIds") ?? "").split(",").map((id) => id.trim()).filter(Boolean)
    };
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      await createGoalCheckIn(await client.getFirestore(), userId, internshipId, selectedGoal.id, input);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["goal-checkins", userId, internshipId, selectedGoal.id] }),
        queryClient.invalidateQueries({ queryKey: ["goal-activity", userId, internshipId, selectedGoal.id] })
      ]);
      setFeedbackError("");
      setMessage("Progress check-in saved. Earlier check-ins remain in the history.");
      form.reset();
    } catch (reason) {
      setFeedbackError(readError(reason));
    }
  }

  async function addEvidence(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedGoal) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = {
      sourceType: String(data.get("sourceType")) as GoalEvidenceType,
      sourceId: String(data.get("sourceId") ?? ""),
      title: String(data.get("title") ?? ""),
      date: String(data.get("date") ?? ""),
      description: String(data.get("description") ?? ""),
      resourceUrl: String(data.get("resourceUrl") ?? "")
    };
    const attachment = data.get("attachment");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      if (!(attachment instanceof File) || attachment.size === 0) {
        await createGoalEvidence(firestore, userId, internshipId, selectedGoal.id, input);
      } else {
        await createGoalEvidence(firestore, userId, internshipId, selectedGoal.id, input, attachment);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["goal-evidence", userId, internshipId, selectedGoal.id] }),
        queryClient.invalidateQueries({ queryKey: ["goal-activity", userId, internshipId, selectedGoal.id] })
      ]);
      setFeedbackError("");
      setMessage("Evidence linked to this goal.");
      form.reset();
    } catch (reason) {
      setFeedbackError(readError(reason));
    }
  }

  const filteredMetrics = analyticsRange === "all" ? goals : goals.filter((goal) =>
    (goal.completedAt ?? goal.startDate) >= addDays(today, -30)
  );
  const statusCounts = goalStatuses.map((status) => ({
    ...status, count: filteredMetrics.filter((goal) => normalizeStatus(goal.status) === status.value).length
  }));
  const maxStatusCount = Math.max(1, ...statusCounts.map((status) => status.count));
  const categoryCounts = categoryOptions.map((category) => ({
    category, count: filteredMetrics.filter((goal) => goal.category === category).length
  })).filter((item) => item.count);

  return (
    <div className="goals-workspace">
      <header className="goals-intro">
        <div>
          <p className="goals-eyebrow">GOALS &amp; MILESTONES</p>
          <h2>Make your internship count.</h2>
          <p>Set meaningful objectives, break them into stages, and connect your daily work to professional growth.</p>
        </div>
        {goals.length > 0 && (
          <button className="goals-button goals-button--primary" type="button" onClick={startCreate}>
            <Plus size={16} aria-hidden="true" /> Create goal
          </button>
        )}
      </header>

      <section className="goals-metrics" aria-label="Goal summary">
        <Metric label="Active goals" value={activeCount} loaded={hasNextPage} />
        <Metric label="Completed goals" value={completedCount} loaded={hasNextPage} />
        <Metric label="Milestones completed" value={`${completedMilestones} / ${milestoneTotal}`} loaded={hasNextPage} />
        <Metric label="Upcoming deadlines" value={upcoming} loaded={hasNextPage} />
      </section>
      {message && <p className="goals-success" role="status">{message}</p>}
      {feedbackError && <p className="goals-error" role="alert">{feedbackError}</p>}
      {error && <div className="goals-error" role="alert"><p>{error}</p></div>}

      {goals.length === 0 && <section className="goals-empty">
        <span className="goals-empty__icon" aria-hidden="true"><Target size={19} /></span>
        <h2>Start with one meaningful goal</h2>
        <p>Choose an outcome you can observe, set a target date, and add milestones. You can connect tasks and skills as you go.</p>
        <button className="goals-button goals-button--primary" type="button" onClick={startCreate}><Plus size={15} /> Create your first goal</button>
      </section>}

      {goals.length > 0 && <section className="goals-analytics" aria-label="Goals analytics">
        <div className="goals-section-heading">
          <div><h3>Progress overview</h3><p>Counts and completion dates use the records currently loaded.</p></div>
          <AppSelect aria-label="Analytics date range" value={analyticsRange} onChange={(event) =>
            setAnalyticsRange(event.target.value as "month" | "all")
          }><option value="month">Last 30 days</option><option value="all">All loaded goals</option></AppSelect>
        </div>
        <div className="goals-analytics-grid">
          <section><h4>Goals by status</h4>{statusCounts.map((item) => <ProgressRow key={item.value} label={item.label} count={item.count} max={maxStatusCount} />)}</section>
          <section><h4>Goals by category</h4>{categoryCounts.length ? categoryCounts.map((item) =>
            <ProgressRow key={item.category} label={item.category} count={item.count} max={Math.max(1, ...categoryCounts.map((row) => row.count))} />
          ) : <p>No goal categories yet.</p>}</section>
          <section className="goals-analytics-wide"><h4>Milestone completion trend</h4><MonthlyMilestoneTrend goals={filteredMetrics} today={today} /></section>
          <section className="goals-analytics-wide"><h4>Upcoming targets</h4>
            {goalsWithUpcomingWork.flatMap((goal) => [
            ...(goal.targetDate && goal.targetDate >= today && goal.targetDate <= upcomingWindowEnd
              ? [{ key: goal.id, title: goal.title, date: goal.targetDate }]
              : []),
            ...goal.milestones.filter((milestone) => milestone.targetDate && milestone.targetDate >= today
              && milestone.targetDate <= upcomingWindowEnd && milestone.status !== "completed" && !milestone.completed)
                .map((milestone) => ({ key: `${goal.id}-${milestone.id}`, title: `${goal.title} · ${milestone.title}`, date: milestone.targetDate! }))
            ]).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5).map((item) =>
              <p className="goals-deadline-row" key={item.key}><span>{item.title}</span><time dateTime={item.date}>{formatDate(item.date)}</time></p>
            )}
          {!upcoming && <p>No upcoming targets.</p>}
          </section>
          <section className="goals-analytics-wide"><h4>Goal completion history</h4>
            {filteredMetrics.filter((goal) => goal.status === "completed" && goal.completedAt)
              .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")).slice(0, 5)
              .map((goal) => <p className="goals-deadline-row" key={goal.id}><span>{goal.title}</span><time dateTime={goal.completedAt!}>{formatDate(goal.completedAt!)}</time></p>)}
            {!filteredMetrics.some((goal) => goal.status === "completed" && goal.completedAt) && <p>No completed goals in this range.</p>}
          </section>
          <section className="goals-analytics-wide"><h4>Skills linked to goals</h4>
            {filteredMetrics.flatMap((goal) => allGoalSkillIds(goal).map((id) => ({ id, title: goal.title })))
              .slice(0, 8).map((item, index) => <p className="goals-deadline-row" key={`${item.id}-${index}`}>
                <span>{skillsQuery.data?.find((skill) => skill.id === item.id)?.name ?? item.id}</span><small>{item.title}</small></p>)}
            {!filteredMetrics.some((goal) => goal.skillIds.length) && <p>No skills linked yet.</p>}
          </section>
        </div>
      </section>}

      {goals.length > 0 && <div className="goals-toolbar">
        <label className="goals-search"><Search size={16} aria-hidden="true" /><span className="sr-only">Search goals</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search goals and milestones" />
        </label>
        <AppSelect aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="all">All statuses</option>{goalStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
        </AppSelect>
        <AppSelect aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
          <option value="all">All categories</option>{categoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}
        </AppSelect>
        <AppSelect aria-label="Filter by priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}>
          <option value="all">All priorities</option>{priorities.map((priority) => <option key={priority} value={priority}>{capitalize(priority)}</option>)}
        </AppSelect>
        <div className="goals-view-switch" role="group" aria-label="Goal view">
          {(["cards", "list", "timeline", "progress"] as GoalView[]).map((item) =>
            <button type="button" key={item} aria-pressed={view === item} onClick={() => setView(item)}>{capitalize(item)}</button>
          )}
        </div>
      </div>}
      {goals.length > 0 && hasNextPage && <p className="goals-result-hint">Search, analytics, and filters apply to loaded goals. Load more to include the rest.</p>}

      {goals.length === 0 ? null : visibleGoals.length ? (
        <div className={`goals-list goals-list--${view}`}>
          {visibleGoals.map((goal) => <GoalCard
            key={goal.id} goal={goal} today={today} view={view} saving={saving}
            onOpen={() => selectGoal(goal.id)} onEdit={() => startEdit(goal)}
            onStatusChange={(status) => void changeStatus(goal, status)}
            onArchive={() => void changeStatus(goal, "archived")}
          />)}
        </div>
      ) : <section className="goals-empty">
        <span className="goals-empty__icon" aria-hidden="true"><Target size={19} /></span>
        <h2>No goals match these filters</h2>
        <p>Try another search or choose a different status.</p>
      </section>}
      {hasNextPage && <button className="goals-load-more" type="button" disabled={loadingMore} onClick={onLoadMore}>{loadingMore ? "Loading…" : "Load more goals"}</button>}

      {editor !== undefined && <div className="goals-overlay goals-overlay--editor" onMouseDown={(event) => {
        if (event.target === event.currentTarget) setEditor(undefined);
      }}>
        <form ref={editorDialogRef} className="goals-editor goals-dialog" role="dialog" aria-modal="true" aria-labelledby="goal-editor-title" tabIndex={-1} onSubmit={(event) => void submitGoal(event)}>
          <div className="goals-section-heading"><div><p className="goals-eyebrow">{editor ? "REFINE YOUR OBJECTIVE" : "START WITH AN OUTCOME"}</p>
            <h2 id="goal-editor-title">{editor ? "Edit goal" : "Create a goal"}</h2></div>
            <button className="goals-icon-button" type="button" aria-label="Close goal form" onClick={() => setEditor(undefined)}><X size={17} /></button></div>
          <div className="goals-editor-fields">
            <label>Goal title<input data-dialog-initial-focus required maxLength={120} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="What outcome do you want to achieve?" /></label>
            <label>Description<textarea maxLength={2000} rows={3} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="Why does this matter?" /></label>
            <div className="goals-form-grid">
              <label>Category<AppSelect value={draft.customCategory ? "custom" : draft.category} onChange={(event) =>
                setDraft({ ...draft, category: event.target.value === "custom" ? "" : event.target.value, customCategory: event.target.value === "custom" ? draft.customCategory : "" })
              }>{categories.map((category) => <option key={category} value={category}>{category}</option>)}<option value="custom">Custom category…</option></AppSelect></label>
              {(!categories.includes(draft.category) || draft.customCategory) && <label>Custom category<input required maxLength={80} value={draft.customCategory} onChange={(event) => setDraft({ ...draft, customCategory: event.target.value })} /></label>}
              <label>Priority<AppSelect value={draft.priority} onChange={(event) => setDraft({ ...draft, priority: event.target.value as GoalPriority })}>{priorities.map((priority) => <option key={priority} value={priority}>{capitalize(priority)}</option>)}</AppSelect></label>
              <label>Status<AppSelect value={normalizeStatus(draft.status)} onChange={(event) => setDraft({ ...draft, status: event.target.value as GoalStatus })}>{goalStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</AppSelect></label>
              <label>Start date<input type="date" required value={draft.startDate} onChange={(event) => setDraft({ ...draft, startDate: event.target.value })} /></label>
              <label>Target date<input type="date" required value={draft.targetDate ?? ""} onChange={(event) => setDraft({ ...draft, targetDate: event.target.value || null })} /></label>
            </div>
            <label>Success criteria <span>One per line</span><textarea rows={3} maxLength={6000} value={draft.successCriteria.join("\n")} onChange={(event) => setDraft({ ...draft, successCriteria: event.target.value.split("\n") })} placeholder={"Build reusable components\nIntegrate an API"} /></label>
            <label>Expected outcome<textarea rows={2} maxLength={2000} value={draft.expectedOutcome} onChange={(event) => setDraft({ ...draft, expectedOutcome: event.target.value })} /></label>
            <RecordIdPicker
              label="Related skills"
              placeholder="Choose a skill to link"
              emptyMessage="No skills are available to link."
              selectedIds={draft.skillIds}
              options={milestoneSkillOptions}
              loading={skillsQuery.isLoading}
              error={skillsQuery.error ? readError(skillsQuery.error) : ""}
              onRetry={() => void skillsQuery.refetch()}
              onChange={(skillIds) => setDraft({ ...draft, skillIds })}
            />
            <label>Supporting resource URLs <span>One HTTPS URL per line</span><textarea rows={2} maxLength={4100} value={draft.resources.join("\n")} onChange={(event) => setDraft({ ...draft, resources: event.target.value.split("\n") })} /></label>
            <label>Notes<textarea rows={2} maxLength={3000} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></label>
          </div>
          <MilestoneEditor
            milestones={draft.milestones}
            today={today}
            taskOptions={milestoneTaskOptions}
            skillOptions={milestoneSkillOptions}
            tasksLoading={milestoneTaskOptionsQuery.isLoading}
            tasksError={milestoneTaskOptionsQuery.error ? readError(milestoneTaskOptionsQuery.error) : ""}
            tasksHasMore={milestoneTaskOptionsQuery.hasNextPage}
            tasksLoadingMore={milestoneTaskOptionsQuery.isFetchingNextPage}
            skillsLoading={skillsQuery.isLoading}
            skillsError={skillsQuery.error ? readError(skillsQuery.error) : ""}
            onRetryTasks={() => void milestoneTaskOptionsQuery.refetch()}
            onRetrySkills={() => void skillsQuery.refetch()}
            onLoadMoreTasks={() => void milestoneTaskOptionsQuery.fetchNextPage()}
            onChange={(milestones) => setDraft({ ...draft, milestones })}
          />
          {message && <p role="alert" className="goals-error">{message}</p>}
          <div className="goals-editor-actions"><button className="goals-button" type="button" onClick={() => setEditor(undefined)}>Cancel</button>
            <button className="goals-button goals-button--primary" type="submit" disabled={saving}>{saving ? "Saving…" : editor ? "Save changes" : "Create goal"}</button></div>
        </form>
      </div>}

      {selectedGoal && <div className="goals-overlay goals-overlay--detail" inert={editor !== undefined} onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeDetail();
      }}>
        <section ref={detailDialogRef} className="goals-detail goals-dialog" role="dialog" aria-modal="true" aria-labelledby="goal-detail-title" tabIndex={-1}>
          <header className="goals-detail-header"><div><p className="goals-eyebrow">{selectedGoal.category}</p><h2 id="goal-detail-title">{selectedGoal.title}</h2></div>
            <button className="goals-icon-button" type="button" aria-label="Close goal details" onClick={closeDetail}><X size={17} /></button></header>
          <nav className="goals-detail-tabs" role="tablist" aria-label="Goal details">{tabs.map((item) =>
            <button key={item.id} id={`goal-tab-${item.id}`} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)}>{item.label}</button>
          )}</nav>
          <div className="goals-detail-content" role="tabpanel" aria-labelledby={`goal-tab-${tab}`}>
            {tab === "overview" && <section className="goals-detail-panel">
              <div className="goals-detail-status"><label>Status<AppSelect value={normalizeStatus(selectedGoal.status)} onChange={(event) =>
                void changeStatus(selectedGoal, event.target.value as GoalStatus)
              }>{goalStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</AppSelect></label>
                <span>{capitalize(selectedGoal.priority)} priority</span><span>{selectedGoal.startDate || "Start date not set"} – {selectedGoal.targetDate ?? "No target"}</span></div>
              <p>{selectedGoal.description || "No description yet."}</p>
              {selectedGoal.expectedOutcome && <div><h3>Expected outcome</h3><p>{selectedGoal.expectedOutcome}</p></div>}
              {selectedGoal.successCriteria.length > 0 && <div><h3>Success criteria</h3><ul>{selectedGoal.successCriteria.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul></div>}
              <div className="goals-progress-pair">
                <ProgressMeasure label="Milestones completed" completed={selectedGoal.milestones.filter((item) => item.status === "completed" || item.completed).length} total={selectedGoal.milestones.length} />
                <ProgressMeasure label="Linked tasks completed" completed={(linkedTasksQuery.data ?? []).filter((task) => task.status === "done").length} total={(linkedTasksQuery.data ?? []).length} />
              </div>
              <div className="goals-editor-actions"><button className="goals-button" type="button" onClick={() => startEdit(selectedGoal)}>Edit goal</button>
                {selectedGoal.status !== "archived" && <button className="goals-button" type="button" onClick={() => void changeStatus(selectedGoal, "archived")}><Archive size={14} /> Archive</button>}</div>
            </section>}
            {tab === "milestones" && <section className="goals-detail-panel">
              {selectedGoal.milestones.length ? selectedGoal.milestones.map((milestone) => <article className="goals-detail-row" key={milestone.id}>
                <button className="goal-milestone" type="button" disabled={saving} onClick={() => void toggleMilestone(selectedGoal, milestone)}>
                  {milestone.status === "completed" || milestone.completed ? <Check size={16} /> : <Circle size={16} />}
                  <span><strong>{milestone.title}</strong><small>{milestone.description}</small></span></button>
                <span>{milestone.targetDate ? formatDate(milestone.targetDate) : "No date"}</span></article>
              ) : <EmptyState title="No milestones yet" text="Edit this goal to add measurable stages." />}
              <button className="goals-button" type="button" onClick={() => startEdit(selectedGoal)}>Edit milestones</button>
            </section>}
            {tab === "tasks" && <section className="goals-detail-panel">
              <h3>Existing tasks linked to this goal</h3>
              {linkedTasksQuery.isLoading ? <p>Loading linked tasks…</p> : linkedTasksQuery.error
                ? <p role="alert">Tasks could not be loaded: {readError(linkedTasksQuery.error)} <button type="button" onClick={() => void linkedTasksQuery.refetch()}>Retry</button></p>
                : linkedTasksQuery.data?.length ? linkedTasksQuery.data.map((task) =>
                  <TaskLink key={task.id} task={task} goalId={selectedGoal.id} onLink={handleTaskLink} />
                ) : <EmptyState title="No tasks linked yet" text="Link an existing task below. Tasks remain in their original records." />}
              <label className="goals-link-task">Link an existing task<AppSelect id="goal-task-picker" value={taskToLink} onChange={(event) => setTaskToLink(event.target.value)}>
                <option value="">Choose from recently created tasks…</option>
                {(availableTasksQuery.data?.items ?? []).filter((task) => !task.goalIds.includes(selectedGoal.id)).map((task) =>
                  <option value={task.id} key={task.id}>{task.title}</option>)}</AppSelect></label>
              <button className="goals-button" type="button" disabled={!taskToLink}
                onClick={() => void handleTaskLink(taskToLink, selectedGoal.id, true)}>Link task</button>
              {availableTasksQuery.data?.nextCursor && <p>Showing the first page of tasks. Find additional tasks in <Link to="/tasks">Tasks</Link>.</p>}
            </section>}
            {tab === "skills" && <section className="goals-detail-panel"><h3>Related skills</h3>
              {skillsQuery.isLoading ? <p>Loading skills…</p> : skillsQuery.error
                ? <p role="alert">Skills could not be loaded: {readError(skillsQuery.error)} <button type="button" onClick={() => void skillsQuery.refetch()}>Retry</button></p>
                :                 allGoalSkillIds(selectedGoal).length ? allGoalSkillIds(selectedGoal).map((id) => {
                  const skill = skillsQuery.data?.find((item) => item.id === id);
                  return <p className="goals-deadline-row" key={id}><Link to={`/skills?skillId=${encodeURIComponent(id)}`}>{skill?.name ?? id} <ExternalLink size={13} /></Link><small>{skill ? `${skill.currentLevel}/5 · ${skill.status}` : "Linked skill"} · ID {id}</small></p>;
                }) : <EmptyState title="No skills linked" text="Add existing skill IDs when editing this goal." />}
              <button className="goals-button" type="button" onClick={() => startEdit(selectedGoal)}>Edit skill links</button>
            </section>}
            {tab === "evidence" && <section className="goals-detail-panel">
              <EvidenceForm
                today={today}
                loading={evidenceQuery.isFetching}
                tasks={linkedTasksQuery.data ?? []}
                skills={skillsQuery.data ?? []}
                onSubmit={(event) => void addEvidence(event)}
              />
              {evidenceQuery.isLoading ? <p>Loading evidence…</p> : evidenceQuery.error
                ? <p role="alert">Evidence could not be loaded: {readError(evidenceQuery.error)} <button type="button" onClick={() => void evidenceQuery.refetch()}>Retry</button></p>
                : (evidenceQuery.data?.pages.flatMap((page) => page.items) ?? []).map((item) =>
                  <EvidenceRow key={item.id} evidence={item} onDownload={() => void downloadEvidence(item)} />
                )}
              {evidenceQuery.hasNextPage && <button className="goals-button" type="button" onClick={() => void evidenceQuery.fetchNextPage()}>Load more evidence</button>}
            </section>}
            {tab === "activity" && <section className="goals-detail-panel">
              <CheckInForm today={today} evidence={evidenceQuery.data?.pages.flatMap((page) => page.items) ?? []}
                onSubmit={(event) => void recordCheckIn(event)} />
              <h3>Activity history</h3>
              {activityQuery.isLoading || checkInsQuery.isLoading ? <p>Loading history…</p> : activityQuery.error || checkInsQuery.error
                ? <p role="alert">Goal history could not be loaded: {readError(activityQuery.error ?? checkInsQuery.error)}
                  <button type="button" onClick={() => { void activityQuery.refetch(); void checkInsQuery.refetch(); }}>Retry</button></p>
                : <ActivityHistory
                  activities={activityQuery.data?.pages.flatMap((page) => page.items) ?? []}
                  checkIns={checkInsQuery.data?.pages.flatMap((page) => page.items) ?? []}
                />}
              {(activityQuery.hasNextPage || checkInsQuery.hasNextPage) && <button className="goals-button" type="button" onClick={() => {
                if (activityQuery.hasNextPage) void activityQuery.fetchNextPage();
                if (checkInsQuery.hasNextPage) void checkInsQuery.fetchNextPage();
              }}>Load more history</button>}
            </section>}
          </div>
        </section>
      </div>}
    </div>
  );

  async function downloadEvidence(evidence: GoalEvidence) {
    if (!evidence.storagePath) return;
    try {
      const blob = await downloadGoalEvidence(evidence.storagePath);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = evidence.fileName || evidence.title;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (reason) {
      setFeedbackError(readError(reason));
    }
  }
}

function GoalCard({ goal, today, view, saving, onOpen, onEdit, onStatusChange, onArchive }: {
  goal: DashboardGoal; today: string; view: GoalView; saving: boolean;
  onOpen: () => void; onEdit: () => void; onStatusChange: (status: GoalStatus) => void; onArchive: () => void;
}) {
  const done = goal.milestones.filter((item) => item.status === "completed" || item.completed).length;
  const percent = goal.milestones.length ? Math.round(done / goal.milestones.length * 100) : 0;
  const overdue = goal.status !== "completed" && goal.targetDate !== null && goal.targetDate < today;
  return <article className={`goal-card goal-card--${goal.status}`}>
    <div className="goal-card__heading"><button className="goal-card__title-button" type="button" aria-label={`Open goal details for ${goal.title}`} onClick={onOpen}>
      <span className="goal-card__mark"><Target size={17} /></span><span><strong>{goal.title}</strong><small>{goal.category} · {capitalize(goal.priority)} priority</small></span><ChevronRight size={16} />
    </button><div className="goal-card__actions"><AppSelect aria-label={`Status for ${goal.title}`} value={normalizeStatus(goal.status)} disabled={saving}
      onChange={(event) => onStatusChange(event.target.value as GoalStatus)}>{goalStatuses.map((item) =>
        <option value={item.value} key={item.value}>{item.label}</option>)}</AppSelect>
      <button className="goals-button goals-button--quiet" type="button" onClick={onEdit}>Edit</button>
      {goal.status !== "archived" && <button className="goals-icon-button" type="button" aria-label={`Archive ${goal.title}`} disabled={saving} onClick={onArchive}><Archive size={14} /></button>}
      {goal.status === "archived" && <button className="goals-button goals-button--quiet" type="button" disabled={saving} onClick={() => onStatusChange(goal.completedAt ? "completed" : "in_progress")}>Restore</button>}
    </div></div>
    <p className="goal-card__description">{goal.description || "Add a description to clarify the outcome you want."}</p>
    <div className="goal-card__meta"><span><CalendarDays size={14} /> {goal.startDate || "Start date not set"} → {goal.targetDate ? formatDate(goal.targetDate) : "No target date"}{overdue && <b className="goal-overdue">Past target</b>}</span>
      <span>{goal.milestones.length ? `${done}/${goal.milestones.length} milestones · ${percent}%` : "No milestones"}</span></div>
    {goal.milestones.length > 0 && <div className="goal-progress" role="progressbar" aria-label={`${goal.title} milestone progress`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${percent}%` }} /></div>}
    {view !== "list" && <ul className="goal-milestones">{goal.milestones.slice(0, view === "cards" ? 4 : 20).map((milestone) =>
      <li key={milestone.id}><span className={milestone.status === "completed" || milestone.completed ? "is-complete" : ""}>{milestone.status === "completed" || milestone.completed ? <Check size={14} /> : <Circle size={14} />}{milestone.title}</span>
        {milestone.targetDate && <time dateTime={milestone.targetDate}>{formatDate(milestone.targetDate)}</time>}</li>)}</ul>}
    {view === "progress" && <div className="goals-progress-pair"><ProgressMeasure label="Milestones completed" completed={done} total={goal.milestones.length} />
      <p>Open the goal workspace to view linked-task progress.</p></div>}
  </article>;
}

function MilestoneEditor({
  milestones, today, taskOptions, skillOptions, tasksLoading, tasksError, tasksHasMore,
  tasksLoadingMore, skillsLoading, skillsError, onRetryTasks, onRetrySkills, onLoadMoreTasks, onChange
}: {
  milestones: GoalMilestone[];
  today: string;
  taskOptions: RecordIdOption[];
  skillOptions: RecordIdOption[];
  tasksLoading: boolean;
  tasksError: string;
  tasksHasMore: boolean;
  tasksLoadingMore: boolean;
  skillsLoading: boolean;
  skillsError: string;
  onRetryTasks: () => void;
  onRetrySkills: () => void;
  onLoadMoreTasks: () => void;
  onChange: (milestones: GoalMilestone[]) => void;
}) {
  function update(index: number, patch: Partial<GoalMilestone>) {
    onChange(milestones.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  }
  function reorder(index: number, direction: -1 | 1) {
    const next = [...milestones];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    onChange(next.map((item, order) => ({ ...item, order })));
  }
  return <section className="goals-milestone-editor">
    <div className="goals-section-heading"><div><h3>Milestones <span>{milestones.length}/20</span></h3><p>Checkpoints toward the outcome; progress measures stay separate.</p></div>
      <button className="goals-button" type="button" disabled={milestones.length >= 20} onClick={() => onChange([...milestones, {
        id: "", title: "", description: "", targetDate: null, status: "not_started", completed: false,
        completedAt: null, taskIds: [], skillIds: [], evidenceIds: [], notes: "", order: milestones.length, revision: 1
      }])}><Plus size={14} /> Add milestone</button></div>
    {milestones.map((milestone, index) => <div className="goals-milestone-field" key={milestone.id || `new-${index}`}>
      <div className="goals-milestone-order"><button type="button" aria-label="Move milestone up" disabled={!index} onClick={() => reorder(index, -1)}><ArrowUp size={14} /></button>
        <button type="button" aria-label="Move milestone down" disabled={index === milestones.length - 1} onClick={() => reorder(index, 1)}><ArrowDown size={14} /></button></div>
      <div className="goals-milestone-field-main"><input required maxLength={120} aria-label={`Milestone ${index + 1} title`} value={milestone.title}
        onChange={(event) => update(index, { title: event.target.value })} placeholder={`Milestone ${index + 1}`} />
        <textarea maxLength={1000} rows={2} aria-label={`Milestone ${index + 1} description`} value={milestone.description}
          onChange={(event) => update(index, { description: event.target.value })} placeholder="Description" />
        <div className="goals-form-grid"><input type="date" aria-label={`Milestone ${index + 1} target date`} value={milestone.targetDate ?? ""}
          onChange={(event) => update(index, { targetDate: event.target.value || null })} />
          <AppSelect aria-label={`Milestone ${index + 1} status`} value={milestone.status} onChange={(event) => update(index, {
            status: event.target.value as GoalMilestone["status"],
            completed: event.target.value === "completed",
            completedAt: event.target.value === "completed" ? milestone.completedAt ?? today : null
          })}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="blocked">Blocked</option></AppSelect></div>
        <RecordIdPicker
          label={`Milestone ${index + 1} tasks`}
          placeholder="Choose a task to link"
          emptyMessage="No tasks are available to link."
          selectedIds={milestone.taskIds}
          options={taskOptions}
          loading={tasksLoading}
          error={tasksError}
          onRetry={onRetryTasks}
          hasMore={tasksHasMore}
          loadingMore={tasksLoadingMore}
          onLoadMore={onLoadMoreTasks}
          onChange={(taskIds) => update(index, { taskIds })}
        />
        <RecordIdPicker
          label={`Milestone ${index + 1} skills`}
          placeholder="Choose a skill to link"
          emptyMessage="No skills are available to link."
          selectedIds={milestone.skillIds}
          options={skillOptions}
          loading={skillsLoading}
          error={skillsError}
          onRetry={onRetrySkills}
          onChange={(skillIds) => update(index, { skillIds })}
        />
        <textarea maxLength={2000} rows={2} aria-label={`Milestone ${index + 1} notes`} value={milestone.notes}
          onChange={(event) => update(index, { notes: event.target.value })} placeholder="Notes" /></div>
      <button className="goals-icon-button goals-icon-button--danger" type="button" aria-label={`Remove milestone ${index + 1}`} onClick={() => onChange(milestones.filter((_, itemIndex) => itemIndex !== index))}><X size={15} /></button>
    </div>)}
    {!milestones.length && <p className="goals-milestone-empty">No milestones yet. Add steps to track progress.</p>}
  </section>;
}

interface RecordIdOption {
  id: string;
  label: string;
}

function RecordIdPicker({
  label, placeholder, emptyMessage, selectedIds, options, loading, error, onRetry,
  hasMore = false, loadingMore = false, onLoadMore, onChange
}: {
  label: string;
  placeholder: string;
  emptyMessage: string;
  selectedIds: string[];
  options: RecordIdOption[];
  loading: boolean;
  error: string;
  onRetry: () => void;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  onChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const availableOptions = options.filter((option) => !selectedIds.includes(option.id)
    && option.label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  return <fieldset className="goals-record-picker">
    <legend>{label}</legend>
    <label className="goals-record-picker__filter">Filter available records
      <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${label.toLocaleLowerCase()}`} />
    </label>
    <div className="goals-record-picker__add">
      <AppSelect aria-label={`Add to ${label}`} value="" onChange={(event) => {
        const id = event.target.value;
        if (id) onChange([...selectedIds, id]);
      }}>
        <option value="">{placeholder}</option>
        {availableOptions.map((option) => <option value={option.id} key={option.id}>{option.label}</option>)}
      </AppSelect>
      {hasMore && <button className="goals-button" type="button" disabled={loadingMore} onClick={onLoadMore}>
        {loadingMore ? "Loading…" : "Load more tasks"}
      </button>}
    </div>
    {selectedIds.length > 0 && <ul className="goals-record-picker__selected">
      {selectedIds.map((id, index) => {
        const record = options.find((option) => option.id === id);
        const recordLabel = record?.label ?? `Unavailable record · ${id}`;
        return <li key={`${id}-${index}`}>
          <span>{recordLabel}</span>
          <button type="button" aria-label={`Remove ${recordLabel} from ${label}`} onClick={() =>
            onChange(selectedIds.filter((selectedId) => selectedId !== id))
          }>Remove</button>
        </li>;
      })}
    </ul>}
    {loading && <p role="status">Loading {label.toLocaleLowerCase()}…</p>}
    {!loading && !error && !selectedIds.length && options.length === 0 && <p>{emptyMessage}</p>}
    {error && <p role="alert">{label} could not be loaded: {error} <button type="button" onClick={onRetry}>Retry</button></p>}
  </fieldset>;
}

function CheckInForm({ today, evidence, onSubmit }: {
  today: string; evidence: GoalEvidence[]; onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return <form className="goals-checkin-form" onSubmit={onSubmit}>
    <h3>Record a progress check-in</h3><p>Each submission is preserved as a dated historical update.</p>
    <div className="goals-form-grid"><label>Date<input name="date" type="date" required defaultValue={today} /></label>
      <label>Confidence (1–5)<AppSelect name="confidence" defaultValue="3">{[1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>{level}</option>)}</AppSelect></label></div>
    <label>Accomplishments<textarea name="accomplishments" rows={2} maxLength={3000} /></label>
    <label>Challenges<textarea name="challenges" rows={2} maxLength={3000} /></label>
    <label>Remaining work<textarea name="remainingWork" rows={2} maxLength={3000} /></label>
    <label>Next actions<textarea name="nextActions" rows={2} maxLength={3000} /></label>
    <label>Supporting evidence IDs <span>Comma-separated IDs for evidence already linked above</span>
      <input name="evidenceIds" maxLength={2600} list="goal-evidence-options" placeholder="Evidence IDs" />
      <datalist id="goal-evidence-options">{evidence.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</datalist></label>
    <button className="goals-button goals-button--primary" type="submit">Save check-in</button>
  </form>;
}

function EvidenceForm({ today, loading, tasks, skills, onSubmit }: {
  today: string; loading: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  tasks: Task[];
  skills: Array<{ id: string; name: string }>;
}) {
  return <form className="goals-evidence-form" onSubmit={onSubmit}>
    <h3>Link existing evidence</h3><p>Linked records are verified in this internship. Add certificates and documents as private uploads or HTTPS links; source records are never duplicated.</p>
    <div className="goals-form-grid"><label>Type<AppSelect name="sourceType" defaultValue="task">{evidenceTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</AppSelect></label>
      <label>Evidence date<input type="date" name="date" required defaultValue={today} /></label></div>
    <label>Title<input name="title" required maxLength={160} /></label>
    <label>Source record ID <span>Use the original ID for linked records, or the journal entry date</span>
      <input name="sourceId" maxLength={128} list="goal-evidence-source-options" />
      <datalist id="goal-evidence-source-options">
        {tasks.map((task) => <option key={`task-${task.id}`} value={task.id}>Task · {task.title}</option>)}
        {skills.map((skill) => <option key={`skill-${skill.id}`} value={skill.id}>Skill · {skill.name}</option>)}
      </datalist>
    </label>
    <label>HTTPS link<input name="resourceUrl" type="url" maxLength={2048} placeholder="https://" /></label>
    <label>Description<textarea name="description" rows={2} maxLength={2000} /></label>
    <label>Supporting file <span>PDF, image, text, or DOCX · 10 MB max</span><input name="attachment" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx" /></label>
    <button className="goals-button goals-button--primary" type="submit" disabled={loading}>Link evidence</button>
  </form>;
}

function EvidenceRow({ evidence, onDownload }: { evidence: GoalEvidence; onDownload: () => void }) {
  const sourceHref = evidence.sourceType === "journal" ? `/journal?date=${encodeURIComponent(evidence.sourceId)}`
    : evidence.sourceType === "task" ? `/tasks?taskId=${encodeURIComponent(evidence.sourceId)}`
      : evidence.sourceType === "skill" ? `/skills?skillId=${encodeURIComponent(evidence.sourceId)}` : "";
  return <article className="goals-evidence-row"><div><strong>{evidence.title}</strong><p>{capitalize(evidence.sourceType)} · {formatDate(evidence.date)}{evidence.sourceId ? ` · Source ID ${evidence.sourceId}` : ""}</p>
    {evidence.description && <small>{evidence.description}</small>}</div>
    <div>{sourceHref && <Link to={sourceHref}>Open source <ExternalLink size={13} /></Link>}
      {evidence.resourceUrl && <a href={evidence.resourceUrl} target="_blank" rel="noreferrer">Open link <ExternalLink size={13} /></a>}
      {evidence.storagePath && <button type="button" onClick={onDownload}><Download size={13} /> {evidence.fileName || "Download"}</button>}</div></article>;
}

function ActivityHistory({ activities, checkIns }: { activities: GoalActivity[]; checkIns: GoalCheckIn[] }) {
  const rows = [
    ...activities.map((item) => ({ key: item.id, date: item.occurredAt, title: item.description })),
    ...checkIns.map((item) => ({ key: item.id, date: item.createdAt, title: `Progress check-in · ${formatDate(item.date)} · confidence ${item.confidence}/5` }))
  ].sort((a, b) => b.date - a.date);
  return rows.length ? <ul className="goals-activity-list">{rows.map((row) =>
    <li key={row.key}><Clock3 size={15} /><span>{row.title}</span><time>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(row.date)}</time></li>
  )}</ul> : <EmptyState title="No activity yet" text="Goal updates and check-ins will appear here." />;
}

function TaskLink({ task, goalId, onLink }: { task: Task; goalId: string; onLink: (id: string, goalId: string, linked: boolean) => Promise<boolean> }) {
  return <article className="goals-detail-row"><div><Link to={`/tasks?taskId=${encodeURIComponent(task.id)}`}>{task.title} <ExternalLink size={13} /></Link>
    <small>{task.status} · {task.dueDate ? formatDate(task.dueDate) : "No due date"} · ID {task.id}</small></div>
    {task.goalIds.includes(goalId) && <button className="goals-button goals-button--quiet" type="button" onClick={() => void onLink(task.id, goalId, false)}>Unlink</button>}</article>;
}

function MonthlyMilestoneTrend({ goals, today }: { goals: DashboardGoal[]; today: string }) {
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(`${today}T00:00:00.000Z`);
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() - (5 - index));
    const monthKey = date.toISOString().slice(0, 7);
    const count = goals.reduce((sum, goal) => sum + goal.milestones.filter((milestone) =>
      milestone.status === "completed" && milestone.completedAt?.slice(0, 7) === monthKey
    ).length, 0);
    return { monthKey, count };
  });
  const max = Math.max(1, ...months.map((month) => month.count));
  return <div className="goals-trend-bars">{months.map((month) => <div key={month.monthKey}>
    <span style={{ height: `${Math.max(4, month.count / max * 100)}%` }} title={`${month.count} milestones`} />
    <small>{new Intl.DateTimeFormat(undefined, { month: "short", timeZone: "UTC" }).format(new Date(`${month.monthKey}-01T00:00:00.000Z`))}</small>
    <b>{month.count}</b></div>)}</div>;
}

function Metric({ label, value, loaded }: { label: string; value: string | number; loaded: boolean }) {
  return <article><span>{label}</span><strong>{value}</strong>{loaded && <small>Loaded so far</small>}</article>;
}

function ProgressRow({ label, count, max }: { label: string; count: number; max: number }) {
  return <div className="goals-analytics-row"><span>{label}</span><b>{count}</b><i><span style={{ width: `${count / max * 100}%` }} /></i></div>;
}

function ProgressMeasure({ label, completed, total }: { label: string; completed: number; total: number }) {
  const percent = total ? Math.round(completed / total * 100) : 0;
  return <div className="goals-progress-measure"><span>{label}</span><strong>{completed} / {total}</strong>
    <div className="goal-progress" role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${percent}%` }} /></div></div>;
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return <div className="goals-empty-inline"><h4>{title}</h4><p>{text}</p></div>;
}

function emptyDraft(today: string): GoalDraft {
  return {
    title: "", description: "", category: categories[0]!, priority: "medium", startDate: today, targetDate: "",
    completedAt: null, status: "not_started", successCriteria: [], expectedOutcome: "", skillIds: [],
    internshipObjectiveIds: [], projectId: null, notes: "", resources: [], milestones: [], customCategory: ""
  };
}

function splitLines(values: string[]): string[] {
  return values.flatMap((value) => value.split("\n")).map((value) => value.trim()).filter(Boolean);
}

function normalizeStatus(status: GoalStatus): Exclude<GoalStatus, "active"> {
  return status === "active" ? "in_progress" : status;
}

function statusLabel(status: GoalStatus): string {
  return status === "active" ? "In progress" : status.replaceAll("_", " ");
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " ");
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function readError(error: unknown): string {
  return error instanceof Error ? error.message : "Try again.";
}
