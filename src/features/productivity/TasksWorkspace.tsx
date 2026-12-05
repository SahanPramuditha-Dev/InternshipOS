import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Archive,
  ArrowDownWideNarrow,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Columns3,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X
} from "lucide-react";
import { AppSelect } from "../../app/AppSelect";
import { useConfirm } from "../../app/ConfirmProvider";
import { useModalFocus } from "../../app/useModalFocus";
import { getFirebaseClient } from "../../lib/firebase/client";
import {
  carryForwardTask,
  createTaskUpdate,
  getTaskById,
  listTaskUpdates,
  type Activity,
  type Task,
  type TaskInput,
  type TaskPriority,
  type TaskStatus,
  type TaskSubtask
} from "./productivityService";

type TaskView = "list" | "board" | "timeline" | "calendar";
type TimeScope = "all" | "week" | "month";
type TaskFilter = "all" | "overdue" | "today" | "noDate";
type SortOrder = "due" | "priority" | "recent" | "created";

const statuses: Array<{ value: TaskStatus; label: string; tone: string }> = [
  { value: "todo", label: "To do", tone: "todo" },
  { value: "inProgress", label: "In progress", tone: "progress" },
  { value: "blocked", label: "Blocked", tone: "blocked" },
  { value: "review", label: "In review", tone: "review" },
  { value: "done", label: "Completed", tone: "done" },
  { value: "cancelled", label: "Cancelled", tone: "cancelled" }
];

const priorities: Array<{ value: TaskPriority; label: string }> = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" }
];

interface TasksWorkspaceProps {
  userId: string;
  internshipId: string;
  tasks: Task[];
  activities: Activity[];
  goals: Array<{ id: string; title: string; status: string }>;
  skills: Array<{ id: string; name: string }>;
  linkError: string;
  onRetryLinks: () => void;
  today: string;
  timezone: string;
  completedOn: string;
  saving: boolean;
  hasNextPage: boolean;
  loadingMore: boolean;
  error: string;
  onLoadMore: () => void;
  onSave: (taskId: string | null, input: TaskInput) => Promise<boolean>;
  onStatusChange: (taskId: string, status: TaskStatus) => void;
  onPriorityChange: (taskId: string, priority: TaskPriority) => void;
  onToggleSubtask: (taskId: string, subtaskId: string, completed: boolean) => Promise<boolean>;
  onArchive: (taskId: string, archived: boolean) => void;
  onDelete: (taskId: string) => Promise<boolean>;
  onBulkStatusChange: (taskIds: string[], status: TaskStatus) => void;
  onBulkArchive: (taskIds: string[], archived: boolean) => void;
  onBulkDelete: (taskIds: string[]) => void;
  undoCount: number;
  onUndoDelete: () => void;
  onDismissUndo: () => void;
  onCompletedOnClear: () => void;
}

export function TasksWorkspace({
  userId,
  internshipId,
  tasks,
  activities,
  goals,
  skills,
  linkError,
  onRetryLinks,
  today,
  timezone,
  completedOn,
  saving,
  hasNextPage,
  loadingMore,
  error,
  onLoadMore,
  onSave,
  onStatusChange,
  onPriorityChange,
  onToggleSubtask,
  onArchive,
  onDelete,
  onBulkStatusChange,
  onBulkArchive,
  onBulkDelete,
  undoCount,
  onUndoDelete,
  onDismissUndo,
  onCompletedOnClear
}: TasksWorkspaceProps) {
  const confirm = useConfirm();
  const [view, setView] = useState<TaskView>(() => readSavedView(userId));
  const [scope, setScope] = useState<TimeScope>("all");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [taskFilter, setTaskFilter] = useState<TaskFilter>("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("due");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [archiveMode, setArchiveMode] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingTask, setEditingTask] = useState<Task | null | undefined>(undefined);
  const [newTaskDueDate, setNewTaskDueDate] = useState("");
  const [formDueDate, setFormDueDate] = useState("");
  const [carryForwardOpen, setCarryForwardOpen] = useState(false);
  const [carryForwardDueDate, setCarryForwardDueDate] = useState("");
  const [carryForwardReason, setCarryForwardReason] = useState("");
  const [carryForwardError, setCarryForwardError] = useState("");
  const [carryingForward, setCarryingForward] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(`${today.slice(0, 7)}-01`);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const openedTaskLinks = useRef(new Set<string>());
  const [linkedTaskError, setLinkedTaskError] = useState("");
  const [progressText, setProgressText] = useState("");
  const [progressPercent, setProgressPercent] = useState("0");
  const [taskUpdates, setTaskUpdates] = useState<Array<{ id: string; text: string; progressPercent: number }>>([]);
  const [taskUpdatesLoading, setTaskUpdatesLoading] = useState(false);
  const taskDialogRef = useRef<HTMLElement | null>(null);
  useModalFocus(taskDialogRef, editingTask !== undefined, () => setEditingTask(undefined));

  useEffect(() => {
    setFormDueDate(editingTask?.dueDate ?? newTaskDueDate);
  }, [editingTask?.id, editingTask?.dueDate, newTaskDueDate]);

  useEffect(() => {
    setCarryForwardOpen(false);
    setCarryForwardDueDate("");
    setCarryForwardReason("");
    setCarryForwardError("");
  }, [editingTask?.id]);

  useEffect(() => {
    if (!editingTask?.id) {
      setTaskUpdates([]);
      return;
    }
    let active = true;
    setTaskUpdatesLoading(true);
    void (async () => {
      try {
        const client = await getFirebaseClient();
        if (!client) throw new Error("Firebase is not configured.");
        const updates = await listTaskUpdates(await client.getFirestore(), userId, internshipId, editingTask.id);
        if (active) setTaskUpdates(updates.map(({ id, text, progressPercent }) => ({ id, text, progressPercent })));
      } catch (reason) {
        if (active) setLinkedTaskError(reason instanceof Error ? reason.message : "Progress updates could not be loaded.");
      } finally {
        if (active) setTaskUpdatesLoading(false);
      }
    })();
    return () => { active = false; };
  }, [editingTask?.id, internshipId, userId]);

  useEffect(() => {
    const taskId = searchParams.get("taskId");
    if (!taskId || openedTaskLinks.current.has(taskId)) return;
    openedTaskLinks.current.add(taskId);
    let active = true;
    void (async () => {
      try {
        const task = tasks.find((item) => item.id === taskId)
          ?? await (async () => {
            const client = await getFirebaseClient();
            if (!client) throw new Error("Your session is no longer available.");
            return getTaskById(await client.getFirestore(), userId, internshipId, taskId);
          })();
        if (active && task) {
          setEditingTask(task);
          setLinkedTaskError("");
          setSearchParams((current) => {
            const next = new URLSearchParams(current);
            next.delete("taskId");
            return next;
          }, { replace: true });
        } else if (active) {
          setLinkedTaskError("The linked task could not be found in this internship.");
        }
      } catch (reason) {
        if (active) setLinkedTaskError(reason instanceof Error ? reason.message : "The linked task could not be opened.");
      }
    })();
    return () => { active = false; };
  }, [internshipId, searchParams, setSearchParams, tasks, userId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(`internshipos.tasks.view.${userId}`, view);
    } catch {
      // The selected view remains available for this session if storage is unavailable.
    }
  }, [userId, view]);

  const categoryOptions = useMemo(() => [...new Set(tasks.map((task) => task.category).filter(Boolean))].sort(), [tasks]);
  const tagOptions = useMemo(() => [...new Set(tasks.flatMap((task) => task.tags))].sort(), [tasks]);
  const scopedTasks = useMemo(() => tasks.filter((task) => {
    if (Boolean(task.archivedAt) !== archiveMode) return false;
    if (scope === "week") {
      const start = startOfWeek(today);
      if (task.startDate < start || task.startDate > shiftDate(start, 6)) return false;
    }
    if (scope === "month" && task.startDate.slice(0, 7) !== today.slice(0, 7)) return false;
    if (completedOn && (task.status !== "done" || !task.completedAt
      || dateInTimezone(task.completedAt.toDate(), timezone) !== completedOn)) return false;
    return true;
  }), [archiveMode, completedOn, scope, tasks, today, timezone]);

  const filteredTasks = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const priorityRank: Record<TaskPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
    return scopedTasks.filter((task) => {
      const active = task.status !== "done" && task.status !== "cancelled";
      if (statusFilter !== "all" && task.status !== statusFilter) return false;
      if (priorityFilter !== "all" && task.priority !== priorityFilter) return false;
      if (categoryFilter !== "all" && task.category !== categoryFilter) return false;
      if (tagFilter !== "all" && !task.tags.includes(tagFilter)) return false;
      if (taskFilter === "overdue" && !(active && task.dueDate && task.dueDate < today)) return false;
      if (taskFilter === "today" && task.dueDate !== today) return false;
      if (taskFilter === "noDate" && task.dueDate) return false;
      if (needle && ![task.title, task.description, task.category, ...task.tags].join(" ").toLocaleLowerCase().includes(needle)) return false;
      return true;
    }).sort((left, right) => {
      if (sortOrder === "priority") return priorityRank[left.priority] - priorityRank[right.priority];
      if (sortOrder === "created") return left.startDate.localeCompare(right.startDate);
      if (sortOrder === "recent") return (right.updatedAt?.toMillis() ?? 0) - (left.updatedAt?.toMillis() ?? 0);
      return (left.dueDate ?? "9999-12-31").localeCompare(right.dueDate ?? "9999-12-31");
    });
  }, [categoryFilter, priorityFilter, query, scopedTasks, sortOrder, statusFilter, tagFilter, taskFilter, today]);

  const activeTasks = scopedTasks.filter((task) => task.status !== "done" && task.status !== "cancelled");
  const overdueCount = activeTasks.filter((task) => task.dueDate && task.dueDate < today).length;
  const completedCount = scopedTasks.filter((task) => task.status === "done").length;
  const inProgressCount = scopedTasks.filter((task) => task.status === "inProgress").length;
  const completedRate = scopedTasks.length ? Math.round((completedCount / scopedTasks.length) * 100) : 0;
  const activeSelection = selectedIds.filter((id) => filteredTasks.some((task) => task.id === id));
  const statusCounts = statuses.map((status) => ({
    ...status,
    count: scopedTasks.filter((task) => task.status === status.value).length
  }));
  const priorityCounts = priorities.map((priority) => ({
    ...priority,
    count: scopedTasks.filter((task) => task.priority === priority.value).length
  }));
  const maxStatusCount = Math.max(1, ...statusCounts.map((status) => status.count));
  const maxPriorityCount = Math.max(1, ...priorityCounts.map((priority) => priority.count));
  const completionTrend = Array.from({ length: 4 }, (_, index) => {
    const start = shiftDate(startOfWeek(today), (index - 3) * 7);
    const end = index === 3 ? today : shiftDate(start, 6);
    const count = tasks.filter((task) => {
      if (task.archivedAt) return false;
      if (task.status !== "done" || !task.completedAt) return false;
      const completedDate = dateInTimezone(task.completedAt.toDate(), timezone);
      return completedDate >= start && completedDate <= end;
    }).length;
    return { start, count };
  });
  const maxWeeklyCompletions = Math.max(1, ...completionTrend.map((week) => week.count));

  function toggleSelected(taskId: string) {
    setSelectedIds((current) => current.includes(taskId)
      ? current.filter((id) => id !== taskId)
      : [...current, taskId]);
  }

  function startCreate(dueDate = "") {
    setNewTaskDueDate(dueDate);
    setEditingTask(null);
  }

  async function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const editing = editingTask ?? null;
    const subtasks = String(formData.get("subtasks") ?? "").split("\n").map((title, index) => {
      const trimmed = title.trim();
      const existing = editing?.subtasks[index];
      return trimmed ? { id: existing?.id ?? createId(), title: trimmed, completed: existing?.completed ?? false } : null;
    }).filter((subtask): subtask is TaskSubtask => subtask !== null);
    const tags = String(formData.get("tags") ?? "").split(",").map((tag) => tag.trim()).filter(Boolean);
    const selectedBlockerIds = formData.getAll("blockerIds").map(String);
    const loadedTaskIds = new Set(tasks.map((task) => task.id));
    const hiddenBlockerIds = editing?.blockerIds.filter((id) => !loadedTaskIds.has(id)) ?? [];
    const blockerIds = [...new Set([...selectedBlockerIds, ...hiddenBlockerIds])];
    const selectedGoalIds = formData.getAll("goalIds").map(String);
    const selectedSkillIds = formData.getAll("skillIds").map(String);
    const knownGoalIds = new Set(goals.map((goal) => goal.id));
    const knownSkillIds = new Set(skills.map((skill) => skill.id));
    const goalIds = [...new Set([...selectedGoalIds, ...(editing?.goalIds.filter((id) => !knownGoalIds.has(id)) ?? [])])];
    const skillIds = [...new Set([...selectedSkillIds, ...(editing?.skillIds.filter((id) => !knownSkillIds.has(id)) ?? [])])];
    const projectId = String(formData.get("projectId") ?? "") || null;
    const responsibilityId = String(formData.get("responsibilityId") ?? "") || null;
    const evidenceLinks = String(formData.get("evidenceLinks") ?? "").split("\n").map((link) => link.trim()).filter(Boolean);
    const priority = String(formData.get("priority") ?? "medium");
    const source = String(formData.get("source") ?? "self");
    if (!isTaskPriority(priority) || !isTaskSource(source)) return;
    const estimated = String(formData.get("estimatedMinutes") ?? "");
    const actualDuration = String(formData.get("actualDurationMinutes") ?? "");
    const input: TaskInput = {
      title: String(formData.get("title") ?? ""),
      description: String(formData.get("description") ?? ""),
      category: String(formData.get("category") ?? ""),
      priority,
      startDate: String(formData.get("startDate") ?? today),
      dueDate: String(formData.get("dueDate") ?? "") || null,
      source,
      assigner: String(formData.get("assigner") ?? ""),
      instructions: String(formData.get("instructions") ?? ""),
      expectedOutcome: String(formData.get("expectedOutcome") ?? ""),
      estimatedMinutes: estimated ? Number(estimated) : null,
      actualCompletedDate: String(formData.get("actualCompletedDate") ?? "") || null,
      actualDurationMinutes: actualDuration ? Number(actualDuration) : null,
      rescheduleReason: String(formData.get("rescheduleReason") ?? ""),
      tags,
      subtasks,
      blockerIds,
      evidenceLinks,
      notes: String(formData.get("notes") ?? ""),
      goalIds,
      skillIds,
      projectId,
      responsibilityId
    };
    if (await onSave(editing?.id ?? null, input)) setEditingTask(undefined);
  }

  async function carryTaskForward() {
    if (!editingTask || !carryForwardDueDate || !carryForwardReason.trim()) return;
    const taskId = editingTask.id;
    setCarryForwardError("");
    setCarryingForward(true);
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      await carryForwardTask(await client.getFirestore(), userId, internshipId, taskId, carryForwardDueDate, carryForwardReason);
      setEditingTask((current) => current?.id === taskId ? { ...current, dueDate: carryForwardDueDate } : current);
      setFormDueDate(carryForwardDueDate);
      setCarryForwardOpen(false);
      setCarryForwardDueDate("");
      setCarryForwardReason("");
    } catch (reasonError) {
      setCarryForwardError(reasonError instanceof Error ? reasonError.message : "The task could not be carried forward.");
    } finally {
      setCarryingForward(false);
    }
  }

  async function addTaskUpdate() {
    if (!editingTask) return;
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      await createTaskUpdate(
        await client.getFirestore(),
        userId,
        internshipId,
        editingTask.id,
        progressText,
        Number(progressPercent)
      );
      setProgressText("");
      setProgressPercent("0");
      const updates = await listTaskUpdates(
        await client.getFirestore(),
        userId,
        internshipId,
        editingTask.id
      );
      setTaskUpdates(updates.map(({ id, text, progressPercent }) => ({ id, text, progressPercent })));
    } catch (reason) {
      setLinkedTaskError(reason instanceof Error ? reason.message : "The progress update could not be saved.");
    }
  }

  async function toggleSubtask(taskId: string, subtaskId: string, completed: boolean) {
    if (!await onToggleSubtask(taskId, subtaskId, completed)) return;
    setEditingTask((current) => current && current.id === taskId
      ? { ...current, subtasks: current.subtasks.map((item) => item.id === subtaskId ? { ...item, completed } : item) }
      : current);
  }

  async function bulkDelete() {
    if (!activeSelection.length) return;
    const confirmed = await confirm({
      title: `Delete ${activeSelection.length} selected task${activeSelection.length === 1 ? "" : "s"}?`,
      message: "You can undo this action after deleting.",
      confirmLabel: `Delete ${activeSelection.length} task${activeSelection.length === 1 ? "" : "s"}`,
      tone: "danger"
    });
    if (!confirmed) return;
    onBulkDelete(activeSelection);
    setSelectedIds([]);
  }

  const viewButtons: Array<{ id: TaskView; label: string; Icon: typeof List }> = [
    { id: "list", label: "List", Icon: List },
    { id: "board", label: "Board", Icon: Columns3 },
    { id: "timeline", label: "Timeline", Icon: ArrowDownWideNarrow },
    { id: "calendar", label: "Calendar", Icon: CalendarDays }
  ];

  return (
    <div className="tasks-workspace">
      <section className="tasks-intro" aria-label="Task workspace overview">
        <div>
          <p className="tasks-eyebrow">YOUR WORK, AT A GLANCE</p>
          <h2>Keep the next step clear.</h2>
          <p>Turn the next small step into meaningful progress. Everything here stays connected to your internship.</p>
        </div>
        {tasks.length > 0 && <button className="tasks-primary-button" type="button" onClick={() => startCreate()}><Plus size={17} aria-hidden="true" /> New task</button>}
      </section>

      <section className="tasks-stat-grid" aria-label="Task summary">
        <StatCard label={archiveMode ? "Archived tasks" : "Total tasks"} value={String(scopedTasks.length)} note={scopeLabel(scope)} icon={<List size={17} aria-hidden="true" />} tone="blue" />
        <StatCard label="Completed" value={String(completedCount)} note={`${completedRate}% of loaded tasks`} icon={<CheckCircle2 size={17} aria-hidden="true" />} tone="green" />
        <StatCard label="In progress" value={String(inProgressCount)} note="Currently moving forward" icon={<Sparkles size={17} aria-hidden="true" />} tone="violet" />
        <StatCard label="Overdue" value={String(overdueCount)} note={overdueCount ? "Needs a quick review" : "You’re on top of it"} icon={<Clock3 size={17} aria-hidden="true" />} tone={overdueCount ? "amber" : "green"} />
      </section>

      {undoCount > 0 && <div className="tasks-undo-banner" role="status"><span>{undoCount === 1 ? "Task deleted." : `${undoCount} tasks deleted.`}</span><button type="button" onClick={onUndoDelete} disabled={saving}>Undo</button><button type="button" aria-label="Dismiss undo message" onClick={onDismissUndo}><X size={15} /></button></div>}

      <section className="tasks-panel" aria-label="Task workspace">
        <div className="tasks-panel-heading">
          <div>
            <p className="tasks-eyebrow">{archiveMode ? "PAST WORK" : "YOUR INTERNSHIP"}</p>
            <h2>{completedOn ? `Completed · ${formatDate(completedOn)}` : archiveMode ? "Archived tasks" : "Your tasks"}</h2>
            <p>{tasks.length} loaded{hasNextPage ? " · more available" : ""} · records stay linked to your internship</p>
          </div>
          <div className="tasks-heading-actions">
            {completedOn && <button className="tasks-quiet-button" type="button" onClick={onCompletedOnClear}>Clear date filter</button>}
            <button className={`tasks-quiet-button${archiveMode ? " is-active" : ""}`} type="button" onClick={() => { setArchiveMode((current) => !current); setSelectedIds([]); }}>
              <Archive size={15} aria-hidden="true" /> {archiveMode ? "Active tasks" : "Archive"}
            </button>
          </div>
        </div>

        <div className="tasks-toolbar">
          <label className="tasks-search">
            <Search size={16} aria-hidden="true" /><span className="sr-only">Search tasks</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title, notes or tags" />
            {query && <button type="button" aria-label="Clear task search" onClick={() => setQuery("")}><X size={14} /></button>}
          </label>
          <div className="tasks-view-switch" role="group" aria-label="Task view">
            {viewButtons.map(({ id, label, Icon }) => <button key={id} type="button" className={view === id ? "is-active" : ""} aria-label={`${label} view`} title={`${label} view`} aria-pressed={view === id} onClick={() => setView(id)}><Icon size={15} aria-hidden="true" /><span>{label}</span></button>)}
          </div>
        </div>

        <div className="tasks-filters">
          <label>Scope<AppSelect aria-label="Task date scope" value={scope} onChange={(event) => setScope(event.target.value as TimeScope)}><option value="all">All time</option><option value="week">This week</option><option value="month">This month</option></AppSelect></label>
          <label>Status<AppSelect aria-label="Filter by task status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option>{statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</AppSelect></label>
          <label>Priority<AppSelect aria-label="Filter by task priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}><option value="all">All priorities</option>{priorities.map((priority) => <option key={priority.value} value={priority.value}>{priority.label}</option>)}</AppSelect></label>
          <label>Due date<AppSelect aria-label="Filter by due date" value={taskFilter} onChange={(event) => setTaskFilter(event.target.value as TaskFilter)}><option value="all">Any date</option><option value="today">Due today</option><option value="overdue">Overdue</option><option value="noDate">No due date</option></AppSelect></label>
          <label>Category<AppSelect aria-label="Filter by task category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="all">All categories</option>{categoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}</AppSelect></label>
          <label>Tag<AppSelect aria-label="Filter by task tag" value={tagFilter} onChange={(event) => setTagFilter(event.target.value)}><option value="all">All tags</option>{tagOptions.map((tag) => <option key={tag} value={tag}>{tag}</option>)}</AppSelect></label>
          <label>Sort<AppSelect aria-label="Sort tasks" value={sortOrder} onChange={(event) => setSortOrder(event.target.value as SortOrder)}><option value="due">Due date</option><option value="priority">Priority</option><option value="recent">Recently updated</option><option value="created">Start date</option></AppSelect></label>
        </div>

        {error && <p className="tasks-error" role="alert">{error}</p>}
        {linkedTaskError && <p className="tasks-error" role="alert">{linkedTaskError}</p>}
        {linkError && <p className="tasks-link-warning" role="status">{linkError}<button type="button" onClick={onRetryLinks}>Retry</button></p>}

        {activeSelection.length > 0 && <div className="tasks-bulk-bar" role="region" aria-label="Bulk task actions">
          <span>{activeSelection.length} selected</span>
          <button type="button" onClick={() => { onBulkStatusChange(activeSelection, "done"); setSelectedIds([]); }}><Check size={15} /> Complete</button>
          <button type="button" onClick={() => { onBulkArchive(activeSelection, !archiveMode); setSelectedIds([]); }}><Archive size={15} /> {archiveMode ? "Restore" : "Archive"}</button>
          <button type="button" className="is-danger" onClick={bulkDelete}><Trash2 size={15} /> Delete</button>
          <button type="button" aria-label="Clear selection" onClick={() => setSelectedIds([])}><X size={15} /></button>
        </div>}

        {filteredTasks.length === 0 ? (
          <div className="tasks-empty">
            <span className="tasks-empty-icon"><CheckCircle2 size={22} aria-hidden="true" /></span>
            <p className="tasks-eyebrow">{query || statusFilter !== "all" || priorityFilter !== "all" || taskFilter !== "all" || tagFilter !== "all" || categoryFilter !== "all" ? "NOTHING MATCHES YET" : "A CLEAR NEXT STEP"}</p>
            <h3>{query || statusFilter !== "all" || priorityFilter !== "all" || taskFilter !== "all" || tagFilter !== "all" || categoryFilter !== "all" ? "No tasks match these filters." : archiveMode ? "Nothing archived yet." : "Make space for your first task."}</h3>
            <p>{query || statusFilter !== "all" || priorityFilter !== "all" || taskFilter !== "all" || tagFilter !== "all" || categoryFilter !== "all" ? hasNextPage ? "No match in the tasks loaded so far. Load another page or adjust your filters." : "Try changing the search or filters to find what you’re looking for." : "Capture a small next step, a deadline, or something you want to learn."}</p>
            {tasks.length === 0 && !archiveMode ? <button className="tasks-primary-button" type="button" onClick={() => startCreate()}><Plus size={16} /> Create your first task</button> : hasNextPage && filteredTasks.length === 0 ? <button className="tasks-quiet-button" type="button" onClick={onLoadMore}>Load more tasks</button> : <button className="tasks-quiet-button" type="button" onClick={() => { setQuery(""); setStatusFilter("all"); setPriorityFilter("all"); setCategoryFilter("all"); setTaskFilter("all"); setTagFilter("all"); }}>Clear filters</button>}
          </div>
        ) : view === "list" ? (
          <TaskList tasks={filteredTasks} activities={activities} today={today} selectedIds={activeSelection} onSelect={toggleSelected} onOpen={setEditingTask} onStatusChange={onStatusChange} onPriorityChange={onPriorityChange} onArchive={onArchive} archiveMode={archiveMode} saving={saving} />
        ) : view === "board" ? (
          <TaskBoard tasks={filteredTasks.filter((task) => task.status !== "cancelled")} activities={activities} today={today} selectedIds={activeSelection} onSelect={toggleSelected} onOpen={setEditingTask} onStatusChange={onStatusChange} onPriorityChange={onPriorityChange} onArchive={onArchive} archiveMode={archiveMode} saving={saving} draggedTaskId={draggedTaskId} onDragStart={setDraggedTaskId} onDragEnd={() => setDraggedTaskId(null)} onDrop={(id, status) => { onStatusChange(id, status); setDraggedTaskId(null); }} />
        ) : view === "timeline" ? <TaskTimeline tasks={filteredTasks} today={today} onOpen={setEditingTask} />
          : <TaskCalendar tasks={filteredTasks} month={calendarMonth} onMonthChange={setCalendarMonth} onOpen={setEditingTask} onAddForDate={startCreate} />}

        {hasNextPage && <button className="tasks-load-more" type="button" disabled={loadingMore} onClick={onLoadMore}>{loadingMore ? "Loading tasks…" : "Load more tasks"} <ArrowDownWideNarrow size={15} /></button>}
      </section>

      <details className="tasks-analytics" open={analyticsOpen}>
        <summary onClick={(event) => { event.preventDefault(); setAnalyticsOpen((open) => !open); }}>
          <span><SlidersHorizontal size={17} aria-hidden="true" /><span><strong>Task insights</strong><small>Understand your workload at a glance</small></span></span>
          <ChevronDown size={17} className={analyticsOpen ? "is-open" : ""} aria-hidden="true" />
        </summary>
        {analyticsOpen && <div className="tasks-insights-grid">
          <div className="tasks-trend-panel"><h3>Completed each week</h3><div className="tasks-trend-bars">{completionTrend.map((week) => <div key={week.start} title={`${week.count} completed`}><span><i style={{ height: `${week.count ? Math.max(10, week.count / maxWeeklyCompletions * 100) : 3}%` }} /></span><small>{formatDate(week.start)}</small><strong>{week.count}</strong></div>)}</div><p className="tasks-insight-note">Based on completion dates of loaded tasks; this is task activity, not internship progress.</p></div>
          <div><h3>Status distribution</h3>{statusCounts.filter((item) => item.count || item.value !== "cancelled").map((item) => <MetricBar key={item.value} label={item.label} count={item.count} max={maxStatusCount} tone={item.tone} />)}</div>
          <div><h3>Priority mix</h3>{priorityCounts.map((item) => <MetricBar key={item.value} label={item.label} count={item.count} max={maxPriorityCount} tone={item.value} />)}<p className="tasks-insight-note">Completion rate uses the tasks currently loaded in this scope.</p></div>
        </div>}
      </details>

      {editingTask !== undefined && <div className="tasks-drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingTask(undefined); }}>
        <section ref={taskDialogRef} className="tasks-drawer" role="dialog" aria-modal="true" aria-labelledby="task-drawer-title" tabIndex={-1}>
          <header className="tasks-drawer-heading"><div><p className="tasks-eyebrow">{editingTask ? "TASK DETAILS" : "A NEW NEXT STEP"}</p><h2 id="task-drawer-title">{editingTask ? "Edit task" : "Create a task"}</h2></div><button type="button" className="tasks-icon-button" aria-label="Close task form" onClick={() => setEditingTask(undefined)}><X size={18} /></button></header>
          {editingTask && <div className="tasks-drawer-status">
            <label>Status<AppSelect aria-label="Task status" value={editingTask.status} onChange={(event) => { if (isTaskStatus(event.target.value)) onStatusChange(editingTask.id, event.target.value); }} disabled={saving}>{statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</AppSelect></label>
            <label>Priority<AppSelect aria-label="Task priority" value={editingTask.priority} onChange={(event) => { if (isTaskPriority(event.target.value)) onPriorityChange(editingTask.id, event.target.value); }} disabled={saving}>{priorities.map((priority) => <option key={priority.value} value={priority.value}>{priority.label}</option>)}</AppSelect></label>
          </div>}
          <form className="tasks-form" onSubmit={(event) => void saveTask(event)}>
            <label className="tasks-field">Task title<input data-dialog-initial-focus name="title" required maxLength={160} defaultValue={editingTask?.title ?? ""} placeholder="Give this next step a clear name" /></label>
            <label className="tasks-field">Description <span>Optional</span><textarea name="description" rows={3} maxLength={5000} defaultValue={editingTask?.description ?? ""} placeholder="Add context, notes, or a definition of done" /></label>
            <div className="tasks-form-grid"><label className="tasks-field">Category <span>Optional</span><input name="category" maxLength={80} defaultValue={editingTask?.category ?? ""} placeholder="e.g. Development" /></label><label className="tasks-field">Priority<AppSelect name="priority" defaultValue={editingTask?.priority ?? "medium"}>{priorities.map((priority) => <option key={priority.value} value={priority.value}>{priority.label}</option>)}</AppSelect></label></div>
            <div className="tasks-form-grid"><label className="tasks-field">Start date<input name="startDate" type="date" required defaultValue={editingTask?.startDate ?? today} /></label><label className="tasks-field">Due date <span>Optional</span><input name="dueDate" type="date" value={formDueDate} onChange={(event) => setFormDueDate(event.target.value)} /></label></div>
            {editingTask && <div className="tasks-carry-forward">
              {!carryForwardOpen ? (
                <button type="button" className="tasks-quiet-button" onClick={() => { setCarryForwardError(""); setCarryForwardOpen(true); }}>Carry forward task</button>
              ) : (
                <section className="tasks-carry-forward-form" aria-labelledby="tasks-carry-forward-title">
                  <div>
                    <h3 id="tasks-carry-forward-title">Carry this task forward</h3>
                    <p>Choose a new due date and record why the deadline changed.</p>
                  </div>
                  <label className="tasks-field">New due date
                    <input autoFocus type="date" required value={carryForwardDueDate} onChange={(event) => setCarryForwardDueDate(event.target.value)} />
                  </label>
                  <label className="tasks-field">Reason
                    <textarea required maxLength={500} rows={2} value={carryForwardReason} onChange={(event) => setCarryForwardReason(event.target.value)} placeholder="Briefly explain the change" />
                  </label>
                  {carryForwardError && <p className="tasks-error" role="alert">{carryForwardError}</p>}
                  <div className="tasks-carry-forward-actions">
                    <button className="tasks-quiet-button" type="button" aria-label="Cancel carry forward" onClick={() => { setCarryForwardOpen(false); setCarryForwardError(""); }} disabled={carryingForward}>Cancel</button>
                    <button className="tasks-primary-button" type="button" onClick={() => void carryTaskForward()} disabled={carryingForward || !carryForwardDueDate || !carryForwardReason.trim()}>{carryingForward ? "Carrying forward…" : "Update deadline"}</button>
                  </div>
                </section>
              )}
            </div>}
            <div className="tasks-form-grid"><label className="tasks-field">Task source<AppSelect name="source" defaultValue={editingTask?.source ?? "self"}><option value="self">My task</option><option value="supervisor">Supervisor</option><option value="teamMember">Team member</option><option value="other">Other</option></AppSelect></label><label className="tasks-field">Assigned by <span>Optional</span><input name="assigner" maxLength={160} defaultValue={editingTask?.assigner ?? ""} placeholder="Name" /></label></div>
            <label className="tasks-field">Estimated time <span>Optional · minutes</span><input name="estimatedMinutes" type="number" min="0" max="100000" step="1" defaultValue={editingTask?.estimatedMinutes ?? ""} /></label>
            <div className="tasks-form-grid">
              <label className="tasks-field">Project ID <span>Optional</span><input name="projectId" maxLength={128} defaultValue={editingTask?.projectId ?? ""} /></label>
              <label className="tasks-field">Responsibility ID <span>Optional</span><input name="responsibilityId" maxLength={128} defaultValue={editingTask?.responsibilityId ?? ""} /></label>
            </div>
            {editingTask && <div className="tasks-form-grid">
              <label className="tasks-field">Actual completion date <span>Optional</span><input name="actualCompletedDate" type="date" defaultValue={editingTask.actualCompletedDate ?? ""} /></label>
              <label className="tasks-field">Actual duration <span>Optional · minutes</span><input name="actualDurationMinutes" type="number" min="0" max="100000" step="1" defaultValue={editingTask.actualDurationMinutes?.toString() ?? ""} /></label>
            </div>}
            {editingTask && <label className="tasks-field">Reschedule reason <span>Required when deadline changes</span><input name="rescheduleReason" maxLength={500} /></label>}
            <label className="tasks-field">Tags <span>Comma separated</span><input name="tags" defaultValue={editingTask?.tags.join(", ") ?? ""} placeholder="api, learning, review" /></label>
            <label className="tasks-field">Subtasks <span>One per line</span><textarea name="subtasks" rows={3} defaultValue={editingTask?.subtasks.map((subtask) => subtask.title).join("\n") ?? ""} placeholder={"Validate the input\nAdd helpful errors\nTest edge cases"} /></label>
            {tasks.filter((task) => task.id !== editingTask?.id && task.status !== "done" && task.status !== "cancelled" && !task.archivedAt).length > 0 && <fieldset className="tasks-prerequisites"><legend>Prerequisites <span>Optional</span></legend>{tasks.filter((task) => task.id !== editingTask?.id && task.status !== "done" && task.status !== "cancelled" && !task.archivedAt).map((task) => <label key={task.id}><input type="checkbox" name="blockerIds" value={task.id} defaultChecked={editingTask?.blockerIds.includes(task.id) ?? false} /><span>{task.title}</span><small>{statusLabel(task.status)}</small></label>)}</fieldset>}
            {(goals.length > 0 || skills.length > 0) && <fieldset className="tasks-prerequisites"><legend>Connect to your growth <span>Optional</span></legend>
              {goals.map((goal) => <label key={`goal-${goal.id}`}><input type="checkbox" name="goalIds" value={goal.id} defaultChecked={editingTask?.goalIds.includes(goal.id) ?? false} /><span>{goal.title}</span><small>Goal · {goal.status}</small></label>)}
              {skills.map((skill) => <label key={`skill-${skill.id}`}><input type="checkbox" name="skillIds" value={skill.id} defaultChecked={editingTask?.skillIds.includes(skill.id) ?? false} /><span>{skill.name}</span><small>Skill</small></label>)}
            </fieldset>}
            <details className="tasks-advanced-fields"><summary>More details <ChevronDown size={15} /></summary>
              <label className="tasks-field">Instructions<textarea name="instructions" rows={3} maxLength={5000} defaultValue={editingTask?.instructions ?? ""} placeholder="How should this work be done?" /></label>
              <label className="tasks-field">Expected outcome<textarea name="expectedOutcome" rows={2} maxLength={3000} defaultValue={editingTask?.expectedOutcome ?? ""} placeholder="What does done look like?" /></label>
              <label className="tasks-field">Evidence links <span>One URL per line</span><textarea name="evidenceLinks" rows={2} defaultValue={editingTask?.evidenceLinks.join("\n") ?? ""} placeholder="https://…" /></label>
              <label className="tasks-field">Private notes<textarea name="notes" rows={3} maxLength={5000} defaultValue={editingTask?.notes ?? ""} /></label>
            </details>
            {editingTask?.blockerIds.some((id) => !tasks.some((task) => task.id === id && task.status === "done")) && <p className="tasks-dependency-note" role="status">Complete the prerequisite tasks before starting or completing this one.</p>}
            {editingTask?.status === "done" && <p className="tasks-completion-note">Nice work. Want to capture the outcome or learning? <Link to={`/journal?date=${today}`} onClick={() => setEditingTask(undefined)}>Open today’s journal <ArrowRight size={12} /></Link></p>}
            {editingTask && activities.some((activity) => activity.taskId === editingTask.id) && <div className="tasks-linked-activity"><h3><Clock3 size={15} /> Linked work time</h3>{activities.filter((activity) => activity.taskId === editingTask.id).slice(0, 4).map((activity) => <p key={activity.id}><span>{activity.title}</span><Link to={`/journal?date=${activity.workDate}`} onClick={() => setEditingTask(undefined)}>Journal · {formatDate(activity.workDate)} <ArrowRight size={12} /></Link></p>)}</div>}
            {editingTask && editingTask.subtasks.length > 0 && <div className="tasks-checklist"><h3>Checklist <span>{editingTask.subtasks.filter((item) => item.completed).length} of {editingTask.subtasks.length}</span></h3>{editingTask.subtasks.map((subtask) => <label key={subtask.id}><input type="checkbox" checked={subtask.completed} disabled={saving} onChange={(event) => void toggleSubtask(editingTask.id, subtask.id, event.target.checked)} /><span className={subtask.completed ? "is-complete" : ""}>{subtask.title}</span></label>)}</div>}
            {editingTask && <div className="tasks-progress-update">
              <h3>Progress updates</h3>
              <label>Update<textarea value={progressText} onChange={(event) => setProgressText(event.target.value)} maxLength={3000} rows={3} /></label>
              <label>Progress <input type="number" min="0" max="100" step="5" value={progressPercent} onChange={(event) => setProgressPercent(event.target.value)} /></label>
              <button type="button" className="tasks-button" disabled={saving || !progressText.trim()} onClick={() => void addTaskUpdate()}>Add progress update</button>
              {taskUpdatesLoading ? <p role="status">Loading updates…</p> : taskUpdates.length ? (
                <ul>{taskUpdates.map((update) => <li key={update.id}><b>{update.progressPercent}%</b><span>{update.text}</span></li>)}</ul>
              ) : <p>No progress updates yet.</p>}
            </div>}
            <div className="tasks-drawer-actions">
              {editingTask && <button className="tasks-danger-button" type="button" onClick={async () => {
                const confirmed = await confirm({
                  title: "Delete this task?",
                  message: `“${editingTask.title}” can be restored using Undo after deletion.`,
                  confirmLabel: "Delete task",
                  tone: "danger"
                });
                if (confirmed && await onDelete(editingTask.id)) setEditingTask(undefined);
              }} disabled={saving}><Trash2 size={15} /> Delete</button>}
              <button className="tasks-quiet-button" type="button" onClick={() => setEditingTask(undefined)}>Cancel</button>
              <button className="tasks-primary-button" type="submit" disabled={saving}>{saving ? "Saving…" : editingTask ? "Save changes" : "Create task"}</button>
            </div>
          </form>
        </section>
      </div>}
    </div>
  );
}

function TaskList({ tasks, activities, today, selectedIds, onSelect, onOpen, onStatusChange, onPriorityChange, onArchive, archiveMode, saving }: {
  tasks: Task[]; activities: Activity[]; today: string; selectedIds: string[]; onSelect: (id: string) => void; onOpen: (task: Task) => void;
  onStatusChange: (id: string, status: TaskStatus) => void; onPriorityChange: (id: string, priority: TaskPriority) => void;
  onArchive: (id: string, archived: boolean) => void; archiveMode: boolean; saving: boolean;
}) {
  return <div className="tasks-list-wrap">
    <div className="tasks-list-header"><label><input type="checkbox" aria-label="Select all visible tasks" checked={tasks.length > 0 && tasks.every((task) => selectedIds.includes(task.id))} onChange={() => tasks.forEach((task) => onSelect(task.id))} /> Task</label><span>Priority</span><span>Status</span><span>Due</span><span>Actions</span></div>
    {tasks.map((task) => <TaskRow key={task.id} task={task} today={today} activities={activities} selected={selectedIds.includes(task.id)} onSelect={() => onSelect(task.id)} onOpen={() => onOpen(task)} onStatusChange={(status) => onStatusChange(task.id, status)} onPriorityChange={(priority) => onPriorityChange(task.id, priority)} onArchive={() => onArchive(task.id, !archiveMode)} archiveMode={archiveMode} saving={saving} />)}
  </div>;
}

function TaskRow({ task, today, activities, selected, onSelect, onOpen, onStatusChange, onPriorityChange, onArchive, archiveMode, saving }: {
  task: Task; today: string; activities: Activity[]; selected: boolean; onSelect: () => void; onOpen: () => void;
  onStatusChange: (status: TaskStatus) => void; onPriorityChange: (priority: TaskPriority) => void;
  onArchive: () => void; archiveMode: boolean; saving: boolean;
}) {
  const totalMinutes = activities.filter((activity) => activity.taskId === task.id).reduce((sum, activity) => sum + Math.max(0, activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000, 0);
  const isOverdue = task.dueDate && task.dueDate < today && task.status !== "done" && task.status !== "cancelled";
  return <article className={`tasks-row${isOverdue ? " is-overdue" : ""}`}>
    <label className="tasks-row-select"><input type="checkbox" checked={selected} onChange={onSelect} /><span className="sr-only">Select {task.title}</span></label>
    <div className="tasks-row-main"><button className="tasks-task-title" type="button" onClick={onOpen}>{task.title}</button><p>{[task.category, `${task.subtasks.filter((subtask) => subtask.completed).length}/${task.subtasks.length} subtasks`].filter((part) => part && part !== "0/0 subtasks").join(" · ") || "A small step toward your internship goals"}</p><div className="tasks-row-meta">{task.tags.slice(0, 3).map((tag) => <span className="tasks-tag" key={tag}>{tag}</span>)}{totalMinutes > 0 && <span className="tasks-time"><Clock3 size={12} /> {formatDuration(totalMinutes)} logged</span>}</div></div>
    <label className="tasks-row-select-control"><span className="sr-only">Priority for {task.title}</span><AppSelect value={task.priority} disabled={saving} onChange={(event) => { if (isTaskPriority(event.target.value)) onPriorityChange(event.target.value); }}>{priorities.map((priority) => <option key={priority.value} value={priority.value}>{priority.label}</option>)}</AppSelect></label>
    <label className="tasks-row-select-control"><span className="sr-only">Status for {task.title}</span><AppSelect value={task.status} disabled={saving} onChange={(event) => { if (isTaskStatus(event.target.value)) onStatusChange(event.target.value); }}>{statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</AppSelect></label>
    <span className={`tasks-due${isOverdue ? " is-overdue" : ""}`}>{task.dueDate ? (isOverdue ? `Overdue · ${formatDate(task.dueDate)}` : formatDate(task.dueDate)) : "No due date"}</span>
    <button className="tasks-icon-button" type="button" aria-label={`${archiveMode ? "Restore" : "Archive"} ${task.title}`} title={archiveMode ? "Restore task" : "Archive task"} onClick={onArchive}><Archive size={15} /></button>
  </article>;
}

function TaskBoard({ tasks, activities, today, selectedIds, onSelect, onOpen, onStatusChange, onPriorityChange, onArchive, archiveMode, saving, draggedTaskId, onDragStart, onDragEnd, onDrop }: {
  tasks: Task[]; activities: Activity[]; today: string; selectedIds: string[]; onSelect: (id: string) => void; onOpen: (task: Task) => void;
  onStatusChange: (id: string, status: TaskStatus) => void; onPriorityChange: (id: string, priority: TaskPriority) => void;
  onArchive: (id: string, archived: boolean) => void; archiveMode: boolean; saving: boolean; draggedTaskId: string | null;
  onDragStart: (id: string) => void; onDragEnd: () => void; onDrop: (id: string, status: TaskStatus) => void;
}) {
  return <div className="tasks-board" aria-label="Task board">{statuses.filter((status) => status.value !== "cancelled").map((column) => {
    const columnTasks = tasks.filter((task) => task.status === column.value);
    return <section key={column.value} className={`tasks-board-column tone-${column.tone}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); if (draggedTaskId) onDrop(draggedTaskId, column.value); }}>
      <header><span className={`tasks-status-dot tone-${column.tone}`} /><h3>{column.label}</h3><span>{columnTasks.length}</span></header>
      {columnTasks.length === 0 ? <p className="tasks-board-empty">Nothing here yet</p> : columnTasks.map((task) => <article className="tasks-board-card" key={task.id} draggable onDragStart={() => onDragStart(task.id)} onDragEnd={onDragEnd}>
        <div className="tasks-board-card-top"><label><input type="checkbox" checked={selectedIds.includes(task.id)} onChange={() => onSelect(task.id)} /><span className="sr-only">Select {task.title}</span></label><span className={`tasks-priority-pill priority-${task.priority}`}>{task.priority}</span></div>
        <button className="tasks-task-title" type="button" onClick={() => onOpen(task)}>{task.title}</button><p>{task.category || "Internship task"}</p>
        <div className="tasks-board-card-bottom"><span className={task.dueDate && task.dueDate < today && task.status !== "done" ? "is-overdue" : ""}>{task.dueDate ? formatDate(task.dueDate) : "No deadline"}</span><AppSelect aria-label={`Move ${task.title} to status`} value={task.status} disabled={saving} onChange={(event) => { if (isTaskStatus(event.target.value)) onStatusChange(task.id, event.target.value); }}>{statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</AppSelect></div>
        {activities.some((activity) => activity.taskId === task.id) && <small>{formatDuration(activities.filter((activity) => activity.taskId === task.id).reduce((sum, activity) => sum + (activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000, 0))} tracked</small>}
        <button className="tasks-board-archive" type="button" onClick={() => onArchive(task.id, !archiveMode)}>{archiveMode ? "Restore" : "Archive"}</button>
        <label className="sr-only">Priority <AppSelect value={task.priority} onChange={(event) => { if (isTaskPriority(event.target.value)) onPriorityChange(task.id, event.target.value); }}>{priorities.map((priority) => <option key={priority.value} value={priority.value}>{priority.label}</option>)}</AppSelect></label>
      </article>)}
    </section>;
  })}</div>;
}

function TaskTimeline({ tasks, today, onOpen }: { tasks: Task[]; today: string; onOpen: (task: Task) => void }) {
  const ordered = [...tasks].sort((a, b) => (a.startDate || a.dueDate || "").localeCompare(b.startDate || b.dueDate || ""));
  return <div className="tasks-timeline"><div className="tasks-timeline-axis"><span>Started</span><span>Due / next</span></div>{ordered.map((task) => {
    const overdue = task.dueDate && task.dueDate < today && task.status !== "done" && task.status !== "cancelled";
    return <button className="tasks-timeline-row" key={task.id} type="button" onClick={() => onOpen(task)}><span className="tasks-timeline-date">{formatDate(task.startDate)}</span><span className={`tasks-timeline-track${overdue ? " is-overdue" : ""}`}><i style={{ left: "3%", width: task.dueDate ? "72%" : "30%" }} /><b>{task.title}</b></span><span className="tasks-timeline-date">{task.dueDate ? formatDate(task.dueDate) : "No deadline"}</span></button>;
  })}</div>;
}

function TaskCalendar({ tasks, month, onMonthChange, onOpen, onAddForDate }: { tasks: Task[]; month: string; onMonthChange: (month: string) => void; onOpen: (task: Task) => void; onAddForDate: (date: string) => void }) {
  const [expandedDates, setExpandedDates] = useState<string[]>([]);
  const date = new Date(`${month}T12:00:00`);
  const year = date.getFullYear();
  const monthIndex = date.getMonth();
  const offset = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const monthTasks = tasks.filter((task) => task.dueDate?.slice(0, 7) === month.slice(0, 7));
  const noDueDateTasks = tasks.filter((task) => !task.dueDate);
  function shiftMonth(amount: number) {
    const next = new Date(year, monthIndex + amount, 1, 12);
    onMonthChange(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-01`);
  }
  return <div className="tasks-calendar">
    <div className="tasks-calendar-heading"><button type="button" aria-label="Previous month" onClick={() => shiftMonth(-1)}><ChevronLeft size={17} /></button><h3>{date.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h3><button type="button" aria-label="Next month" onClick={() => shiftMonth(1)}><ChevronRight size={17} /></button></div>
    <div className="tasks-calendar-grid" role="grid" aria-label="Tasks by due date">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span className="tasks-calendar-weekday" key={day}>{day}</span>)}{Array.from({ length: offset }, (_, index) => <span key={`empty-${index}`} className="tasks-calendar-empty" />)}{Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1;
      const dateKey = `${month.slice(0, 7)}-${String(day).padStart(2, "0")}`;
      const dayTasks = monthTasks.filter((task) => task.dueDate === dateKey);
      const expanded = expandedDates.includes(dateKey);
      const overflowId = `tasks-calendar-overflow-${dateKey}`;
      const remainingCount = dayTasks.length - 3;
      return <div className="tasks-calendar-day" role="gridcell" key={dateKey}>
        <strong>{day}</strong>
        {dayTasks.slice(0, 3).map((task) => <button key={task.id} type="button" title={task.title} onClick={() => onOpen(task)}><i className={`tasks-status-dot tone-${statusTone(task.status)}`} />{task.title}</button>)}
        {remainingCount > 0 && <>
          <button className="tasks-calendar-more" type="button" aria-expanded={expanded} aria-controls={overflowId}
            aria-label={`${expanded ? "Show fewer tasks" : `Show ${remainingCount} more task${remainingCount === 1 ? "" : "s"}`} for ${formatDate(dateKey)}`}
            onClick={() => setExpandedDates((current) => expanded
              ? current.filter((value) => value !== dateKey)
              : [...current, dateKey])}>
            {expanded ? "Show fewer" : `+${remainingCount} more`}
          </button>
          <div id={overflowId} className="tasks-calendar-overflow" hidden={!expanded}>
            {dayTasks.slice(3).map((task) => <button key={task.id} type="button" title={task.title} onClick={() => onOpen(task)}><i className={`tasks-status-dot tone-${statusTone(task.status)}`} />{task.title}</button>)}
          </div>
        </>}
        <button className="tasks-calendar-add" type="button" aria-label={`Add task due ${formatDate(dateKey)}`} onClick={() => onAddForDate(dateKey)}><Plus size={12} /><span>Add</span></button>
      </div>;
    })}</div>
    {noDueDateTasks.length > 0 && <p className="tasks-calendar-no-date">{noDueDateTasks.length} task{noDueDateTasks.length === 1 ? "" : "s"} without a due date aren’t shown on the calendar.</p>}
  </div>;
}

function StatCard({ label, value, note, icon, tone }: { label: string; value: string; note: string; icon: ReactNode; tone: string }) {
  return <article className={`tasks-stat-card tone-${tone}`}><span className="tasks-stat-icon">{icon}</span><div><p>{label}</p><strong>{value}</strong><small>{note}</small></div></article>;
}

function MetricBar({ label, count, max, tone }: { label: string; count: number; max: number; tone: string }) {
  return <div className="tasks-metric-bar"><div><span>{label}</span><strong>{count}</strong></div><i><b className={`tone-${tone}`} style={{ width: `${Math.max(count ? 6 : 0, count / max * 100)}%` }} /></i></div>;
}

function readSavedView(userId: string): TaskView {
  try {
    const saved = window.localStorage.getItem(`internshipos.tasks.view.${userId}`);
    return saved === "board" || saved === "timeline" || saved === "calendar" ? saved : "list";
  } catch {
    return "list";
  }
}

function createId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function startOfWeek(date: string): string {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate() - (value.getDay() + 6) % 7);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function shiftDate(date: string, amount: number): string {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate() + amount);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function dateInTimezone(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
}

function formatDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatDuration(minutes: number): string {
  const rounded = Math.round(minutes);
  if (!rounded) return "<1m";
  const hours = Math.floor(rounded / 60);
  const remaining = rounded % 60;
  return hours ? `${hours}h${remaining ? ` ${remaining}m` : ""}` : `${remaining}m`;
}

function scopeLabel(scope: TimeScope): string {
  return scope === "all" ? "All loaded task records" : scope === "week" ? "Started this week" : "Started this month";
}

function statusLabel(status: TaskStatus): string {
  return statuses.find((item) => item.value === status)?.label ?? status;
}

function statusTone(status: TaskStatus): string {
  return statuses.find((item) => item.value === status)?.tone ?? "todo";
}

function isTaskPriority(value: string): value is TaskPriority {
  return priorities.some((priority) => priority.value === value);
}

function isTaskStatus(value: string): value is TaskStatus {
  return statuses.some((status) => status.value === value);
}

function isTaskSource(value: string): value is Task["source"] {
  return value === "self" || value === "supervisor" || value === "teamMember" || value === "other";
}