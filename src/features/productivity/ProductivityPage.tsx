import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ClipboardList,
  Clock3,
  LayoutDashboard,
  ListTodo,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  Pause,
  Play,
  Square,
  LogOut
} from "lucide-react";
import { ThemeControl } from "../../app/theme/ThemeControl";
import { MobileBottomNavigation } from "../../app/MobileBottomNavigation";
import { useTheme } from "../../app/theme/ThemeProvider";
import { getFirebaseClient } from "../../lib/firebase/client";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { useAuth } from "../auth/AuthProvider";
import { getUserProfile } from "../auth/profile";
import { listInternships, transitionInternship, type Internship } from "../internship/internshipService";
import { NotificationBell } from "../notifications/NotificationBell";
import type { TaskTrendDatum } from "./DashboardCharts";
import { buildCumulativeHoursData, getDashboardDateRange, startOfWeek, type CumulativeHoursDatum, type DashboardPeriod } from "./dashboardCalculations";
import {
  createDashboardGoal,
  createDashboardEvent,
  createDashboardSkill,
  createSupervisorFeedback,
  getDailyFocus,
  getLatestSupervisorFeedback,
  getWeeklyReview,
  listDashboardEvents,
  listDashboardGoals,
  listDashboardSkills,
  saveDailyFocus,
  saveWeeklyReview,
  updateDashboardGoal,
  updateDashboardSkill,
  type DashboardGoal,
  type DashboardEvent,
  type DashboardSkill,
  type DailyFocus,
  type SupervisorFeedback,
  type WeeklyReview
} from "./dashboardService";
import {
  createActivity,
  createTask,
  deleteActivity as removeActivity,
  endAttendanceSession,
  endAttendanceBreak,
  getAttendanceSession,
  getLatestAttendanceSession,
  getDailyLog,
  listActivities,
  listAttendanceDays,
  listAttendanceSessions,
  listDeletedActivities,
  listDailyLogs,
  listTasks,
  localDateTimeToInstant,
  recordAttendanceDay,
  restoreActivity,
  saveDailyLog,
  startAttendanceBreak,
  startAttendanceSession,
  updateTaskStatus,
  updateTaskPriority,
  type Activity,
  type ActivityCategory,
  type AttendanceDay,
  type AttendanceDayType,
  type AttendanceSession,
  type TaskInput,
  type TaskPriority,
  type TaskSource,
  type TaskStatus,
  type Task
} from "./productivityService";

type Section = "dashboard" | "journal" | "tasks" | "attendance";
const initialInternshipCursor: QueryDocumentSnapshot | null = null;
const WeeklyHoursChart = lazy(async () => {
  const charts = await import("./DashboardCharts");
  return { default: charts.WeeklyHoursChart };
});
const TaskTrendChart = lazy(async () => {
  const charts = await import("./DashboardCharts");
  return { default: charts.TaskTrendChart };
});
const CumulativeHoursChart = lazy(async () => {
  const charts = await import("./DashboardCharts");
  return { default: charts.CumulativeHoursChart };
});

function parseDateParam(value: string | null, fallback: string): string {
  return value && isDateOnly(value) ? value : fallback;
}

function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

const navigation: Array<{ id: Section; label: string; Icon: typeof LayoutDashboard }> = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { id: "journal", label: "Daily journal", Icon: BookOpen },
  { id: "tasks", label: "Tasks", Icon: ListTodo },
  { id: "attendance", label: "Attendance", Icon: CalendarDays }
];

export function ProductivityPage({ sectionOverride }: { sectionOverride: Section }) {
  const section = sectionOverride;
  const { user, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [actionError, setActionError] = useState("");
  const [saving, setSaving] = useState(false);
  const [quickEntryOpen, setQuickEntryOpen] = useState(false);
  const [dashboardPeriod, setDashboardPeriod] = useState<DashboardPeriod>("thisWeek");
  const [customRange, setCustomRange] = useState({ start: "", end: "" });

  const profileQuery = useQuery({
    queryKey: ["profile", user?.uid],
    enabled: Boolean(user),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      return getUserProfile(await client.getFirestore(), user.uid);
    }
  });
  const internshipsQuery = useInfiniteQuery({
    queryKey: ["internships", user?.uid],
    initialPageParam: initialInternshipCursor,
    enabled: Boolean(user),
    queryFn: async ({ pageParam }) => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      return listInternships(await client.getFirestore(), user.uid, pageParam);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor
  });

  const profile = profileQuery.data;
  const internships = internshipsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const activeInternship = internships.find((item) => item.id === profile?.activeInternshipId);
  const internshipReadyToStart = internships.find((item) => item.status === "notStarted");
  const historicalInternship = internships.find((item) => item.status === "completed" || item.status === "archived");
  const dashboardInternship = activeInternship ?? internshipReadyToStart ?? historicalInternship;
  const internship = section === "dashboard" ? dashboardInternship : activeInternship;
  const contextInternship = activeInternship ?? internshipReadyToStart ?? historicalInternship;
  useEffect(() => {
    if (
      profile?.activeInternshipId
      && !internship
      && internshipsQuery.hasNextPage
      && !internshipsQuery.isFetchingNextPage
    ) {
      void internshipsQuery.fetchNextPage();
    }
  }, [
    profile?.activeInternshipId,
    internship,
    internshipsQuery.fetchNextPage,
    internshipsQuery.hasNextPage,
    internshipsQuery.isFetchingNextPage
  ]);
  const timezone = internship?.timezone || profile?.timezone || "UTC";
  const today = dateInTimezone(new Date(), timezone);
  const journalDate = parseDateParam(searchParams.get("date"), today);
  const monthStart = `${today.slice(0, 7)}-01`;
  const weekStart = shiftDate(today, -6);
  const weeklyReviewStart = startOfWeek(today);
  const dashboardRange = getDashboardDateRange(today, dashboardPeriod, customRange);
  const baseKey = ["productivity", user?.uid, internship?.id] as const;
  const enabled = Boolean(user && internship);

  const dashboardQuery = useQuery({
    queryKey: [...baseKey, "dashboard", dashboardRange.start, dashboardRange.end],
    enabled: enabled && section === "dashboard",
    queryFn: async () => {
      const firestore = await getFirestore();
      const heatmapStart = shiftDate(today, -34);
      const separateActivityRanges = dashboardRange.start < heatmapStart;
      const periodIncludesToday = dashboardRange.start <= today && dashboardRange.end >= today;
      const [activities, separateHeatmapActivities, logs, tasks, attendanceDays, separateTodayLog, separateTodayAttendanceDays] = await Promise.all([
        listActivities(
          firestore,
          user!.uid,
          internship!.id,
          separateActivityRanges ? dashboardRange.start : heatmapStart,
          separateActivityRanges ? dashboardRange.end : today,
          200
        ),
        separateActivityRanges
          ? listActivities(firestore, user!.uid, internship!.id, heatmapStart, today, 200)
          : Promise.resolve(null),
        listDailyLogs(firestore, user!.uid, internship!.id, dashboardRange.start, dashboardRange.end),
        listTasks(firestore, user!.uid, internship!.id),
        listAttendanceDays(firestore, user!.uid, internship!.id, dashboardRange.start, dashboardRange.end),
        periodIncludesToday ? Promise.resolve(null) : getDailyLog(firestore, user!.uid, internship!.id, today),
        periodIncludesToday ? Promise.resolve(null) : listAttendanceDays(firestore, user!.uid, internship!.id, today, today)
      ]);
      return {
        activities,
        heatmapActivities: separateHeatmapActivities ?? activities,
        logs,
        tasks,
        attendanceDays,
        todayLog: separateTodayLog ?? logs.find((log) => log.businessDate === today) ?? null,
        todayAttendanceDay: separateTodayAttendanceDays?.[0]
          ?? attendanceDays.find((day) => day.businessDate === today)
          ?? null
      };
    }
  });
  const dashboardContextQuery = useQuery({
    queryKey: [...baseKey, "dashboard-context", today, weeklyReviewStart],
    enabled: enabled && section === "dashboard" && Boolean(dashboardQuery.data),
    queryFn: async () => {
      const firestore = await getFirestore();
      const [skills, goals, focus, weeklyReview, events, latestFeedback] = await Promise.all([
        listDashboardSkills(firestore, user!.uid, internship!.id),
        listDashboardGoals(firestore, user!.uid, internship!.id),
        getDailyFocus(firestore, user!.uid, internship!.id, today),
        getWeeklyReview(firestore, user!.uid, internship!.id, weeklyReviewStart),
        listDashboardEvents(firestore, user!.uid, internship!.id, today, shiftDate(today, 60)),
        getLatestSupervisorFeedback(firestore, user!.uid, internship!.id)
      ]);
      const attendanceDay = dashboardQuery.data?.todayAttendanceDay ?? null;
      const session = attendanceDay?.activeSessionId
        ? await getAttendanceSession(firestore, user!.uid, internship!.id, today, attendanceDay.activeSessionId)
        : await getLatestAttendanceSession(firestore, user!.uid, internship!.id, today);
      return { skills, goals, focus, weeklyReview, attendanceDay, session, events, latestFeedback };
    }
  });
  const journalQuery = useQuery({
    queryKey: [...baseKey, "journal", journalDate],
    enabled: enabled && section === "journal",
    queryFn: async () => {
      const firestore = await getFirestore();
      const [log, activities, tasks, deletedActivities] = await Promise.all([
        getDailyLog(firestore, user!.uid, internship!.id, journalDate),
        listActivities(firestore, user!.uid, internship!.id, journalDate, journalDate),
        listTasks(firestore, user!.uid, internship!.id),
        listDeletedActivities(firestore, user!.uid, internship!.id)
      ]);
      return { log, activities, tasks, deletedActivities };
    }
  });
  const tasksQuery = useQuery({
    queryKey: [...baseKey, "tasks"],
    enabled: enabled && section === "tasks",
    queryFn: async () => {
      const firestore = await getFirestore();
      const [tasks, activities] = await Promise.all([
        listTasks(firestore, user!.uid, internship!.id),
        listActivities(firestore, user!.uid, internship!.id, weekStart, today)
      ]);
      return { tasks, activities };
    }
  });
  const attendanceQuery = useQuery({
    queryKey: [...baseKey, "attendance", monthStart, today],
    enabled: enabled && section === "attendance",
    queryFn: async () => {
      const firestore = await getFirestore();
      const [days, sessions] = await Promise.all([
        listAttendanceDays(firestore, user!.uid, internship!.id, monthStart, today),
        listAttendanceSessions(firestore, user!.uid, internship!.id, today)
      ]);
      return { days, sessions };
    }
  });

  const activeQuery = section === "dashboard" ? dashboardQuery
    : section === "journal" ? journalQuery
      : section === "tasks" ? tasksQuery : attendanceQuery;
  const loadError = profileQuery.error ?? internshipsQuery.error ?? activeQuery.error;
  const isLoading = profileQuery.isLoading || internshipsQuery.isLoading || (enabled && activeQuery.isLoading);

  async function startInternship(internshipToStart: Internship) {
    if (!user) return;
    setSaving(true);
    setActionError("");
    try {
      await transitionInternship(await getFirestore(), user.uid, internshipToStart.id, "active");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["internships", user.uid] }),
        queryClient.invalidateQueries({ queryKey: ["profile", user.uid] })
      ]);
    } catch (reason) {
      setActionError(readableError(reason, "The internship could not be started."));
    } finally {
      setSaving(false);
    }
  }

  async function invalidateProductivity() {
    if (!user || !internship) return;
    await queryClient.invalidateQueries({ queryKey: [...baseKey] });
  }

  async function saveJournal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !internship || !profile) return;
    setSaving(true);
    setActionError("");
    const formData = new FormData(event.currentTarget);
    try {
      const firestore = await getFirestore();
      await saveDailyLog(firestore, user.uid, internship.id, {
        businessDate: journalDate,
        timezone,
        priorities: String(formData.get("priorities") ?? ""),
        accomplishments: String(formData.get("accomplishments") ?? ""),
        learning: String(formData.get("learning") ?? ""),
        challenges: String(formData.get("challenges") ?? ""),
        solutions: String(formData.get("solutions") ?? ""),
        reflection: String(formData.get("reflection") ?? ""),
        tomorrowFocus: String(formData.get("tomorrowFocus") ?? ""),
        status: String(formData.get("status")) === "published" ? "published" : "draft",
        revision: journalQuery.data?.log?.revision ?? 0
      });
      await invalidateProductivity();
    } catch (reason) {
      setActionError(readableError(reason, "The journal entry could not be saved."));
    } finally {
      setSaving(false);
    }
  }

  async function addActivity(event: FormEvent<HTMLFormElement>): Promise<boolean> {
    event.preventDefault();
    if (!user || !internship || !profile) return false;
    setSaving(true);
    setActionError("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    try {
      const activityDate = String(formData.get("activityDate") ?? journalDate);
      const startTime = String(formData.get("startTime") ?? "");
      const endTime = String(formData.get("endTime") ?? "");
      const startAt = localDateTimeToInstant(activityDate, startTime, timezone);
      const endDate = formData.get("overnight") === "on" ? shiftDate(activityDate, 1) : activityDate;
      const endAt = localDateTimeToInstant(endDate, endTime, timezone);
      const category = String(formData.get("category") ?? "");
      if (!isActivityCategory(category)) throw new Error("Choose a valid activity category.");
      const taskId = String(formData.get("taskId") ?? "");
      await createActivity(await getFirestore(), user.uid, internship.id, {
        workDate: activityDate,
        timezone,
        title: String(formData.get("title") ?? ""),
        category,
        description: String(formData.get("description") ?? ""),
        startAt,
        endAt,
        taskId: taskId || null,
        unplanned: formData.get("unplanned") === "on"
      });
      await invalidateProductivity();
      form.reset();
      return true;
    } catch (reason) {
      setActionError(readableError(reason, "The activity could not be saved."));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function addTask(event: FormEvent<HTMLFormElement>): Promise<boolean> {
    event.preventDefault();
    if (!user || !internship) return false;
    setSaving(true);
    setActionError("");
    const form = event.currentTarget;
    try {
      const formData = new FormData(form);
      const priority = String(formData.get("priority") ?? "medium");
      const source = String(formData.get("source") ?? "self");
      if (!isTaskPriority(priority) || !isTaskSource(source)) throw new Error("Choose a valid task priority and source.");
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
        estimatedMinutes: formData.get("estimatedMinutes")
          ? Number(formData.get("estimatedMinutes")) : null
      };
      await createTask(await getFirestore(), user.uid, internship.id, input);
      await invalidateProductivity();
      form.reset();
      return true;
    } catch (reason) {
      setActionError(readableError(reason, "The task could not be saved."));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function changeTaskStatus(taskId: string, status: TaskStatus) {
    if (!user || !internship) return;
    setActionError("");
    try {
      await updateTaskStatus(await getFirestore(), user.uid, internship.id, taskId, status);
      if (status === "done" && dashboardContextQuery.data?.focus.taskIds.includes(taskId)) {
        const currentFocus = dashboardContextQuery.data.focus;
        await saveDailyFocus(await getFirestore(), user.uid, internship.id, {
          ...currentFocus,
          taskIds: currentFocus.taskIds.filter((id) => id !== taskId)
        });
      }
      await invalidateProductivity();
    } catch (reason) {
      setActionError(readableError(reason, "The task status could not be changed."));
    }
  }

  async function changeTaskPriority(taskId: string, priority: TaskPriority) {
    if (!user || !internship) return;
    setActionError("");
    try {
      await updateTaskPriority(await getFirestore(), user.uid, internship.id, taskId, priority);
      await invalidateProductivity();
    } catch (reason) {
      setActionError(readableError(reason, "The task priority could not be changed."));
    }
  }

  async function toggleDailyFocus(taskId: string) {
    if (!user || !internship || !dashboardContextQuery.data) return;
    const current = dashboardContextQuery.data.focus;
    const taskIds = current.taskIds.includes(taskId)
      ? current.taskIds.filter((id) => id !== taskId)
      : [...current.taskIds, taskId];
    setActionError("");
    try {
      await saveDailyFocus(await getFirestore(), user.uid, internship.id, { ...current, taskIds });
      await queryClient.invalidateQueries({ queryKey: [...baseKey, "dashboard-context"] });
    } catch (reason) {
      setActionError(readableError(reason, "Today's focus could not be saved."));
    }
  }

  async function saveWeeklyReflection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !internship || !dashboardContextQuery.data) return;
    const previous = dashboardContextQuery.data.weeklyReview;
    const formData = new FormData(event.currentTarget);
    const review: WeeklyReview = {
      weekStart: weeklyReviewStart,
      accomplishments: String(formData.get("accomplishments") ?? ""),
      learning: String(formData.get("learning") ?? ""),
      challenges: String(formData.get("challenges") ?? ""),
      improveNextWeek: String(formData.get("improveNextWeek") ?? ""),
      linkedJournalDates: formData.getAll("linkedJournalDates").map(String),
      linkedGoalIds: formData.getAll("linkedGoalIds").map(String),
      linkedSkillIds: formData.getAll("linkedSkillIds").map(String),
      revision: previous?.revision ?? 0
    };
    setSaving(true);
    setActionError("");
    try {
      await saveWeeklyReview(await getFirestore(), user.uid, internship.id, review);
      await queryClient.invalidateQueries({ queryKey: [...baseKey, "dashboard-context"] });
    } catch (reason) {
      setActionError(readableError(reason, "The weekly reflection could not be saved."));
    } finally {
      setSaving(false);
    }
  }

  async function addDashboardSkill(event: FormEvent<HTMLFormElement>): Promise<boolean> {
    event.preventDefault();
    if (!user || !internship) return false;
    const formData = new FormData(event.currentTarget);
    setSaving(true);
    setActionError("");
    try {
      await createDashboardSkill(await getFirestore(), user.uid, internship.id, {
        name: String(formData.get("name") ?? ""),
        startingLevel: Number(formData.get("startingLevel")),
        currentLevel: Number(formData.get("currentLevel")),
        targetLevel: Number(formData.get("targetLevel")),
        lastAssessedDate: today
      });
      await queryClient.invalidateQueries({ queryKey: [...baseKey, "dashboard-context"] });
      return true;
    } catch (reason) {
      setActionError(readableError(reason, "The skill assessment could not be saved."));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function addDashboardGoal(event: FormEvent<HTMLFormElement>): Promise<boolean> {
    event.preventDefault();
    if (!user || !internship) return false;
    const formData = new FormData(event.currentTarget);
    const milestoneTitle = String(formData.get("milestoneTitle") ?? "").trim();
    const milestoneDate = String(formData.get("milestoneDate") ?? "");
    setSaving(true);
    setActionError("");
    try {
      await createDashboardGoal(await getFirestore(), user.uid, internship.id, {
        title: String(formData.get("title") ?? ""),
        description: String(formData.get("description") ?? ""),
        targetDate: String(formData.get("targetDate") ?? "") || null,
        status: "active",
        milestones: milestoneTitle ? [{
          title: milestoneTitle,
          targetDate: milestoneDate || null,
          completed: false
        }] : []
      });
      await queryClient.invalidateQueries({ queryKey: [...baseKey, "dashboard-context"] });
      return true;
    } catch (reason) {
      setActionError(readableError(reason, "The goal could not be saved."));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function createDashboardEventForm(event: FormEvent<HTMLFormElement>): Promise<boolean> {
    event.preventDefault();
    if (!user || !internship) return false;
    const formData = new FormData(event.currentTarget);
    const type = String(formData.get("type") ?? "");
    if (!isDashboardEventType(type)) {
      setActionError("Choose a valid event type.");
      return false;
    }
    setSaving(true);
    setActionError("");
    try {
      await createDashboardEvent(await getFirestore(), user.uid, internship.id, {
        title: String(formData.get("title") ?? ""),
        date: String(formData.get("date") ?? ""),
        type
      });
      await queryClient.invalidateQueries({ queryKey: [...baseKey, "dashboard-context"] });
      return true;
    } catch (reason) {
      setActionError(readableError(reason, "The event could not be saved."));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function createFeedbackForm(event: FormEvent<HTMLFormElement>): Promise<boolean> {
    event.preventDefault();
    if (!user || !internship) return false;
    const formData = new FormData(event.currentTarget);
    setSaving(true);
    setActionError("");
    try {
      await createSupervisorFeedback(await getFirestore(), user.uid, internship.id, {
        date: String(formData.get("date") ?? ""),
        from: String(formData.get("from") ?? ""),
        comment: String(formData.get("comment") ?? "")
      });
      await queryClient.invalidateQueries({ queryKey: [...baseKey, "dashboard-context"] });
      return true;
    } catch (reason) {
      setActionError(readableError(reason, "The feedback could not be saved."));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function updateDashboardSkillLevel(skillId: string, currentLevel: number) {
    if (!user || !internship) return;
    const skill = dashboardContextQuery.data?.skills.find((item) => item.id === skillId);
    if (!skill || !Number.isInteger(currentLevel)) return;
    setSaving(true);
    setActionError("");
    try {
      await updateDashboardSkill(await getFirestore(), user.uid, internship.id, {
        ...skill,
        currentLevel,
        lastAssessedDate: today
      });
      await queryClient.invalidateQueries({ queryKey: [...baseKey, "dashboard-context"] });
    } catch (reason) {
      setActionError(readableError(reason, "The skill assessment could not be updated."));
    } finally {
      setSaving(false);
    }
  }

  async function toggleDashboardMilestone(goalId: string, milestoneIndex: number) {
    if (!user || !internship) return;
    const goal = dashboardContextQuery.data?.goals.find((item) => item.id === goalId);
    const milestone = goal?.milestones[milestoneIndex];
    if (!goal || !milestone) return;
    setSaving(true);
    setActionError("");
    try {
      await updateDashboardGoal(await getFirestore(), user.uid, internship.id, {
        ...goal,
        milestones: goal.milestones.map((item, index) => index === milestoneIndex
          ? { ...item, completed: !item.completed }
          : item)
      });
      await queryClient.invalidateQueries({ queryKey: [...baseKey, "dashboard-context"] });
    } catch (reason) {
      setActionError(readableError(reason, "The milestone could not be updated."));
    } finally {
      setSaving(false);
    }
  }

  async function dashboardAttendanceAction(action: "checkIn" | "checkOut" | "startBreak" | "endBreak") {
    if (!user || !internship || !dashboardContextQuery.data) return;
    const { session } = dashboardContextQuery.data;
    setSaving(true);
    setActionError("");
    try {
      const firestore = await getFirestore();
      if (action === "checkIn") {
        await startAttendanceSession(firestore, user.uid, internship.id, today, timezone);
      } else if (action === "checkOut" && session) {
        await endAttendanceSession(firestore, user.uid, internship.id, today, session.id);
      } else if (action === "startBreak" && session) {
        await startAttendanceBreak(firestore, user.uid, internship.id, today, session.id);
      } else if (action === "endBreak" && session?.activeBreakId) {
        await endAttendanceBreak(firestore, user.uid, internship.id, today, session.id, session.activeBreakId);
      } else {
        throw new Error("The attendance session changed. Refresh and try again.");
      }
      await queryClient.invalidateQueries({ queryKey: [...baseKey] });
    } catch (reason) {
      setActionError(readableError(reason, "Attendance could not be updated."));
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    setActionError("");
    try {
      await signOut();
      queryClient.clear();
    } catch (reason) {
      setActionError(readableError(reason, "Could not sign out. Please try again."));
    }
  }

  async function toggleAttendance() {
    if (!user || !internship) return;
    setSaving(true);
    setActionError("");
    try {
      const firestore = await getFirestore();
      const day = attendanceQuery.data?.days.find((item) => item.businessDate === today);
      if (day?.activeSessionId) {
        await endAttendanceSession(firestore, user.uid, internship.id, today, day.activeSessionId);
      } else {
        await startAttendanceSession(firestore, user.uid, internship.id, today, timezone);
      }
      await invalidateProductivity();
    } catch (reason) {
      setActionError(readableError(reason, "The attendance record could not be updated."));
    } finally {
      setSaving(false);
    }
  }

  async function toggleAttendanceBreak(sessionId: string, activeBreakId: string | null) {
    if (!user || !internship) return;
    setSaving(true);
    setActionError("");
    try {
      const firestore = await getFirestore();
      if (activeBreakId) {
        await endAttendanceBreak(firestore, user.uid, internship.id, today, sessionId, activeBreakId);
      } else {
        await startAttendanceBreak(firestore, user.uid, internship.id, today, sessionId);
      }
      await invalidateProductivity();
    } catch (reason) {
      setActionError(readableError(reason, "The break record could not be updated."));
    } finally {
      setSaving(false);
    }
  }

  async function saveAttendanceDay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !internship) return;
    setSaving(true);
    setActionError("");
    const formData = new FormData(event.currentTarget);
    const dayType = String(formData.get("dayType") ?? "");
    if (!isAttendanceDayType(dayType)) {
      setActionError("Choose a valid attendance day type.");
      setSaving(false);
      return;
    }
    try {
      await recordAttendanceDay(await getFirestore(), user.uid, internship.id, {
        businessDate: today,
        timezone,
        dayType,
        leaveType: String(formData.get("leaveType") ?? ""),
        note: String(formData.get("note") ?? ""),
        reason: String(formData.get("reason") ?? "")
      });
      await invalidateProductivity();
    } catch (reason) {
      setActionError(readableError(reason, "The attendance day could not be saved."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="app-shell min-h-screen bg-canvas text-ink">
      <a className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-navy focus:shadow-md" href="#main-content">
        Skip to content
      </a>
      <div className="flex min-h-screen">
        <aside className={`app-sidebar sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 lg:flex ${sidebarCollapsed ? "w-[72px]" : "w-64"}`}>
          <div className={`flex min-h-16 items-center border-b border-slate-200 px-3 ${sidebarCollapsed ? "flex-col justify-center gap-1 py-2" : "justify-between"}`}>
            <Link to="/dashboard" className="flex min-w-0 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600" aria-label="InternshipOS home" title={sidebarCollapsed ? "InternshipOS" : undefined}>
              <img className="size-9 shrink-0 rounded-xl" src="/internshipos-mark.svg" alt="" aria-hidden="true" />
              {!sidebarCollapsed && <span className="truncate font-display text-sm font-bold tracking-tight">Internship<span className="font-medium text-slate-500">OS</span></span>}
            </Link>
            <button
              className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              type="button"
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!sidebarCollapsed}
              aria-controls="productivity-sidebar"
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            >
              {sidebarCollapsed ? <PanelLeftOpen size={17} aria-hidden="true" /> : <PanelLeftClose size={17} aria-hidden="true" />}
            </button>
          </div>
          {!sidebarCollapsed && <p className="px-5 pt-5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Workspace</p>}
          <nav id="productivity-sidebar" className="grid gap-1 p-3" aria-label="Primary navigation">
            <Link
              to="/internships"
              aria-label="My Internship"
              title={sidebarCollapsed ? "My Internship" : undefined}
              className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 ${sidebarCollapsed ? "justify-center px-0" : ""}`}
            >
              <BriefcaseBusiness size={17} aria-hidden="true" />{!sidebarCollapsed && <span>My Internship</span>}
            </Link>
            {navigation.map(({ id, label, Icon }) => (
              <Link
                key={id}
                to={`/${id}`}
                title={sidebarCollapsed ? label : undefined}
                className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm ${section === id ? "bg-blue-50 font-semibold text-blue-800" : "font-medium text-slate-600 hover:bg-slate-50"} ${sidebarCollapsed ? "justify-center px-0" : ""}`}
                aria-label={label}
                aria-current={section === id ? "page" : undefined}
              >
                <Icon size={17} aria-hidden="true" /> {!sidebarCollapsed && <span>{label}</span>}
              </Link>
            ))}
            <Link
              to="/notifications"
              aria-label="Notifications"
              title={sidebarCollapsed ? "Notifications" : undefined}
              className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 ${sidebarCollapsed ? "justify-center px-0" : ""}`}
            >
              <Bell size={17} aria-hidden="true" /> {!sidebarCollapsed && <span>Notifications</span>}
            </Link>
          </nav>
          <div className={`mt-auto border-t border-slate-200 p-4 ${sidebarCollapsed ? "sr-only" : ""}`}>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              {internship ? "Active internship" : contextInternship ? "Upcoming internship" : "Internship context"}
            </p>
            <p className="mt-1 truncate text-sm font-medium text-slate-700">
              {contextInternship ? `${contextInternship.position} · ${contextInternship.company}` : "No internship added yet"}
            </p>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="app-topbar sticky top-0 z-20 border-b border-slate-200 bg-white">
            <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-8 lg:px-8">
              <div className="flex items-center gap-2">
                <Link to="/internships" className="rounded-md text-slate-600 hover:text-navy lg:hidden" aria-label="Back to my internship">
                  <ArrowLeft size={18} aria-hidden="true" />
                </Link>
                <div>
                  <p className="text-sm font-semibold text-navy">{navigation.find((item) => item.id === section)?.label}</p>
                  <p className="hidden text-[11px] text-slate-500 sm:block">{internship?.company ?? "Private internship workspace"}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {section === "dashboard" && (
                  <button className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent-action px-3 text-xs font-semibold text-accent-contrast hover:bg-accent-action-hover" type="button" onClick={() => setQuickEntryOpen(true)}>
                    <Plus size={14} aria-hidden="true" /><span className="hidden sm:inline">New entry</span>
                  </button>
                )}
                {user && <NotificationBell userId={user.uid} />}
                <ThemeControl />
                {user && (
                  <details className="profile-menu">
                    <summary aria-label="Open profile menu">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-blue-50 text-sm font-semibold text-blue-800" aria-hidden="true">
                        {(profile?.displayName || user.email || "U").slice(0, 1).toUpperCase()}
                      </span>
                      <span className="hidden max-w-36 truncate text-sm font-medium text-slate-700 sm:inline">{profile?.displayName || user.email}</span>
                    </summary>
                    <div className="profile-menu-content">
                      <p>{profile?.displayName || user.email}</p>
                      <Link to="/internships">Profile & internship</Link>
                      <Link to="/settings/notifications">Notification settings</Link>
                      <button type="button" onClick={() => void handleSignOut()}><LogOut size={14} aria-hidden="true" /> Sign out</button>
                    </div>
                  </details>
                )}
              </div>
            </div>
          </header>

          <main id="main-content" className="app-main mx-auto w-full max-w-7xl flex-1 px-5 py-8 pb-24 sm:px-8 sm:py-12 lg:px-8 lg:pb-8">
            {isLoading ? (
              <div className="grid gap-4" role="status" aria-label="Loading productivity workspace">
                <div className="loading-skeleton h-8 w-64 rounded" />
                <div className="loading-skeleton h-32 rounded-xl" />
                <div className="loading-skeleton h-52 rounded-xl" />
              </div>
            ) : loadError ? (
              <ErrorPanel message={readableError(loadError, "Your productivity data could not be loaded.")} onRetry={() => void activeQuery.refetch()} />
            ) : !internship ? (
              <EmptyInternship
                section={section}
                hasInternships={internships.length > 0 || Boolean(internshipsQuery.hasNextPage)}
                internshipReadyToStart={internshipReadyToStart}
                saving={saving}
                error={actionError}
                onStart={() => {
                  if (internshipReadyToStart) void startInternship(internshipReadyToStart);
                }}
              />
            ) : (
              <>
                {section !== "dashboard" && <PageHeading section={section} today={section === "journal" ? journalDate : today} company={internship.company} />}
                {actionError && <p className="mt-5 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-900" role="alert">{actionError}</p>}
                {section === "dashboard" && dashboardQuery.data && (
                  <DashboardContent
                    activities={dashboardQuery.data.activities}
                    heatmapActivities={dashboardQuery.data.heatmapActivities}
                    logs={dashboardQuery.data.logs}
                    tasks={dashboardQuery.data.tasks}
                    attendanceDays={dashboardQuery.data.attendanceDays}
                    endDate={dashboardRange.end}
                    today={today}
                    period={dashboardPeriod}
                    customRange={customRange}
                    onPeriodChange={(period) => {
                      if (period === "custom" && (!customRange.start || !customRange.end)) {
                        setCustomRange(dashboardRange);
                      }
                      setDashboardPeriod(period);
                    }}
                    onCustomRangeChange={(range) => {
                      const end = range.start
                        ? !range.end || range.end < range.start
                          ? range.start
                          : range.end > shiftDate(range.start, 30)
                            ? shiftDate(range.start, 30)
                            : range.end
                        : range.end;
                      setCustomRange({ ...range, end });
                    }}
                    internship={internship}
                    timezone={timezone}
                    profileName={profile?.displayName || user?.email || "Intern"}
                    quickEntryOpen={quickEntryOpen}
                    onQuickEntryOpenChange={setQuickEntryOpen}
                    onActivityCreate={(event) => addActivity(event)}
                    skills={dashboardContextQuery.data?.skills ?? []}
                    goals={dashboardContextQuery.data?.goals ?? []}
                    events={dashboardContextQuery.data?.events ?? []}
                    latestFeedback={dashboardContextQuery.data?.latestFeedback ?? null}
                    focus={dashboardContextQuery.data?.focus ?? { businessDate: today, taskIds: [], revision: 0 }}
                    weeklyReview={dashboardContextQuery.data?.weeklyReview ?? null}
                    todayLog={dashboardQuery.data.todayLog}
                    attendanceDay={dashboardContextQuery.data?.attendanceDay ?? null}
                    attendanceSession={dashboardContextQuery.data?.session ?? null}
                    contextLoading={dashboardContextQuery.isLoading}
                    contextError={dashboardContextQuery.error ? readableError(dashboardContextQuery.error, "Some dashboard details could not be loaded.") : ""}
                    onContextRetry={() => void dashboardContextQuery.refetch()}
                    taskSaving={saving}
                    onTaskStatusChange={(id, status) => void changeTaskStatus(id, status)}
                    onTaskPriorityChange={(id, priority) => void changeTaskPriority(id, priority)}
                    onFocusToggle={(id) => void toggleDailyFocus(id)}
                    onTaskCreate={(event) => addTask(event)}
                    onAttendanceAction={(action) => void dashboardAttendanceAction(action)}
                    onSaveWeeklyReview={(event) => void saveWeeklyReflection(event)}
                    onGoalCreate={(event) => addDashboardGoal(event)}
                    onSkillCreate={(event) => addDashboardSkill(event)}
                    onGoalMilestoneToggle={(goalId, index) => void toggleDashboardMilestone(goalId, index)}
                    onSkillLevelChange={(skillId, level) => void updateDashboardSkillLevel(skillId, level)}
                    onEventCreate={(event) => createDashboardEventForm(event)}
                    onFeedbackCreate={(event) => createFeedbackForm(event)}
                  />
                )}
                {section === "journal" && journalQuery.data && (
                  <JournalContent
                    today={journalDate}
                    timezone={timezone}
                    log={journalQuery.data.log}
                    activities={journalQuery.data.activities}
                    deletedActivities={journalQuery.data.deletedActivities}
                    tasks={journalQuery.data.tasks}
                    saving={saving}
                    onSaveLog={(event) => void saveJournal(event)}
                    onAddActivity={(event) => void addActivity(event)}
                    onDeleteActivity={(id) => void deleteActivity(id)}
                    onRestoreActivity={(id) => void restoreDeletedActivity(id)}
                  />
                )}
                {section === "tasks" && tasksQuery.data && (
                  <TasksContent
                    tasks={tasksQuery.data.tasks}
                    activities={tasksQuery.data.activities}
                    today={today}
                    timezone={timezone}
                    completedOn={parseDateParam(searchParams.get("completedOn"), "")}
                    saving={saving}
                    onCreate={(event) => void addTask(event)}
                    onStatusChange={(id, status) => void changeTaskStatus(id, status)}
                  />
                )}
                {section === "attendance" && attendanceQuery.data && (
                  <AttendanceContent
                    today={today}
                    timezone={timezone}
                    days={attendanceQuery.data.days}
                    sessions={attendanceQuery.data.sessions}
                    saving={saving}
                    onToggle={() => void toggleAttendance()}
                    onToggleBreak={(sessionId, activeBreakId) => void toggleAttendanceBreak(sessionId, activeBreakId)}
                    onSaveDay={(event) => void saveAttendanceDay(event)}
                  />
                )}
              </>
            )}
          </main>
          <footer className="app-footer mx-auto w-full max-w-7xl border-t border-slate-200/80 px-5 py-5 text-[11px] text-slate-500 sm:px-8 lg:px-8">Private records · Activity time, task time, and attendance are separate measures</footer>
        </div>
      </div>
      <MobileBottomNavigation />
      {section === "dashboard" && (
        <button
          className="app-mobile-quick-add fixed bottom-20 right-4 z-40 grid size-12 place-items-center rounded-full bg-accent-action text-accent-contrast shadow-lg lg:hidden"
          type="button"
          aria-label="Create a new activity entry"
          onClick={() => setQuickEntryOpen(true)}
        >
          <Plus size={21} aria-hidden="true" />
        </button>
      )}
    </div>
  );

  async function getFirestore() {
    const client = await getFirebaseClient();
    if (!client) throw new Error("Firebase is not configured.");
    return client.getFirestore();
  }

  async function deleteActivity(activityId: string) {
    if (!user || !internship) return;
    setActionError("");
    try {
      await removeActivity(await getFirestore(), user.uid, internship.id, activityId);
      await invalidateProductivity();
    } catch (reason) {
      setActionError(readableError(reason, "The activity could not be removed."));
    }
  }

  async function restoreDeletedActivity(activityId: string) {
    if (!user || !internship) return;
    setActionError("");
    try {
      await restoreActivity(await getFirestore(), user.uid, internship.id, activityId);
      await invalidateProductivity();
    } catch (reason) {
      setActionError(readableError(reason, "The activity could not be restored."));
    }
  }
}

function PageHeading({ section, today, company }: { section: Section; today: string; company: string }) {
  const content: Record<Section, { eyebrow: string; title: string; description: string }> = {
    dashboard: {
      eyebrow: "YOUR PROGRESS",
      title: "A clear view of your week.",
      description: `Real activity from ${company}; attendance and task progress stay distinct.`
    },
    journal: {
      eyebrow: "DAILY JOURNAL",
      title: "Make the work visible.",
      description: `Your private work log for ${formatDate(today)}. Avoid entering confidential company or customer information.`
    },
    tasks: {
      eyebrow: "TASKS",
      title: "Keep the next step clear.",
      description: "Track ownership, priority, and status. Actual task time is derived only from linked activities."
    },
    attendance: {
      eyebrow: "ATTENDANCE",
      title: "Record your work sessions.",
      description: "Personal records only—not employer-verified timesheets. Attendance is separate from activity time."
    }
  };
  const item = content[section];
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p className="text-[11px] font-bold tracking-[0.16em] text-blue-800">{item.eyebrow}</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-navy sm:text-4xl">{item.title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{item.description}</p>
      </div>
      <span className="inline-flex min-h-9 items-center gap-2 self-start rounded-full border border-slate-200 bg-white px-3 text-xs text-slate-600 sm:self-auto">
        <CalendarDays size={14} aria-hidden="true" /> {formatDate(today)}
      </span>
    </div>
  );
}

function DashboardInternshipSummary({
  internship,
  today,
  elapsedScheduledDays,
  totalScheduledDays,
  elapsedCalendarDays,
  totalCalendarDays,
  timePercent
}: {
  internship: Internship;
  today: string;
  elapsedScheduledDays: number;
  totalScheduledDays: number;
  elapsedCalendarDays: number;
  totalCalendarDays: number;
  timePercent: number;
}) {
  const lifecycleLabel: Record<Internship["status"], string> = {
    notStarted: "Upcoming",
    active: "Active",
    completed: "Completed",
    archived: "Archived",
    cancelled: "Cancelled"
  };
  return (
    <section className="internship-summary" aria-labelledby="internship-summary-heading">
      <div className="internship-summary-brand">
        {internship.logoURL
          ? <img src={internship.logoURL} alt="" className="internship-logo" />
          : <span className="internship-logo-fallback"><BriefcaseBusiness size={19} aria-hidden="true" /></span>}
        <div>
          <div className="internship-status"><span className={`status-dot status-${internship.status}`} />{lifecycleLabel[internship.status]}</div>
          <h2 id="internship-summary-heading">{internship.company}</h2>
          <p>{internship.position}{internship.department ? ` · ${internship.department}` : ""}</p>
        </div>
      </div>
      <div className="internship-summary-progress">
        <div className="internship-summary-progress-heading">
          <span>Time elapsed</span><strong>{timePercent}%</strong>
        </div>
        <div className="internship-progress-track" role="progressbar" aria-label="Calendar time elapsed" aria-valuenow={timePercent} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${timePercent}%` }} />
        </div>
        <div className="internship-summary-dates">
          <span>Started {formatDate(internship.startDate)}</span>
          <span>Ends {formatDate(internship.endDate)}</span>
        </div>
        <p>{elapsedCalendarDays} of {totalCalendarDays} calendar days elapsed · {elapsedScheduledDays} of {totalScheduledDays} scheduled workdays elapsed</p>
      </div>
      <Link to="/internships" className="internship-summary-link">Internship overview <ArrowRight size={14} aria-hidden="true" /></Link>
      <span className="sr-only">As of {formatDate(today)}</span>
    </section>
  );
}

function DashboardMetricCard({
  to,
  label,
  value,
  note,
  icon
}: {
  to: string;
  label: string;
  value: string;
  note: string;
  icon: React.ReactNode;
}) {
  return (
    <Link className="dashboard-stat" to={to}>
      <div className="flex items-start justify-between"><p>{label}</p>{icon}</div>
      <strong className="mt-4 block text-2xl">{value}</strong>
      <small>{note}</small>
    </Link>
  );
}

function DashboardContent({
  activities,
  heatmapActivities,
  logs,
  tasks,
  attendanceDays,
  endDate,
  today,
  period,
  customRange,
  onPeriodChange,
  onCustomRangeChange,
  internship,
  timezone,
  profileName,
  quickEntryOpen,
  onQuickEntryOpenChange,
  onActivityCreate,
  skills,
  goals,
  focus,
  weeklyReview,
  todayLog,
  attendanceDay,
  attendanceSession,
  contextLoading,
  contextError,
  onContextRetry,
  taskSaving,
  onTaskStatusChange,
  onTaskPriorityChange,
  onFocusToggle,
  onTaskCreate,
  onAttendanceAction,
  onSaveWeeklyReview,
  onGoalCreate,
  onSkillCreate,
  onGoalMilestoneToggle,
  onSkillLevelChange,
  events,
  latestFeedback,
  onEventCreate,
  onFeedbackCreate
}: {
  activities: Activity[];
  heatmapActivities: Activity[];
  logs: Array<{ businessDate: string }>;
  tasks: Task[];
  attendanceDays: AttendanceDay[];
  endDate: string;
  today: string;
  period: DashboardPeriod;
  customRange: { start: string; end: string };
  onPeriodChange: (period: DashboardPeriod) => void;
  onCustomRangeChange: (range: { start: string; end: string }) => void;
  internship: Internship;
  timezone: string;
  profileName: string;
  quickEntryOpen: boolean;
  onQuickEntryOpenChange: (open: boolean) => void;
  onActivityCreate: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
  skills: DashboardSkill[];
  goals: DashboardGoal[];
  events: DashboardEvent[];
  latestFeedback: SupervisorFeedback | null;
  focus: DailyFocus;
  weeklyReview: WeeklyReview | null;
  todayLog: Awaited<ReturnType<typeof getDailyLog>>;
  attendanceDay: AttendanceDay | null;
  attendanceSession: AttendanceSession | null;
  contextLoading: boolean;
  contextError: string;
  onContextRetry: () => void;
  taskSaving: boolean;
  onTaskStatusChange: (taskId: string, status: TaskStatus) => void;
  onTaskPriorityChange: (taskId: string, priority: TaskPriority) => void;
  onFocusToggle: (taskId: string) => void;
  onTaskCreate: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
  onAttendanceAction: (action: "checkIn" | "checkOut" | "startBreak" | "endBreak") => void;
  onSaveWeeklyReview: (event: FormEvent<HTMLFormElement>) => void;
  onGoalCreate: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
  onSkillCreate: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
  onGoalMilestoneToggle: (goalId: string, milestoneIndex: number) => void;
  onSkillLevelChange: (skillId: string, level: number) => void;
  onEventCreate: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
  onFeedbackCreate: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
}) {
  const [showSearch, setShowSearch] = useState("");
  const [showQuickTask, setShowQuickTask] = useState(false);
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [showSkillForm, setShowSkillForm] = useState(false);
  const [showEventForm, setShowEventForm] = useState(false);
  const [showFeedbackForm, setShowFeedbackForm] = useState(false);
  const [hoursChartMode, setHoursChartMode] = useState<"daily" | "cumulative">("daily");
  const [selectedCategory, setSelectedCategory] = useState<ActivityCategory | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { preference, setPreference } = useTheme();

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || quickEntryOpen) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (event.key === "/") {
        event.preventDefault();
        searchInputRef.current?.focus();
      } else if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        onQuickEntryOpenChange(true);
      } else if (event.key.toLowerCase() === "d") {
        setPreference(preference === "dark" ? "light" : "dark");
      }
    };
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, [onQuickEntryOpenChange, preference, quickEntryOpen, setPreference]);

  const range = getDashboardDateRange(today, period, customRange);
  const startDate = range.start;
  const periodActivities = activities.filter((activity) => activity.workDate >= startDate && activity.workDate <= endDate);
  useEffect(() => setSelectedCategory(null), [startDate, endDate]);
  const minutesByDate = new Map<string, number>();
  for (const activity of periodActivities) {
    const minutes = Math.max(0, (activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000);
    minutesByDate.set(activity.workDate, (minutesByDate.get(activity.workDate) ?? 0) + minutes);
  }
  const activityMinutes = Array.from(minutesByDate.values()).reduce((sum, minutes) => sum + minutes, 0);

  const elapsedScheduledDays = getScheduledDayCount(internship.startDate, today, internship.scheduledWeekdays);
  const totalScheduledDays = getScheduledDayCount(internship.startDate, internship.endDate, internship.scheduledWeekdays);

  const totalCalendarDays = daysBetween(internship.startDate, internship.endDate) + 1;
  const elapsedCalendarDays = today < internship.startDate
    ? 0
    : Math.min(daysBetween(internship.startDate, today) + 1, totalCalendarDays);
  const timePercent = totalCalendarDays > 0 ? Math.min(100, Math.round(elapsedCalendarDays / totalCalendarDays * 100)) : 0;
  const openTasks = tasks.filter((task) => task.status !== "done" && task.status !== "cancelled");
  const completedTasks = tasks.filter((task) => task.status === "done");
  const completedTasksInPeriod = completedTasks.filter((task) => task.completedAt
    && dateInTimezone(task.completedAt.toDate(), timezone) >= startDate
    && dateInTimezone(task.completedAt.toDate(), timezone) <= endDate);
  const overdueTasks = openTasks.filter((task) => task.dueDate && task.dueDate < today).length;
  const highPriorityTasks = openTasks.filter((task) => task.priority === "high");
  const inProgressTasks = openTasks.filter((task) => task.status === "inProgress");

  const rangeDayCount = Math.max(1, Math.min(31, daysBetween(startDate, endDate) + 1));
  const chartDates = Array.from({ length: rangeDayCount }, (_, index) => shiftDate(startDate, index));
  const hoursChartData = chartDates.map((date) => ({
    date,
    minutes: minutesByDate.get(date) ?? 0
  }));
  const cumulativeHoursData: CumulativeHoursDatum[] = buildCumulativeHoursData({
    dates: chartDates,
    actualMinutesByDate: minutesByDate,
    internshipStartDate: internship.startDate,
    lifecycleEndDate: internship.status === "completed" || internship.status === "archived"
      ? internship.actualEndDate ?? internship.endDate
      : internship.endDate,
    scheduledWeekdays: internship.scheduledWeekdays,
    workingHoursPerDay: internship.workingHoursPerDay
  });
  const cumulativeHoursTotal = cumulativeHoursData[cumulativeHoursData.length - 1];
  const hasCumulativeHours = Boolean(cumulativeHoursTotal
    && (cumulativeHoursTotal.actualMinutes > 0 || cumulativeHoursTotal.expectedMinutes > 0));
  const taskTrendData: TaskTrendDatum[] = chartDates.map((date) => ({
    date,
    completed: completedTasks.filter((task) => task.completedAt
      && dateInTimezone(task.completedAt.toDate(), timezone) === date).length
  }));

  const categoryMinutes = new Map<ActivityCategory, number>();
  for (const activity of periodActivities) {
    const minutes = Math.max(0, (activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000);
    categoryMinutes.set(activity.category, (categoryMinutes.get(activity.category) ?? 0) + minutes);
  }
  const categories = Array.from(categoryMinutes.entries()).sort((left, right) => right[1] - left[1]);
  const categoryMax = Math.max(60, ...categories.map(([, minutes]) => minutes));
  const selectedCategoryActivities = selectedCategory
    ? periodActivities
      .filter((activity) => activity.category === selectedCategory)
      .sort((left, right) => right.workDate.localeCompare(left.workDate)
        || right.startAt.toMillis() - left.startAt.toMillis())
    : [];

  const heatmapDays = Array.from({ length: 35 }, (_, index) => shiftDate(today, -(34 - index)));
  const heatmapMinutesByDate = new Map<string, number>();
  for (const activity of heatmapActivities) {
    heatmapMinutesByDate.set(activity.workDate, (heatmapMinutesByDate.get(activity.workDate) ?? 0)
      + Math.max(0, (activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000));
  }
  const heatmapMax = Math.max(60, ...heatmapDays.map((date) => heatmapMinutesByDate.get(date) ?? 0));
  const upcomingTasks = openTasks
    .filter((task) => task.dueDate && task.dueDate >= today)
    .sort((left, right) => (left.dueDate ?? "").localeCompare(right.dueDate ?? ""));
  const activeGoals = goals.filter((goal) => goal.status === "active");
  const trackedSkills = skills;
  const recentActivities = [
    ...logs.map((log) => ({
      id: `journal-${log.businessDate}`,
      date: log.businessDate,
      title: "Journal entry saved",
      detail: formatDate(log.businessDate),
      to: `/journal?date=${log.businessDate}`
    })),
    ...periodActivities.map((activity) => ({
      id: `activity-${activity.id}`,
      date: activity.workDate,
      title: activity.title,
      detail: `${categoryLabel(activity.category)} · ${formatDuration((activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000)}`,
      to: `/journal?date=${activity.workDate}`
    })),
    ...completedTasksInPeriod.flatMap((task) => task.completedAt ? [{
      id: `task-${task.id}`,
      date: dateInTimezone(task.completedAt.toDate(), timezone),
      title: `Task completed · ${task.title}`,
      detail: "Task",
      to: `/tasks?completedOn=${dateInTimezone(task.completedAt.toDate(), timezone)}`
    }] : []),
    ...attendanceDays.map((day) => ({
      id: `attendance-${day.businessDate}`,
      date: day.businessDate,
      title: "Attendance recorded",
      detail: day.dayType.replace(/([A-Z])/g, " $1"),
      to: "/attendance"
    })),
    ...trackedSkills.flatMap((skill) => skill.lastAssessedDate && skill.lastAssessedDate >= startDate && skill.lastAssessedDate <= endDate ? [{
      id: `skill-${skill.id}`,
      date: skill.lastAssessedDate,
      title: `Skill assessed · ${skill.name}`,
      detail: `Level ${skill.currentLevel} of 5`,
      to: "/internships"
    }] : []),
    ...(latestFeedback ? [{
      id: `feedback-${latestFeedback.id}`,
      date: latestFeedback.date,
      title: `Feedback saved · ${latestFeedback.from}`,
      detail: latestFeedback.comment,
      to: "/dashboard#supervisor-feedback"
    }] : [])
  ].sort((left, right) => right.date.localeCompare(left.date)).slice(0, 5);
  const upcomingEvents = [
    ...upcomingTasks.map((task) => ({ id: `task-${task.id}`, title: task.title, date: task.dueDate!, type: "Task", to: "/tasks" })),
    ...activeGoals.flatMap((goal) => goal.milestones
      .filter((milestone) => !milestone.completed && milestone.targetDate && milestone.targetDate >= today)
      .map((milestone, index) => ({
        id: `goal-${goal.id}-${index}`,
        title: milestone.title,
        date: milestone.targetDate!,
        type: "Milestone",
        to: "/internships"
      }))),
    ...events.map((event) => ({
      id: `event-${event.id}`,
      title: event.title,
      date: event.date,
      type: event.type,
      to: "/dashboard#upcoming-events"
    })),
    ...(internship.endDate >= today && internship.status === "active"
      ? [{ id: "internship-end", title: "Internship end date", date: internship.endDate, type: "Internship", to: "/internships" }]
      : [])
  ].sort((left, right) => left.date.localeCompare(right.date)).slice(0, 5);
  const name = profileName.split(/\s+/)[0] || "there";

  const filteredTasks = showSearch.trim()
    ? openTasks.filter((task) => `${task.title} ${task.description}`.toLowerCase().includes(showSearch.trim().toLowerCase()))
    : openTasks;
  const focusedTasks = focus.taskIds
    .map((taskId) => openTasks.find((task) => task.id === taskId))
    .filter((task): task is Task => Boolean(task));
  const relevantTasks = openTasks.filter((task) => task.dueDate === today
    || Boolean(task.dueDate && task.dueDate < today)
    || task.priority === "high"
    || task.status === "inProgress");
  const focusCandidates = [...new Set([...focusedTasks, ...(showSearch.trim() ? filteredTasks : relevantTasks)])]
    .sort((left, right) => Number(right.priority === "high") - Number(left.priority === "high")
      || (left.dueDate ?? "9999-12-31").localeCompare(right.dueDate ?? "9999-12-31"))
    .slice(0, 8);

  return (
    <div className="grid gap-5">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end" aria-labelledby="dashboard-greeting">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-800">Good {getDayPart(timezone)}, {name}</p>
          <h1 id="dashboard-greeting" className="mt-2 font-display text-3xl font-semibold tracking-tight text-navy sm:text-4xl">Here is your internship at a glance.</h1>
          <p className="mt-2 text-sm text-slate-600">{formatDate(today)} · {internship.position} at {internship.company}</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="dashboard-search relative min-w-32 flex-1 sm:min-w-52 sm:flex-none">
            <span className="sr-only">Search dashboard</span>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} aria-hidden="true" />
            <input
              ref={searchInputRef}
              className="min-h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none ring-blue-600 placeholder:text-slate-400 focus:ring-2"
              value={showSearch}
              onChange={(event) => setShowSearch(event.target.value)}
              placeholder="Search tasks..."
            />
          </label>
          <button className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast sm:hidden" type="button" onClick={() => onQuickEntryOpenChange(true)}>
            <Plus size={16} aria-hidden="true" /> New entry
          </button>
        </div>
      </section>

      <section className="flex items-center justify-between gap-3" aria-label="Dashboard date filter">
        <p className="text-xs font-medium text-slate-500">Overview updates together</p>
        <div className="flex rounded-lg border border-slate-200 bg-white p-1" role="group" aria-label="Date range">
          {([
            ["thisWeek", "This week"],
            ["lastWeek", "Last week"],
            ["thisMonth", "This month"],
            ["lastMonth", "Last month"],
            ["custom", "Custom"]
          ] as const).map(([item, label]) => (
            <button
              key={item}
              type="button"
              className={`min-h-8 rounded-md px-3 text-xs font-semibold ${period === item ? "bg-navy text-white" : "text-slate-600 hover:bg-slate-50"}`}
              aria-pressed={period === item}
              onClick={() => onPeriodChange(item)}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {period === "custom" && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-xs font-medium text-slate-600">From
            <input className="min-h-9 rounded-lg border border-slate-200 bg-white px-3" type="date" max={customRange.end || today} value={customRange.start} onChange={(event) => onCustomRangeChange({ ...customRange, start: event.target.value })} />
          </label>
          <label className="grid gap-1 text-xs font-medium text-slate-600">To
            <input className="min-h-9 rounded-lg border border-slate-200 bg-white px-3" type="date" min={customRange.start || undefined} max={customRange.start && shiftDate(customRange.start, 30) < today ? shiftDate(customRange.start, 30) : today} value={customRange.end} onChange={(event) => onCustomRangeChange({ ...customRange, end: event.target.value })} />
          </label>
          <span className="text-xs text-slate-500">Up to 31 days per query</span>
        </div>
      )}

      {!contextLoading && !contextError && !todayLog && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-950">
          <span><strong>No entry yet today.</strong> Capture a quick update before the day gets away.</span>
          <Link className="font-semibold underline decoration-blue-300 underline-offset-4" to="/journal">Add today’s entry</Link>
        </div>
      )}

      <DashboardInternshipSummary internship={internship} today={today} elapsedScheduledDays={elapsedScheduledDays} totalScheduledDays={totalScheduledDays} elapsedCalendarDays={elapsedCalendarDays} totalCalendarDays={totalCalendarDays} timePercent={timePercent} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Dashboard summary">
        <DashboardMetricCard
          to="/journal"
          label={`Activity time · ${formatRangeLabel(startDate, endDate)}`}
          value={formatDuration(activityMinutes)}
          note={activities.length >= 200 ? "200+ loaded; totals may be higher" : "From saved activity intervals; excludes attendance"}
          icon={<Clock3 size={16} aria-hidden="true" />}
        />
        <DashboardMetricCard
          to="/attendance"
          label={`Attendance · ${attendanceDays.length} records`}
          value={`${attendanceDays.filter((day) => day.dayType === "work").length} work days`}
          note="Work days marked in selected period"
          icon={<CalendarDays size={16} aria-hidden="true" />}
        />
        <DashboardMetricCard
          to="/tasks"
          label="Tasks completed"
          value={String(completedTasksInPeriod.length)}
          note={tasks.length >= 100 ? "Completed in range · 100+ records loaded" : `Completed in range · ${tasks.length} records loaded`}
          icon={<ListTodo size={16} aria-hidden="true" />}
        />
        <DashboardMetricCard
          to="/internships"
          label="Skills tracked"
          value={contextLoading ? "Loading" : contextError ? "Unavailable" : trackedSkills.length >= 50 ? "50+" : String(trackedSkills.length)}
          note={contextLoading ? "Loading skill assessments" : contextError ? "Skills are temporarily unavailable" : trackedSkills.length === 0 ? "No skill assessments yet" : trackedSkills.length >= 50 ? "50+ current assessments" : "Current recorded assessments"}
          icon={<TrendingUp size={16} aria-hidden="true" />}
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,0.6fr)]" aria-label="Dashboard analytics">
        <article className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div><p>WORKING TIME</p><h2>{hoursChartMode === "daily" ? "Hours by day" : "Cumulative hours"}</h2></div>
            <div className="mini-toggle" role="group" aria-label="Working hours chart">
              <button type="button" className={hoursChartMode === "daily" ? "active" : ""} aria-pressed={hoursChartMode === "daily"} onClick={() => setHoursChartMode("daily")}>Daily</button>
              <button type="button" className={hoursChartMode === "cumulative" ? "active" : ""} aria-pressed={hoursChartMode === "cumulative"} onClick={() => setHoursChartMode("cumulative")}>Cumulative</button>
            </div>
          </div>
          {hoursChartMode === "daily"
            ? periodActivities.length > 0
              ? <Suspense fallback={<div className="chart-loading" role="status">Loading chart…</div>}><WeeklyHoursChart data={hoursChartData} targetMinutes={internship.workingHoursPerDay * 60} /></Suspense>
              : <p className="empty-chart">No recorded activity in {formatRangeLabel(startDate, endDate)}.</p>
            : hasCumulativeHours
              ? <Suspense fallback={<div className="chart-loading" role="status">Loading chart…</div>}><CumulativeHoursChart data={cumulativeHoursData} /></Suspense>
              : <p className="empty-chart">No activity or scheduled hours within the internship dates for this period.</p>}
        </article>

        <article className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div><p>TASKS</p><h2>Completion trend</h2></div>
            <Link to="/tasks">All tasks</Link>
          </div>
          {completedTasksInPeriod.length > 0
            ? <Suspense fallback={<div className="chart-loading" role="status">Loading chart…</div>}><TaskTrendChart data={taskTrendData} /></Suspense>
            : <p className="empty-chart">No task completion data in this period.</p>}
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" aria-label="Attendance and category analytics">
        <article className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div><p>ATTENDANCE</p><h2>Today's attendance</h2></div>
            <Link to="/attendance">History</Link>
          </div>
          {contextLoading
            ? <div className="loading-skeleton mt-4 h-32 rounded-lg" aria-label="Loading attendance" />
            : contextError
              ? <div className="dashboard-inline-error" role="status">{contextError} <button type="button" onClick={onContextRetry}>Retry</button></div>
              : <AttendanceWidget
                day={attendanceDay}
                session={attendanceSession}
                today={today}
                timezone={timezone}
                scheduledWeekdays={internship.scheduledWeekdays}
                workingHoursPerDay={internship.workingHoursPerDay}
                internshipStatus={internship.status}
                saving={taskSaving}
                onAction={onAttendanceAction}
              />}
        </article>
        <article className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div><p>TIME BY CATEGORY</p><h2>Where time went</h2></div>
            <span>{formatRangeLabel(startDate, endDate)}</span>
          </div>
          {categories.length > 0 ? (
            <div className="category-bars">
              {categories.map(([category, minutes]) => (
                <button key={category} className="category-bar" type="button" aria-pressed={selectedCategory === category} aria-label={`Show ${categoryLabel(category)} activities, ${formatDuration(minutes)}`} onClick={() => setSelectedCategory(selectedCategory === category ? null : category)}>
                  <span>{categoryLabel(category)}</span>
                  <span className="category-bar__track" aria-hidden="true"><i style={{ width: `${minutes / categoryMax * 100}%`, background: `var(--chart-${category})` }} /></span>
                  <strong>{formatDuration(minutes)}</strong>
                </button>
              ))}
            </div>
          ) : (
            <p className="empty-chart">No category time in this period.</p>
          )}
          {selectedCategory && (
            <div className="category-drilldown" aria-live="polite">
              <div>
                <h3>{categoryLabel(selectedCategory)} activities</h3>
                <button type="button" aria-label="Clear category filter" onClick={() => setSelectedCategory(null)}>Clear</button>
              </div>
              {selectedCategoryActivities.length > 0 ? (
                <>
                  <ul>
                    {selectedCategoryActivities.slice(0, 5).map((activity) => (
                      <li key={activity.id}>
                        <Link to={`/journal?date=${encodeURIComponent(activity.workDate)}`}>
                          <strong>{activity.title}</strong>
                          <span>{formatDate(activity.workDate)} · {formatDuration((activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <p>
                    Showing {Math.min(5, selectedCategoryActivities.length)} of {selectedCategoryActivities.length} loaded matching activities.
                    {activities.length >= 200 ? " The activity query is capped at 200 records, so additional matches may exist." : ""}
                  </p>
                </>
              ) : <p>No matching activity records were loaded for this category and period.</p>}
            </div>
          )}
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]" aria-label="Today and upcoming work">
        <article className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div><p>TODAY’S FOCUS</p><h2>Plan today</h2></div>
            <Link to="/tasks">Open tasks</Link>
          </div>
          <div className="focus-summary">
            <span>{overdueTasks} overdue</span><span>{highPriorityTasks.length} high priority</span><span>{inProgressTasks.length} in progress</span>
          </div>
          <div className="today-task-list">
            {focusCandidates.length > 0 ? focusCandidates.map((task) => (
              <div key={task.id}>
                <button className={`task-checkbox ${focus.taskIds.includes(task.id) ? "selected" : ""}`} type="button" aria-label={`${focus.taskIds.includes(task.id) ? "Remove from" : "Add to"} today's focus: ${task.title}`} aria-pressed={focus.taskIds.includes(task.id)} onClick={() => onFocusToggle(task.id)} />
                <div className="min-w-0">
                  <Link to="/tasks" className="truncate text-sm font-semibold text-navy hover:underline">{task.title}</Link>
                  <small>{task.dueDate && task.dueDate < today ? `Overdue · ${formatDate(task.dueDate)}` : task.dueDate === today ? "Due today" : task.status === "inProgress" ? "In progress" : "High priority"}</small>
                </div>
                <div className="task-controls">
                  <select aria-label={`Status for ${task.title}`} value={task.status} disabled={taskSaving} onChange={(event) => {
                    if (isTaskStatus(event.target.value)) onTaskStatusChange(task.id, event.target.value);
                  }}>
                    <option value="todo">To do</option><option value="inProgress">In progress</option><option value="review">Review</option><option value="done">Done</option><option value="cancelled">Cancelled</option>
                  </select>
                  <select aria-label={`Priority for ${task.title}`} value={task.priority} disabled={taskSaving} onChange={(event) => {
                    if (isTaskPriority(event.target.value)) onTaskPriorityChange(task.id, event.target.value);
                  }}>
                    <option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
                  </select>
                </div>
              </div>
            )) : (
              <p className="empty-chart">{tasks.length === 0 ? "No tasks yet. Add one to start planning." : "Nothing urgent is on your list. Search all tasks to add a focus item."}</p>
            )}
            {showQuickTask ? (
              <form className="quick-task-form" onSubmit={(event) => {
                event.preventDefault();
                void onTaskCreate(event).then((saved) => {
                  if (saved) setShowQuickTask(false);
                });
              }}>
                <label>Task title<input name="title" required maxLength={160} autoFocus placeholder="What needs to get done?" /></label>
                <div className="grid grid-cols-2 gap-2">
                  <label>Due date<input name="dueDate" type="date" min={today} /></label>
                  <label>Priority<select name="priority" defaultValue="medium"><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>
                </div>
                <input type="hidden" name="startDate" value={today} />
                <input type="hidden" name="source" value="self" />
                <input type="hidden" name="category" value="General" />
                <div className="flex gap-2"><button type="submit" disabled={taskSaving}>{taskSaving ? "Adding…" : "Add task"}</button><button type="button" onClick={() => setShowQuickTask(false)}>Cancel</button></div>
              </form>
            ) : (
              <button className="quick-add" type="button" onClick={() => setShowQuickTask(true)}><Plus size={14} aria-hidden="true" /> Quick add task</button>
            )}
          </div>
        </article>

        <article className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div><p>GOALS</p><h2>Placement goals</h2></div>
            <Target size={16} aria-hidden="true" />
          </div>
          {contextLoading
            ? <div className="loading-skeleton mt-4 h-36 rounded-lg" aria-label="Loading goals and skills" />
            : contextError
              ? <div className="dashboard-inline-error" role="status">{contextError} <button type="button" onClick={onContextRetry}>Retry</button></div>
              : (
                <div className="goal-list">
                  {activeGoals.length > 0 ? activeGoals.slice(0, 3).map((goal) => {
                    const completeCount = goal.milestones.filter((milestone) => milestone.completed).length;
                    const progress = goal.milestones.length ? Math.round(completeCount / goal.milestones.length * 100) : null;
                    return (
                      <div className="goal-record" key={goal.id}>
                        <div><strong>{goal.title}</strong>{goal.targetDate && <span>{formatDate(goal.targetDate)}</span>}</div>
                        <p>{goal.description || "No description added."}</p>
                        {progress !== null && <><div className="goal-progress"><i style={{ width: `${progress}%` }} /></div><small>{completeCount} of {goal.milestones.length} milestones complete</small></>}
                        {goal.milestones.slice(0, 4).map((milestone, index) => (
                          <label className="goal-milestone" key={`${milestone.title}-${index}`}>
                            <input
                              type="checkbox"
                              checked={milestone.completed}
                              disabled={taskSaving}
                              onChange={() => onGoalMilestoneToggle(goal.id, index)}
                            />
                            <span>{milestone.title}{milestone.targetDate ? ` · ${formatDate(milestone.targetDate)}` : ""}</span>
                          </label>
                        ))}
                      </div>
                    );
                  }) : (
                    <p className="empty-chart">No active goals have been recorded.</p>
                  )}
                  {showGoalForm ? (
                    <form className="dashboard-record-form" onSubmit={(event) => {
                      event.preventDefault();
                      void onGoalCreate(event).then((saved) => {
                        if (saved) setShowGoalForm(false);
                      });
                    }}>
                      <label>Goal title<input name="title" required maxLength={120} /></label>
                      <label>Description<textarea name="description" rows={2} maxLength={2000} /></label>
                      <label>Target date<input name="targetDate" type="date" min={today} max={internship.endDate} /></label>
                      <label>First milestone (optional)<input name="milestoneTitle" maxLength={120} /></label>
                      <label>Milestone date<input name="milestoneDate" type="date" min={today} max={internship.endDate} /></label>
                      <div><button type="submit" disabled={taskSaving}>{taskSaving ? "Saving…" : "Save goal"}</button><button type="button" onClick={() => setShowGoalForm(false)}>Cancel</button></div>
                    </form>
                  ) : <button className="quick-add" type="button" onClick={() => setShowGoalForm(true)}><Plus size={14} aria-hidden="true" /> Add a goal</button>}
                  {trackedSkills.length > 0 ? (
                    <div className="skills-overview">
                      <div className="skills-heading"><h3>Skills</h3><button className="quick-add" type="button" onClick={() => setShowSkillForm((visible) => !visible)}><Plus size={14} aria-hidden="true" /> Add skill</button></div>
                      {trackedSkills.slice(0, 4).map((skill) => (
                        <div className="skill-record" key={skill.id}>
                          <div><strong>{skill.name}</strong><span>Level {skill.currentLevel} of 5 · target {skill.targetLevel}</span></div>
                          <div className="goal-progress" role="progressbar" aria-label={`${skill.name} current proficiency`} aria-valuenow={skill.currentLevel} aria-valuemin={0} aria-valuemax={5}>
                            <i style={{ width: `${skill.currentLevel / 5 * 100}%` }} />
                          </div>
                          <label className="skill-assessment">Record current level
                            <select value={skill.currentLevel} disabled={taskSaving} onChange={(event) => onSkillLevelChange(skill.id, Number(event.target.value))}>
                              {[0, 1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>Level {level}</option>)}
                            </select>
                          </label>
                        </div>
                      ))}
                      <p className="recent-learning">Levels reflect your last recorded assessment only.</p>
                    </div>
                  ) : (
                    <div className="skills-overview">
                      <div className="skills-heading"><h3>Skills</h3><button className="quick-add" type="button" onClick={() => setShowSkillForm((visible) => !visible)}><Plus size={14} aria-hidden="true" /> Add skill</button></div>
                      <p className="recent-learning">No skill assessments yet. Recorded learning activities do not change proficiency automatically.</p>
                    </div>
                  )}
                  {showSkillForm && (
                    <form className="dashboard-record-form" onSubmit={(event) => {
                      event.preventDefault();
                      void onSkillCreate(event).then((saved) => {
                        if (saved) setShowSkillForm(false);
                      });
                    }}>
                      <label>Skill name<input name="name" required maxLength={100} /></label>
                      <div className="grid grid-cols-3 gap-2">
                        <label>Starting level<select name="startingLevel" defaultValue="0">{[0, 1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>{level}</option>)}</select></label>
                        <label>Current level<select name="currentLevel" defaultValue="0">{[0, 1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>{level}</option>)}</select></label>
                        <label>Target level<select name="targetLevel" defaultValue="5">{[0, 1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>{level}</option>)}</select></label>
                      </div>
                      <div><button type="submit" disabled={taskSaving}>{taskSaving ? "Saving…" : "Save assessment"}</button><button type="button" onClick={() => setShowSkillForm(false)}>Cancel</button></div>
                    </form>
                  )}
                </div>
              )}
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(280px,0.75fr)]" aria-label="Recent work and deadlines">
        <article className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div><p>ACTIVITY</p><h2>Recent activity</h2></div>
            <Link to="/journal">View journal</Link>
          </div>
          {recentActivities.length > 0 ? (
            <div className="recent-list">
              {recentActivities.map((activity) => (
                <Link key={activity.id} to={activity.to}>
                  <span className="recent-date">{activity.date.slice(8)}</span>
                  <div><strong>{activity.title}</strong><small>{activity.detail} · {formatDate(activity.date)}</small></div>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty-chart">No recent activity. <Link to={`/journal?date=${today}`}>Add the first entry</Link></div>
          )}
        </article>

        <article className="dashboard-panel" id="upcoming-events">
          <div className="dashboard-panel-heading">
            <div><p>COMING UP</p><h2>Upcoming deadlines</h2></div>
            <button className="quick-add" type="button" onClick={() => setShowEventForm((visible) => !visible)}><Plus size={14} aria-hidden="true" /> Add event</button>
          </div>
          {upcomingEvents.length > 0 ? (
            <div className="deadline-list">
              {upcomingEvents.map((event) => (
                <Link key={event.id} to={event.to}>
                  <div><strong>{event.title}</strong><small>{event.type} · {formatDate(event.date)}</small></div>
                  <span>{countdownLabel(today, event.date)}</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="empty-chart">Nothing due. You’re clear for now.</p>
          )}
          {showEventForm && (
            <form className="dashboard-record-form" onSubmit={(event) => {
              event.preventDefault();
              void onEventCreate(event).then((saved) => {
                if (saved) setShowEventForm(false);
              });
            }}>
              <label>Event title<input name="title" required maxLength={160} /></label>
              <div className="grid grid-cols-2 gap-2">
                <label>Date<input name="date" type="date" min={today} max={shiftDate(today, 60)} required /></label>
                <label>Type<select name="type" defaultValue="meeting"><option value="meeting">Meeting</option><option value="report">Report</option><option value="evaluation">Evaluation</option><option value="reminder">Reminder</option></select></label>
              </div>
              <div><button type="submit" disabled={taskSaving}>{taskSaving ? "Saving…" : "Save event"}</button><button type="button" onClick={() => setShowEventForm(false)}>Cancel</button></div>
            </form>
          )}
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(280px,0.75fr)]" aria-label="Daily activity and feedback">
        <article className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div><p>DAILY ACTIVITY</p><h2>Last five weeks</h2></div>
            <span>{attendanceDays.length} attendance records</span>
          </div>
          <div className="heatmap" aria-label="Daily activity heatmap">
            {heatmapDays.map((date) => {
              const minutes = heatmapMinutesByDate.get(date) ?? 0;
              const level = minutes <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil(minutes / heatmapMax * 4)));
              return <Link key={date} to={`/journal?date=${date}`} className={`heat level-${level}`} title={`${formatDate(date)} · ${formatDuration(minutes)}`} aria-label={`View entry for ${formatDate(date)}`} />;
            })}
          </div>
          <div className="heatmap-legend" aria-label="Activity intensity legend">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((level) => <i key={level} className={`heat level-${level}`} aria-hidden="true" />)}
            <span>More</span>
          </div>
          <p className="chart-caption">Shade reflects logged activity minutes relative to your busiest day in this five-week range.</p>
        </article>
        <article className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div><p>RECENT LEARNING</p><h2>Learning activities</h2></div>
            <Link to="/journal">Journal</Link>
          </div>
          {periodActivities.filter((activity) => activity.category === "learning").length > 0
            ? <div className="recent-learning-list">{periodActivities.filter((activity) => activity.category === "learning").slice(-3).reverse().map((activity) => (
              <Link key={activity.id} to={`/journal?date=${activity.workDate}`}><strong>{activity.title}</strong><small>{formatDate(activity.workDate)} · {formatDuration((activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000)}</small></Link>
            ))}</div>
            : <p className="empty-chart">No learning activities recorded in this period.</p>}
        </article>
      </section>
      <section aria-label="Supervisor feedback">
        <article className="dashboard-panel" id="supervisor-feedback">
          <div className="dashboard-panel-heading">
            <div><p>SUPERVISOR FEEDBACK</p><h2>Latest comment</h2></div>
            <button className="quick-add" type="button" onClick={() => setShowFeedbackForm((visible) => !visible)}><Plus size={14} aria-hidden="true" /> Save feedback</button>
          </div>
          {contextLoading
            ? <div className="loading-skeleton mt-4 h-16 rounded-lg" aria-label="Loading supervisor feedback" />
            : contextError
              ? <div className="dashboard-inline-error" role="status">{contextError} <button type="button" onClick={onContextRetry}>Retry</button></div>
              : latestFeedback
                ? <div className="feedback-preview"><p>{latestFeedback.comment}</p><small>{latestFeedback.from} · {formatDate(latestFeedback.date)}</small></div>
                : <p className="empty-chart">No supervisor feedback has been saved.</p>}
          {showFeedbackForm && (
            <form className="dashboard-record-form feedback-form" onSubmit={(event) => {
              event.preventDefault();
              void onFeedbackCreate(event).then((saved) => {
                if (saved) setShowFeedbackForm(false);
              });
            }}>
              <div className="grid gap-2 sm:grid-cols-2">
                <label>Date<input name="date" type="date" max={today} defaultValue={today} required /></label>
                <label>From<input name="from" defaultValue={internship.supervisor.name} required maxLength={120} /></label>
              </div>
              <label>Comment<textarea name="comment" rows={3} required maxLength={3000} /></label>
              <div><button type="submit" disabled={taskSaving}>{taskSaving ? "Saving…" : "Save comment"}</button><button type="button" onClick={() => setShowFeedbackForm(false)}>Cancel</button></div>
            </form>
          )}
        </article>
      </section>
      <WeeklyReflection
        review={weeklyReview}
        weekStart={startOfWeek(today)}
        journalDates={logs.filter((log) => log.businessDate >= startOfWeek(today) && log.businessDate <= today).map((log) => log.businessDate)}
        goals={activeGoals}
        skills={trackedSkills}
        saving={taskSaving}
        onSave={onSaveWeeklyReview}
      />
      {quickEntryOpen && (
        <div className="quick-entry-backdrop" role="presentation">
          <section className="quick-entry-dialog" role="dialog" aria-modal="true" aria-labelledby="quick-entry-title">
            <div className="dashboard-panel-heading">
              <div><p>QUICK CAPTURE</p><h2 id="quick-entry-title">Log an activity</h2></div>
              <button type="button" className="dialog-close" aria-label="Close quick entry" onClick={() => onQuickEntryOpenChange(false)}>×</button>
            </div>
            <p className="quick-entry-note">This saves a real activity interval and updates your charts. Attendance is recorded separately.</p>
            <form className="quick-entry-form" onSubmit={(event) => {
              event.preventDefault();
              void onActivityCreate(event).then((saved) => {
                if (saved) onQuickEntryOpenChange(false);
              });
            }}>
              <label>Date<input type="date" name="activityDate" max={today} defaultValue={today} required /></label>
              <label>What did you work on?<input name="title" autoFocus maxLength={160} required placeholder="Activity title" /></label>
              <div className="grid grid-cols-2 gap-3">
                <label>Category<select name="category" defaultValue="development"><option value="development">Development</option><option value="testing">Testing</option><option value="meeting">Meeting</option><option value="learning">Learning</option><option value="unplanned">Unplanned</option></select></label>
                <label>Linked task<select name="taskId" defaultValue=""><option value="">No task linked</option>{tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label>Start time<input type="time" name="startTime" required /></label>
                <label>End time<input type="time" name="endTime" required /></label>
              </div>
              <label>Short note<textarea name="description" rows={3} maxLength={3000} placeholder="What changed or did you learn?" /></label>
              <div className="flex justify-end gap-2">
                <button type="button" className="quick-entry-cancel" onClick={() => onQuickEntryOpenChange(false)}>Cancel</button>
                <button type="submit" className="quick-entry-save" disabled={taskSaving}>{taskSaving ? "Saving…" : "Save activity"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

function WeeklyReflection({
  review,
  weekStart,
  journalDates,
  goals,
  skills,
  saving,
  onSave
}: {
  review: WeeklyReview | null;
  weekStart: string;
  journalDates: string[];
  goals: DashboardGoal[];
  skills: DashboardSkill[];
  saving: boolean;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <section className="dashboard-panel weekly-reflection" aria-labelledby="weekly-reflection-heading">
      <div className="dashboard-panel-heading">
        <div><p>WEEKLY REFLECTION · WEEK OF {formatDate(weekStart)}</p><h2 id="weekly-reflection-heading">What did this week teach you?</h2></div>
        <BookOpen size={17} aria-hidden="true" />
      </div>
      <form className="reflection-form" key={review?.revision ?? 0} onSubmit={onSave}>
        <label>What did I accomplish?<textarea name="accomplishments" rows={3} maxLength={3000} defaultValue={review?.accomplishments ?? ""} /></label>
        <label>What did I learn?<textarea name="learning" rows={3} maxLength={3000} defaultValue={review?.learning ?? ""} /></label>
        <label>What challenges did I face?<textarea name="challenges" rows={3} maxLength={3000} defaultValue={review?.challenges ?? ""} /></label>
        <label>What should I improve next week?<textarea name="improveNextWeek" rows={3} maxLength={3000} defaultValue={review?.improveNextWeek ?? ""} /></label>
        {journalDates.length > 0 && (
          <fieldset>
            <legend>Link journal entries</legend>
            {journalDates.map((date) => <label key={date}><input type="checkbox" name="linkedJournalDates" value={date} defaultChecked={review?.linkedJournalDates.includes(date)} />{formatDate(date)}</label>)}
          </fieldset>
        )}
        {(goals.length > 0 || skills.length > 0) && (
          <fieldset>
            <legend>Related goals and skills</legend>
            {goals.map((goal) => <label key={goal.id}><input type="checkbox" name="linkedGoalIds" value={goal.id} defaultChecked={review?.linkedGoalIds.includes(goal.id)} />Goal · {goal.title}</label>)}
            {skills.map((skill) => <label key={skill.id}><input type="checkbox" name="linkedSkillIds" value={skill.id} defaultChecked={review?.linkedSkillIds.includes(skill.id)} />Skill · {skill.name}</label>)}
          </fieldset>
        )}
        <div className="reflection-footer">
          <span>{review ? "Saved reflection" : "Not saved yet"}</span>
          <button type="submit" disabled={saving}>{saving ? "Saving…" : "Save reflection"}</button>
        </div>
      </form>
    </section>
  );
}

function AttendanceWidget({
  day,
  session,
  today,
  timezone,
  scheduledWeekdays,
  workingHoursPerDay,
  internshipStatus,
  saving,
  onAction
}: {
  day: AttendanceDay | null;
  session: AttendanceSession | null;
  today: string;
  timezone: string;
  scheduledWeekdays: number[];
  workingHoursPerDay: number;
  internshipStatus: Internship["status"];
  saving: boolean;
  onAction: (action: "checkIn" | "checkOut" | "startBreak" | "endBreak") => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const weekday = new Date(`${today}T00:00:00.000Z`).getUTCDay();
  const scheduledToday = scheduledWeekdays.includes(weekday);
  const explicitlyNonWorking = Boolean(day && ["leave", "holiday", "absence", "nonWorkingDay"].includes(day.dayType));
  const isOnBreak = Boolean(session?.activeBreakId);
  const active = Boolean(day?.activeSessionId);
  const isCompleted = Boolean(session && session.checkOutAt);
  const incomplete = Boolean(day?.dayType === "work" && !active && !isCompleted);
  const nonWorking = !scheduledToday || explicitlyNonWorking;
  const stateLabel = nonWorking
    ? day?.dayType === "leave" ? "Leave" : day?.dayType === "holiday" ? "Holiday" : "Non-working day"
    : isOnBreak ? "On break"
      : active ? "Working"
        : isCompleted ? "Completed"
          : incomplete ? "Incomplete"
            : "Not checked in";

  const checkInDate = session?.checkInAt.toDate();
  const checkOutDate = session?.checkOutAt?.toDate();
  const grossMillis = session
    ? Math.max(0, (session.checkOutAt?.toMillis() ?? now) - session.checkInAt.toMillis())
    : 0;
  const breakMillis = session?.breaks.reduce((sum, item) => {
    const breakEnd = item.endAt?.toMillis() ?? now;
    return sum + Math.max(0, breakEnd - item.startAt.toMillis());
  }, 0) ?? 0;
  const netMinutes = Math.max(0, (grossMillis - breakMillis) / 60_000);
  const activeBreak = session?.breaks.find((item) => item.id === session.activeBreakId);

  return (
    <div className="attendance-widget">
      <div className="attendance-state-row">
        <span className={`attendance-state-dot ${isOnBreak ? "on-break" : active ? "working" : nonWorking ? "off-day" : ""}`} />
        <strong>{stateLabel}</strong>
        {day && <span className="attendance-day-type">{day.dayType === "work" ? "Scheduled workday" : day.dayType}</span>}
      </div>
      {session ? (
        <div className="attendance-times">
          <div><small>Check in</small><strong>{checkInDate ? formatTime(checkInDate, timezone) : "—"}</strong></div>
          <div><small>Check out</small><strong>{checkOutDate ? formatTime(checkOutDate, timezone) : active ? "In progress" : "Not recorded"}</strong></div>
          <div><small>Net time</small><strong>{formatDuration(netMinutes)}</strong></div>
          {isOnBreak && activeBreak && <div><small>Break started</small><strong>{formatTime(activeBreak.startAt.toDate(), timezone)}</strong></div>}
        </div>
      ) : (
        <p className="attendance-description">
          {nonWorking
            ? `No attendance expected today · ${workingHoursPerDay}h scheduled on workdays`
            : incomplete
              ? "This day is marked as work, but has no open session. Review the attendance record."
              : "No attendance session has been recorded for today."}
        </p>
      )}
      <div className="attendance-actions">
        {internshipStatus === "active" && !nonWorking && !active && !isCompleted && !incomplete && (
          <button type="button" disabled={saving} onClick={() => onAction("checkIn")}><Play size={14} aria-hidden="true" /> Check in</button>
        )}
        {internshipStatus === "active" && active && (
          <>
            <button type="button" disabled={saving} onClick={() => onAction(isOnBreak ? "endBreak" : "startBreak")}>
              {isOnBreak ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
              {isOnBreak ? "Resume" : "Start break"}
            </button>
            <button type="button" className="secondary" disabled={saving || isOnBreak} onClick={() => onAction("checkOut")}><Square size={13} aria-hidden="true" /> Check out</button>
          </>
        )}
        {(incomplete || isCompleted) && <Link to="/attendance">{incomplete ? "Review record" : "View attendance"} <ArrowRight size={13} aria-hidden="true" /></Link>}
      </div>
      <p className="attendance-note">Personal record · times shown in {timezone}</p>
    </div>
  );
}

export function LegacyDashboardContent({
  activities,
  logs,
  tasks,
  attendanceCount,
  endDate
}: {
  activities: Activity[];
  logs: Array<{ businessDate: string }>;
  tasks: Array<{ status: TaskStatus }>;
  attendanceCount: number;
  endDate: string;
}) {
  const [periodDays, setPeriodDays] = useState<7 | 30>(7);
  const startDate = shiftDate(endDate, -(periodDays - 1));
  const periodActivities = activities.filter((activity) => activity.workDate >= startDate && activity.workDate <= endDate);
  const periodLogs = logs.filter((log) => log.businessDate >= startDate && log.businessDate <= endDate);
  const dailyActivity = Array.from({ length: periodDays }, (_, index) => {
    const date = shiftDate(startDate, index);
    const byCategory = new Map<ActivityCategory, number>();
    for (const activity of periodActivities) {
      if (activity.workDate !== date) continue;
      const minutes = Math.max(0, activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000;
      byCategory.set(activity.category, (byCategory.get(activity.category) ?? 0) + minutes);
    }
    return {
      date,
      byCategory,
      totalMinutes: Array.from(byCategory.values()).reduce((sum, minutes) => sum + minutes, 0)
    };
  });
  const categoryTotals = new Map<ActivityCategory, number>();
  for (const day of dailyActivity) {
    for (const [category, minutes] of day.byCategory) {
      categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + minutes);
    }
  }
  const categories = Array.from(categoryTotals.keys())
    .sort((left, right) => (categoryTotals.get(right) ?? 0) - (categoryTotals.get(left) ?? 0));
  const activityMinutes = dailyActivity.reduce((sum, day) => sum + day.totalMinutes, 0);
  const maxDayMinutes = Math.max(0, ...dailyActivity.map((day) => day.totalMinutes));
  const tickStep = Math.max(15, Math.ceil(maxDayMinutes / 4 / 15) * 15);
  const chartMaxMinutes = tickStep * 4;
  const openTasks = tasks.filter((task) => task.status !== "done" && task.status !== "cancelled").length;
  const hasActivity = activityMinutes > 0;
  const peakDay = dailyActivity.reduce((peak, day) => day.totalMinutes > peak.totalMinutes ? day : peak, dailyActivity[0]!);
  const summary = hasActivity
    ? `${formatDuration(activityMinutes)} across ${periodActivities.length} logged activities in the last ${periodDays} days.`
    : `No activity has been recorded in the last ${periodDays} days.`;

  return (
    <div className="mt-7 grid gap-5">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Productivity summary">
        <MetricCard label={`Activity time · ${periodDays} days`} value={hasActivity ? formatDuration(activityMinutes) : "—"} note="From saved activity intervals" icon={<Clock3 size={17} />} />
        <MetricCard label={`Journal days · ${periodDays} days`} value={String(periodLogs.length)} note="Saved daily entries" icon={<BookOpen size={17} />} />
        <MetricCard label="Open tasks" value={String(openTasks)} note="Excludes completed and cancelled" icon={<ListTodo size={17} />} />
        <MetricCard label="Attendance records" value={String(attendanceCount)} note={`Saved days · ${formatMonth(endDate)}`} icon={<CalendarDays size={17} />} />
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-slate-50 to-blue-50 shadow-sm" aria-labelledby="activity-chart-title">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 px-5 py-5 sm:px-7 sm:py-6">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{formatDate(startDate)} – {formatDate(endDate)}</p>
            <h2 id="activity-chart-title" className="mt-1 font-display text-xl font-semibold text-navy">Your activity, day by day</h2>
            <p className="mt-1 text-xs text-slate-600">A live view of time you actually logged, stacked by activity type.</p>
          </div>
          <div className="flex items-center gap-3">
            {hasActivity && (
              <div className="hidden text-right sm:block">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Most active</p>
                <p className="mt-0.5 text-xs font-semibold text-navy">{formatDate(peakDay.date)} · {formatDuration(peakDay.totalMinutes)}</p>
              </div>
            )}
            <div className="flex rounded-xl border border-slate-200 bg-white/80 p-1" role="group" aria-label="Activity chart range">
              {([7, 30] as const).map((days) => (
                <button
                  key={days}
                  className={`min-h-8 rounded-lg px-3 text-xs font-semibold transition-colors ${periodDays === days ? "bg-navy text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"}`}
                  type="button"
                  aria-pressed={periodDays === days}
                  onClick={() => setPeriodDays(days)}
                >
                  {days} days
                </button>
              ))}
            </div>
          </div>
        </div>
        {hasActivity ? (
          <div className="px-3 py-5 sm:px-6 sm:py-6">
            <div className="flex flex-wrap items-center justify-between gap-3 px-2">
              <p className="text-sm text-slate-600">{summary} <span className="text-slate-500">Attendance is kept separate.</span></p>
              <span className="rounded-xl bg-blue-100/70 px-3 py-1.5 text-xs font-semibold tabular-nums text-blue-900">{formatDuration(activityMinutes)} total</span>
            </div>
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-200/70 bg-white/70 px-2 pt-3 sm:px-4">
              <svg
                className="h-auto w-full overflow-visible"
                viewBox="0 0 760 280"
                role="img"
                aria-label={`${summary} Each bar represents a date; stacked colors show logged activity categories.`}
                data-testid="activity-chart"
              >
                <title>Logged activity time for each day, stacked by activity category</title>
                {Array.from({ length: 5 }, (_, tick) => {
                  const y = 228 - tick * 50;
                  const value = tickStep * tick;
                  return (
                    <g key={tick}>
                      <line x1="52" x2="748" y1={y} y2={y} stroke="var(--border)" strokeDasharray={tick === 0 ? undefined : "3 6"} strokeWidth={tick === 0 ? 1.5 : 1} />
                      <text x="44" y={y + 4} textAnchor="end" fill="var(--text-muted)" fontSize="10">{formatDuration(value)}</text>
                    </g>
                  );
                })}
                {dailyActivity.map((day, index) => {
                  const slotWidth = 696 / periodDays;
                  const barWidth = Math.min(42, slotWidth * 0.68);
                  const x = 52 + slotWidth * index + (slotWidth - barWidth) / 2;
                  let accumulated = 0;
                  const label = periodDays === 7 || index % 5 === 0 || index === periodDays - 1
                    ? periodDays === 7 ? formatWeekday(day.date) : day.date.slice(8)
                    : "";
                  return (
                    <g
                      key={day.date}
                      className="motion-safe:animate-[chart-bar-rise_650ms_cubic-bezier(0.16,1,0.3,1)_both]"
                      style={{ animationDelay: `${Math.min(index * 24, 450)}ms` }}
                    >
                      <title>{`${formatDate(day.date)} · ${formatDuration(day.totalMinutes)}`}</title>
                      {categories.map((category) => {
                        const minutes = day.byCategory.get(category) ?? 0;
                        if (minutes <= 0) return null;
                        const height = Math.max(2, minutes / chartMaxMinutes * 200);
                        const y = 228 - accumulated - height;
                        accumulated += height;
                        return (
                          <rect
                            key={category}
                            className="motion-safe:transition-opacity hover:opacity-75"
                            data-activity-category={category}
                            x={x}
                            y={y}
                            width={barWidth}
                            height={height}
                            rx={Math.min(5, barWidth / 3)}
                            fill={`var(--chart-${category})`}
                          >
                            <title>{`${categoryLabel(category)} · ${formatDuration(minutes)}`}</title>
                          </rect>
                        );
                      })}
                      {day.totalMinutes === 0 && <circle cx={x + barWidth / 2} cy="228" r="2" fill="var(--border-strong)" />}
                      {label && (
                        <text x={x + barWidth / 2} y="251" textAnchor="middle" fill="var(--text-muted)" fontSize="10">
                          {label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 px-2" aria-label="Activity categories">
              {categories.map((category) => (
                <span key={category} className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: `var(--chart-${category})` }} aria-hidden="true" />
                  {categoryLabel(category)}
                  <span className="text-slate-500">{formatDuration(categoryTotals.get(category) ?? 0)}</span>
                </span>
              ))}
            </div>
            <div className="sr-only overflow-clip">
              <table>
                <caption>Recorded activity minutes by date and category for the last {periodDays} days</caption>
                <thead><tr><th scope="col">Date</th>{categories.map((category) => <th key={category} scope="col">{categoryLabel(category)}</th>)}<th scope="col">Total</th></tr></thead>
                <tbody>{dailyActivity.map((day) => <tr key={day.date}><th scope="row">{formatDate(day.date)}</th>{categories.map((category) => <td key={category}>{Math.round(day.byCategory.get(category) ?? 0)}</td>)}<td>{Math.round(day.totalMinutes)}</td></tr>)}</tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="grid items-center gap-7 px-5 py-8 sm:px-8 sm:py-10 lg:grid-cols-[1fr_0.85fr]">
            <div className="text-center lg:text-left">
              <span className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-800 shadow-sm shadow-blue-900/5 lg:mx-0">
                <Sparkles size={21} aria-hidden="true" />
              </span>
              <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.16em] text-blue-800">A fresh start</p>
              <h3 className="mt-1 font-display text-xl font-semibold text-navy">Your activity story starts here</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600 lg:mx-0">
                Log a work session and this chart will grow from your real day-by-day rhythm. No sample numbers, no guessed hours.
              </p>
              <Link className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast shadow-sm transition hover:bg-accent-action-hover" to="/journal">
                <Plus size={15} aria-hidden="true" /> Log your first activity <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <div className="relative mx-auto grid min-h-52 w-full max-w-sm place-items-center overflow-hidden rounded-2xl border border-slate-200/80 bg-white/70 p-6 shadow-sm" aria-hidden="true">
              <span className="absolute size-40 rounded-full border border-dashed border-blue-200" />
              <span className="absolute size-28 rounded-full border border-teal-200/80" />
              <span className="absolute right-[18%] top-[22%] size-3 rounded-full bg-teal-300 ring-4 ring-teal-100/70" />
              <span className="absolute bottom-[22%] left-[22%] size-2 rounded-full bg-blue-300 ring-4 ring-blue-100/70" />
              <span className="relative grid size-20 place-items-center rounded-[1.7rem] bg-gradient-to-br from-blue-100 to-teal-50 text-blue-800 shadow-lg shadow-blue-900/10 ring-1 ring-white">
                <Clock3 size={29} strokeWidth={1.6} />
              </span>
              <span className="absolute bottom-4 rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-[10px] font-semibold tracking-wide text-slate-600 shadow-sm">BUILT FROM YOUR RECORDS</span>
            </div>
          </div>
        )}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <InformationCard title="How to read this" text="Activity time is calculated from the start and end of your saved activity entries. It is not attendance time, and gaps are not inferred." />
        <InformationCard title="Your data stays yours" text="Charts are computed from your saved records. If a period has no records, it stays empty rather than showing illustrative values." />
      </div>
    </div>
  );
}

function JournalContent({
  today,
  timezone,
  log,
  activities,
  deletedActivities,
  tasks,
  saving,
  onSaveLog,
  onAddActivity,
  onDeleteActivity,
  onRestoreActivity
}: {
  today: string;
  timezone: string;
  log: Awaited<ReturnType<typeof getDailyLog>>;
  activities: Activity[];
  deletedActivities: Activity[];
  tasks: Array<{ id: string; title: string }>;
  saving: boolean;
  onSaveLog: (event: FormEvent<HTMLFormElement>) => void;
  onAddActivity: (event: FormEvent<HTMLFormElement>) => void;
  onDeleteActivity: (id: string) => void;
  onRestoreActivity: (id: string) => void;
}) {
  return (
    <div className="mt-7 grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-navy">Today’s reflection</h2>
            <p className="mt-1 text-xs text-slate-500">Saved in {timezone} · {log ? `Revision ${log.revision}` : "New entry"}</p>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${log?.status === "published" ? "bg-teal-50 text-teal-800" : "bg-slate-100 text-slate-600"}`}>{log?.status ?? "draft"}</span>
        </div>
        <form key={`${today}-${log?.revision ?? 0}`} className="grid gap-4" onSubmit={onSaveLog}>
          <TextAreaField label="Today’s priorities" name="priorities" defaultValue={log?.priorities ?? ""} maxLength={3000} rows={2} />
          <TextAreaField label="Accomplishments" name="accomplishments" defaultValue={log?.accomplishments ?? ""} maxLength={5000} rows={3} />
          <TextAreaField label="What I learned" name="learning" defaultValue={log?.learning ?? ""} maxLength={5000} rows={3} />
          <TextAreaField label="Challenges" name="challenges" defaultValue={log?.challenges ?? ""} maxLength={5000} rows={2} />
          <TextAreaField label="Solutions or support needed" name="solutions" defaultValue={log?.solutions ?? ""} maxLength={5000} rows={2} />
          <TextAreaField label="Reflection" name="reflection" defaultValue={log?.reflection ?? ""} maxLength={10000} rows={4} />
          <TextAreaField label="Focus for tomorrow" name="tomorrowFocus" defaultValue={log?.tomorrowFocus ?? ""} maxLength={3000} rows={2} />
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Entry state
            <select className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 font-normal" name="status" defaultValue={log?.status ?? "draft"}>
              <option value="draft">Draft</option><option value="published">Published</option>
            </select>
          </label>
          <button className="inline-flex min-h-11 items-center justify-center gap-2 justify-self-start rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast disabled:opacity-60" type="submit" disabled={saving}>
            <Check size={16} aria-hidden="true" /> {saving ? "Saving…" : "Save journal"}
          </button>
        </form>
        <p className="mt-5 rounded-lg bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900">Keep confidential company, customer, and personal information out of your journal.</p>
      </section>

      <div className="grid gap-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-navy">Log an activity</h2>
            <p className="mt-1 text-xs text-slate-500">Intervals use your selected timezone. Unambiguous local times are required around daylight-saving changes.</p>
          </div>
          <form className="grid gap-3" onSubmit={onAddActivity}>
            <Field label="Title" name="title" id="activity-title" required maxLength={160} placeholder="What did you work on?" />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-xs font-medium text-slate-700">Category
                <select className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal" name="category" defaultValue="development">
                  <option value="development">Development</option><option value="meeting">Meeting</option><option value="learning">Learning</option><option value="testing">Testing</option><option value="unplanned">Unplanned</option>
                </select>
              </label>
              <label className="grid gap-1.5 text-xs font-medium text-slate-700">Linked task
                <select className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal" name="taskId" defaultValue="">
                  <option value="">No linked task</option>{tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
                </select>
              </label>
            </div>
            <label className="grid gap-1.5 text-xs font-medium text-slate-700">Description
              <textarea className="min-h-20 rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" name="description" maxLength={3000} />
            </label>
            <label className="grid gap-1.5 text-xs font-medium text-slate-700">Work date
              <span className="text-xs text-slate-600">Work date: {formatDate(today)} ({timezone})</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1.5 text-xs font-medium text-slate-700">Start
                <input className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal" name="startTime" type="time" defaultValue="09:00" required />
              </label>
              <label className="grid gap-1.5 text-xs font-medium text-slate-700">End
                <input className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal" name="endTime" type="time" defaultValue="09:30" required />
              </label>
            </div>
            <label className="flex min-h-9 items-center gap-2 text-xs text-slate-700"><input name="overnight" type="checkbox" className="size-4 accent-blue-700" /> Ends the next day</label>
            <label className="flex min-h-9 items-center gap-2 text-xs text-slate-700"><input name="unplanned" type="checkbox" className="size-4 accent-blue-700" /> Mark as unplanned work</label>
            <button className="inline-flex min-h-10 items-center justify-center gap-2 justify-self-start rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="submit" disabled={saving}><Plus size={15} aria-hidden="true" /> Add activity</button>
          </form>
        </section>
        <ActivityList activities={activities} timezone={timezone} onDelete={onDeleteActivity} />
        <DeletedActivityList activities={deletedActivities} timezone={timezone} onRestore={onRestoreActivity} />
      </div>
    </div>
  );
}

function TasksContent({
  tasks,
  activities,
  today,
  timezone,
  completedOn,
  saving,
  onCreate,
  onStatusChange
}: {
  tasks: Task[];
  activities: Activity[];
  today: string;
  timezone: string;
  completedOn: string;
  saving: boolean;
  onCreate: (event: FormEvent<HTMLFormElement>) => void;
  onStatusChange: (id: string, status: TaskStatus) => void;
}) {
  const visibleTasks = completedOn
    ? tasks.filter((task) => task.status === "done" && task.completedAt
      && dateInTimezone(task.completedAt.toDate(), timezone) === completedOn)
    : tasks;
  return (
    <div className="mt-7 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-navy">{completedOn ? `Completed · ${formatDate(completedOn)}` : "Your tasks"}</h2>
            {completedOn && <Link className="text-xs font-semibold text-blue-800 underline" to="/tasks">Clear date filter</Link>}
          </div>
          <p className="mt-1 text-xs text-slate-500">{tasks.length} loaded · capped at 100 records</p>
        </div>
        {visibleTasks.length === 0 ? (
          <EmptyState
            eyebrow="A clear next step"
            title={completedOn ? "No completed tasks on this date" : "Make space for your first task"}
            text={completedOn ? "There are no completed task records for this date in the loaded task list." : "Capture a small next step, a deadline, or something you want to learn. Your list will take shape as you go."}
            icon={<ClipboardList size={21} aria-hidden="true" />}
            action={completedOn ? undefined : <a className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-900" href="#task-title">Create your first task <ArrowRight size={14} aria-hidden="true" /></a>}
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {visibleTasks.map((task) => (
              <li key={task.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_150px] sm:items-center">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-navy">{task.title}</h3>
                  <p className="mt-1 text-xs text-slate-500">{task.category} · {task.priority} priority · {task.dueDate ? `Due ${formatDate(task.dueDate)}` : "No due date"}</p>
                  <p className="mt-1 text-xs font-medium text-blue-800">
                    Task time · last 7 days: {formatLinkedTaskTime(task.id, activities)}
                  </p>
                  {task.description && <p className="mt-2 text-xs leading-5 text-slate-600">{task.description}</p>}
                </div>
                <label className="grid gap-1 text-[11px] font-medium text-slate-500">Status
                  <select className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-700" value={task.status} onChange={(event) => { if (isTaskStatus(event.target.value)) onStatusChange(task.id, event.target.value); }}>
                    <option value="todo">To do</option><option value="inProgress">In progress</option><option value="review">Review</option><option value="done">Done</option><option value="cancelled">Cancelled</option>
                  </select>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-base font-semibold text-navy">Create a task</h2>
        <form className="mt-4 grid gap-3" onSubmit={onCreate}>
          <Field label="Task title" name="title" id="task-title" required maxLength={160} />
          <Field label="Category" name="category" required maxLength={80} />
          <label className="grid gap-1.5 text-xs font-medium text-slate-700">Description
            <textarea className="min-h-20 rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" name="description" maxLength={5000} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5 text-xs font-medium text-slate-700">Priority
              <select className="min-h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm font-normal" name="priority" defaultValue="medium"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select>
            </label>
            <label className="grid gap-1.5 text-xs font-medium text-slate-700">Source
              <select className="min-h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm font-normal" name="source" defaultValue="self"><option value="self">Myself</option><option value="supervisor">Supervisor</option><option value="teamMember">Team member</option><option value="other">Other</option></select>
            </label>
          </div>
          <Field label="Assigned by (optional)" name="assigner" maxLength={160} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date" name="startDate" type="date" required defaultValue={today} />
            <Field label="Due date" name="dueDate" type="date" />
          </div>
          <Field label="Estimated minutes (optional)" name="estimatedMinutes" type="number" min="0" max="100000" step="1" />
          <Field label="Instructions (optional)" name="instructions" maxLength={5000} />
          <Field label="Expected outcome (optional)" name="expectedOutcome" maxLength={3000} />
          <button className="mt-1 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-accent-action px-3 text-sm font-semibold text-accent-contrast disabled:opacity-60" type="submit" disabled={saving}><Plus size={15} aria-hidden="true" /> Create task</button>
        </form>
      </section>
    </div>
  );
}

function AttendanceContent({
  today,
  timezone,
  days,
  sessions,
  saving,
  onToggle,
  onToggleBreak,
  onSaveDay
}: {
  today: string;
  timezone: string;
  days: Array<{ businessDate: string; dayType: AttendanceDayType; activeSessionId: string | null; note: string; leaveType: string }>;
  sessions: Array<{
    id: string;
    checkInAt: { toDate: () => Date };
    checkOutAt: { toDate: () => Date } | null;
    activeBreakId: string | null;
    breaks: Array<{ id: string; startAt: { toDate: () => Date }; endAt: { toDate: () => Date } | null }>;
  }>;
  saving: boolean;
  onToggle: () => void;
  onToggleBreak: (sessionId: string, activeBreakId: string | null) => void;
  onSaveDay: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const todayRecord = days.find((day) => day.businessDate === today);
  const active = Boolean(todayRecord?.activeSessionId);
  const activeSession = sessions.find((session) => session.id === todayRecord?.activeSessionId);
  const onBreak = Boolean(activeSession?.activeBreakId);
  const now = Date.now();
  const breakMinutes = sessions.reduce((sum, session) => sum + session.breaks.reduce((sessionSum, item) => {
    const end = item.endAt?.toDate().getTime() ?? now;
    return sessionSum + Math.max(0, end - item.startAt.toDate().getTime()) / 60_000;
  }, 0), 0);
  const shiftMinutes = sessions.reduce((sum, session) => {
    const end = session.checkOutAt?.toDate().getTime() ?? now;
    return sum + Math.max(0, end - session.checkInAt.toDate().getTime()) / 60_000;
  }, 0);
  const workMinutes = Math.max(0, shiftMinutes - breakMinutes);
  return (
    <div className="mt-7 grid items-start gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-blue-800">TODAY · {formatDate(today)}</p>
            <h2 className="mt-1 font-display text-xl font-semibold text-navy">{active ? "You’re checked in" : "Record a work session"}</h2>
            <p className="mt-1 text-sm text-slate-600">Times use {timezone}. Overnight sessions belong to their check-in date.</p>
          </div>
          <button className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:opacity-60 ${active ? "border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100" : "bg-accent-action text-accent-contrast hover:bg-accent-action-hover"}`} type="button" disabled={saving || onBreak} onClick={onToggle}>
            {active ? <><Check size={16} aria-hidden="true" /> {onBreak ? "End break first" : "Check out"}</> : <><Clock3 size={16} aria-hidden="true" /> Check in</>}
          </button>
        </div>
        <p className="mt-5 rounded-lg bg-blue-50 px-3 py-2.5 text-xs leading-5 text-blue-900">This is a personal record, not an employer-verified timesheet. Activity intervals are tracked separately.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <MetricCard label="Time at work" value={sessions.length ? formatDuration(workMinutes) : "—"} note="Sessions minus recorded breaks" icon={<Clock3 size={16} />} />
          <MetricCard label="Break time" value={sessions.length ? formatDuration(breakMinutes) : "—"} note="From saved break intervals" icon={<Clock3 size={16} />} />
        </div>
        <div className="mt-5 border-t border-slate-100 pt-4">
          <h3 className="text-sm font-semibold text-navy">Today’s sessions</h3>
          {sessions.length === 0 ? (
            <EmptyState
              compact
              eyebrow="Today is a blank page"
              title="Your first session will appear here"
              text="Check in when you begin. Your session and any breaks will be listed here."
              icon={<Clock3 size={18} aria-hidden="true" />}
            />
          ) : (
            <ul className="mt-3 grid gap-2">
              {sessions.map((session) => <li key={session.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2.5 text-xs">
                <span>{formatTime(session.checkInAt.toDate(), timezone)} – {session.checkOutAt ? formatTime(session.checkOutAt.toDate(), timezone) : "In progress"}<span className="mt-1 block text-[10px] text-slate-500">{session.breaks.length} breaks recorded</span></span>
                {!session.checkOutAt ? (
                  <div className="flex shrink-0 gap-2">
                    <button className="rounded-md border border-slate-300 px-2 py-1 text-[10px] font-semibold text-slate-700 disabled:opacity-50" type="button" disabled={saving} onClick={() => onToggleBreak(session.id, session.activeBreakId)}>
                      {session.activeBreakId ? "End break" : "Start break"}
                    </button>
                    <span className="self-center text-slate-500">{session.activeBreakId ? "On break" : "Active"}</span>
                  </div>
                ) : <span className="text-slate-500">Completed</span>}
              </li>)}
            </ul>
          )}
        </div>
      </section>

      <div className="grid gap-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-semibold text-navy">Day type and note</h2>
          <p className="mt-1 text-xs text-slate-500">Record leave or a non-working day without inventing attendance.</p>
          <form className="mt-4 grid gap-3" onSubmit={onSaveDay}>
            <label className="grid gap-1.5 text-xs font-medium text-slate-700">Day type
              <select className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal" name="dayType" defaultValue={todayRecord?.dayType ?? "work"}>
                <option value="work">Work day</option><option value="leave">Leave</option><option value="holiday">Holiday</option><option value="absence">Absence</option><option value="nonWorkingDay">Non-working day</option>
              </select>
            </label>
            <Field label="Leave type (optional)" name="leaveType" maxLength={80} defaultValue={todayRecord?.leaveType ?? ""} />
            <label className="grid gap-1.5 text-xs font-medium text-slate-700">Note
              <textarea className="min-h-16 rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" name="note" maxLength={1000} defaultValue={todayRecord?.note ?? ""} />
            </label>
            <Field label="Correction reason (required when editing)" name="reason" maxLength={500} />
            <button className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="submit" disabled={saving || active}>Save day record</button>
          </form>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-semibold text-navy">This month</h2>
          <p className="mt-1 text-xs text-slate-500">{days.length} dates with saved attendance records · {formatMonth(today)}</p>
          {days.length === 0 ? (
            <EmptyState
              compact
              eyebrow="Your month, as it happens"
              title="No days recorded yet"
              text="Check in above or save a day type. Only records you add will appear here."
              icon={<CalendarDays size={18} aria-hidden="true" />}
            />
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {days.slice().reverse().map((day) => <li key={day.businessDate} className="flex items-center justify-between gap-3 py-2 text-xs">
                <span className="font-medium text-slate-700">{formatDate(day.businessDate)}</span>
                <span className="capitalize text-slate-500">{day.dayType.replace(/([A-Z])/g, " $1")}</span>
              </li>)}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function ActivityList({ activities, timezone, onDelete }: { activities: Activity[]; timezone: string; onDelete: (id: string) => void }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="activity-list-title">
      <h2 id="activity-list-title" className="font-display text-base font-semibold text-navy">Today’s activities</h2>
      {activities.length === 0 ? (
        <EmptyState
          compact
          eyebrow="A moment worth noting"
          title="No activities for today yet"
          text="Add one in the form beside this list. Even a short work block is a useful start."
          icon={<Clock3 size={18} aria-hidden="true" />}
          action={<a className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold text-blue-800 transition hover:bg-blue-50" href="#activity-title">Add an activity <ArrowRight size={13} aria-hidden="true" /></a>}
        />
      ) : (
        <ul className="mt-4 grid gap-3">
          {activities.map((activity) => (
            <li key={activity.id} className="rounded-xl border border-slate-200 p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-navy">{activity.title}</h3>
                  <p className="mt-1 text-[11px] capitalize text-slate-500">{activity.category} · {formatTime(activity.startAt.toDate(), timezone)}–{formatTime(activity.endAt.toDate(), timezone)} · {formatDuration((activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000)}</p>
                  {activity.description && <p className="mt-2 text-xs leading-5 text-slate-600">{activity.description}</p>}
                </div>
                <button className="shrink-0 rounded-md px-2 py-1 text-[11px] font-medium text-rose-800 hover:bg-rose-50" type="button" onClick={() => onDelete(activity.id)}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DeletedActivityList({
  activities,
  timezone,
  onRestore
}: {
  activities: Activity[];
  timezone: string;
  onRestore: (id: string) => void;
}) {
  if (activities.length === 0) return null;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="removed-activities-title">
      <h2 id="removed-activities-title" className="font-display text-base font-semibold text-navy">Recently removed activities</h2>
      <p className="mt-1 text-xs text-slate-500">Removed entries stay in your account until you restore them.</p>
      <ul className="mt-3 grid gap-2">
        {activities.map((activity) => (
          <li key={activity.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-700">{activity.title}</p>
              <p className="mt-1 text-[10px] text-slate-500">{activity.category} · {formatDate(activity.workDate)} · {formatTime(activity.startAt.toDate(), timezone)}</p>
            </div>
            <button className="shrink-0 rounded-md border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-white disabled:opacity-60" type="button" onClick={() => onRestore(activity.id)}>Restore</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MetricCard({ label, value, note, icon }: { label: string; value: string; note: string; icon: React.ReactNode }) {
  return <article className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-center justify-between gap-2"><p className="text-xs font-medium text-slate-600">{label}</p><span className="text-blue-800">{icon}</span></div><p className="mt-3 font-display text-2xl font-semibold tabular-nums text-navy">{value}</p><p className="mt-1 text-[11px] text-slate-500">{note}</p></article>;
}

function InformationCard({ title, text }: { title: string; text: string }) {
  return <article className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="text-sm font-semibold text-navy">{title}</h2><p className="mt-2 text-xs leading-5 text-slate-600">{text}</p></article>;
}

function EmptyState({
  eyebrow,
  title,
  text,
  icon,
  action,
  compact = false
}: {
  eyebrow: string;
  title: string;
  text: string;
  icon: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`relative isolate overflow-hidden text-center ${compact ? "rounded-xl bg-gradient-to-br from-slate-50 to-blue-50/70 px-4 py-6" : "px-5 py-10 sm:px-8 sm:py-12"}`}>
      {!compact && <span className="absolute -right-6 -top-8 -z-10 size-28 rounded-full bg-blue-100/50 blur-2xl" aria-hidden="true" />}
      <span className={`mx-auto inline-flex items-center justify-center rounded-2xl bg-blue-100 text-blue-800 shadow-sm shadow-blue-900/5 ${compact ? "size-10 rounded-xl" : "size-12"}`} aria-hidden="true">
        {icon}
      </span>
      <p className={`font-bold uppercase tracking-[0.14em] text-blue-800 ${compact ? "mt-3 text-[9px]" : "mt-4 text-[10px]"}`}>{eyebrow}</p>
      <h3 className={`mt-1 font-display font-semibold text-navy ${compact ? "text-sm" : "text-base"}`}>{title}</h3>
      <p className={`mx-auto mt-1.5 max-w-sm leading-5 text-slate-600 ${compact ? "text-[11px]" : "text-xs"}`}>{text}</p>
      {action && <div className="mt-4">{action}</div>}
      {!compact && (
        <div className="mx-auto mt-6 flex max-w-48 items-center justify-center gap-2" aria-hidden="true">
          <span className="h-1.5 flex-1 rounded-full bg-blue-200/80" />
          <span className="size-2 rounded-full bg-teal-300" />
          <span className="h-1.5 flex-1 rounded-full bg-slate-200" />
        </div>
      )}
    </div>
  );
}

function EmptyInternship({
  section,
  hasInternships,
  internshipReadyToStart,
  saving,
  error,
  onStart
}: {
  section: Section;
  hasInternships: boolean;
  internshipReadyToStart?: Internship;
  saving: boolean;
  error: string;
  onStart: () => void;
}) {
  const sectionGuidance: Record<Section, string> = {
    dashboard: "See your activity, journal, tasks, and attendance at a glance.",
    journal: "Capture what you worked on and what you learned today.",
    tasks: "Plan your priorities and keep deadlines in one place.",
    attendance: "Record check-ins, breaks, and your working hours."
  };
  const title = internshipReadyToStart
    ? `Start ${internshipReadyToStart.company} to unlock ${navigation.find((item) => item.id === section)?.label.toLowerCase()}`
    : hasInternships
      ? "No active internship"
      : "Create your first internship";
  const description = internshipReadyToStart
    ? `This internship is ready. Starting it lets you ${sectionGuidance[section].toLowerCase()}`
    : hasInternships
      ? `Your productivity records belong to an active internship. Start an upcoming internship or add a new one to ${sectionGuidance[section].toLowerCase()}`
      : `Productivity records belong to an active internship. Create and start one to ${sectionGuidance[section].toLowerCase()}`;

  return (
    <section className="relative isolate grid gap-8 overflow-hidden rounded-3xl border border-blue-100 bg-gradient-to-br from-white via-blue-50/70 to-teal-50/70 p-6 shadow-sm sm:p-9 lg:grid-cols-[1.1fr_0.9fr] lg:items-center" aria-labelledby="internship-prerequisite-title">
      <span className="absolute -right-10 -top-14 -z-10 size-52 rounded-full bg-blue-100/60 blur-3xl" aria-hidden="true" />
      <div className="max-w-xl">
        <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-white text-blue-800 shadow-sm ring-1 ring-blue-100">
          {internshipReadyToStart ? <BriefcaseBusiness size={21} aria-hidden="true" /> : <Sparkles size={21} aria-hidden="true" />}
        </span>
        <p className="mt-5 text-[10px] font-bold uppercase tracking-[0.16em] text-blue-800">
          {internshipReadyToStart ? "Ready when you are" : hasInternships ? "Your next step" : "A workspace for your progress"}
        </p>
        <h1 id="internship-prerequisite-title" className="mt-1 max-w-2xl font-display text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">{description}</p>
        {error && <p className="mt-4 max-w-xl rounded-lg bg-rose-50 px-4 py-3 text-left text-sm text-rose-900" role="alert">{error}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {internshipReadyToStart ? (
            <button
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast shadow-sm transition hover:bg-accent-action-hover disabled:cursor-wait disabled:opacity-60"
              type="button"
              disabled={saving}
              onClick={onStart}
            >
              {saving ? "Starting internship…" : `Start internship at ${internshipReadyToStart.company}`} <ArrowRight size={15} aria-hidden="true" />
            </button>
          ) : (
            <Link
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast shadow-sm transition hover:bg-accent-action-hover"
              to="/internships#internships-heading"
            >
              {hasInternships ? "Manage internships" : "Create an internship"} <ArrowRight size={15} aria-hidden="true" />
            </Link>
          )}
          {internshipReadyToStart && (
            <Link className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white/70 px-4 text-sm font-semibold text-slate-700 transition hover:bg-white" to="/internships#internships-heading">
              Review internship
            </Link>
          )}
        </div>
        <p className="mt-4 text-xs text-slate-500">Saved internship details and history stay available under My Internship.</p>
      </div>
      <div className="relative mx-auto grid w-full max-w-sm gap-3 rounded-2xl border border-white/80 bg-white/70 p-4 shadow-sm backdrop-blur-sm sm:grid-cols-3 lg:grid-cols-1" aria-label="What you can do in your workspace">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 sm:col-span-3 lg:col-span-1">When your workspace is ready</p>
        <div className="flex items-center gap-3 rounded-xl bg-white/80 p-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-800"><BookOpen size={16} aria-hidden="true" /></span>
          <span><span className="block text-xs font-semibold text-navy">Capture the day</span><span className="mt-0.5 block text-[10px] text-slate-500">Journal and activities</span></span>
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-white/80 p-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-800"><ListTodo size={16} aria-hidden="true" /></span>
          <span><span className="block text-xs font-semibold text-navy">Keep work moving</span><span className="mt-0.5 block text-[10px] text-slate-500">Tasks and next steps</span></span>
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-white/80 p-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-800"><CalendarDays size={16} aria-hidden="true" /></span>
          <span><span className="block text-xs font-semibold text-navy">Notice your progress</span><span className="mt-0.5 block text-[10px] text-slate-500">Attendance and real trends</span></span>
        </div>
      </div>
    </section>
  );
}

function ErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900" role="alert"><p className="font-semibold">Your productivity data could not be loaded</p><p className="mt-1">{message}</p><button className="mt-4 underline underline-offset-4" type="button" onClick={onRetry}>Try again</button></div>;
}

function Field({
  label,
  name,
  defaultValue,
  type = "text",
  ...attributes
}: {
  label: string;
  name: string;
  id?: string;
  defaultValue?: string;
  type?: string;
  required?: boolean;
  maxLength?: number;
  min?: string;
  max?: string;
  step?: string;
  placeholder?: string;
}) {
  return <label className="grid gap-1.5 text-xs font-medium text-slate-700">{label}<input className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" name={name} type={type} defaultValue={defaultValue} {...attributes} /></label>;
}

function TextAreaField({ label, name, defaultValue, maxLength, rows }: { label: string; name: string; defaultValue: string; maxLength: number; rows: number }) {
  return <label className="grid gap-1.5 text-sm font-medium text-slate-700">{label}<textarea className="min-h-20 rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" name={name} defaultValue={defaultValue} maxLength={maxLength} rows={rows} /></label>;
}

function readableError(reason: unknown, fallback: string): string {
  return reason instanceof Error ? reason.message : fallback;
}

function isActivityCategory(value: string): value is ActivityCategory {
  return value === "development" || value === "meeting" || value === "learning" || value === "testing" || value === "unplanned";
}

function isTaskPriority(value: string): value is TaskPriority {
  return value === "low" || value === "medium" || value === "high";
}

function isTaskSource(value: string): value is TaskSource {
  return value === "supervisor" || value === "teamMember" || value === "self" || value === "other";
}

function isTaskStatus(value: string): value is TaskStatus {
  return value === "todo" || value === "inProgress" || value === "review" || value === "done" || value === "cancelled";
}

function isAttendanceDayType(value: string): value is AttendanceDayType {
  return value === "work" || value === "leave" || value === "holiday" || value === "absence" || value === "nonWorkingDay";
}

function isDashboardEventType(value: string): value is DashboardEvent["type"] {
  return value === "meeting" || value === "report" || value === "evaluation" || value === "reminder";
}

function dateInTimezone(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
}

function shiftDate(date: string, amount: number): string {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + amount);
  return shifted.toISOString().slice(0, 10);
}

function daysBetween(startDate: string, endDate: string): number {
  const start = new Date(`${startDate}T00:00:00.000Z`).getTime();
  const end = new Date(`${endDate}T00:00:00.000Z`).getTime();
  return Math.max(0, Math.round((end - start) / 86_400_000));
}

function getScheduledDayCount(startDate: string, endDate: string, scheduledWeekdays: number[]): number {
  if (!startDate || !endDate || endDate < startDate) return 0;
  let count = 0;
  for (let index = 0; index <= daysBetween(startDate, endDate); index += 1) {
    const date = shiftDate(startDate, index);
    const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
    if (scheduledWeekdays.includes(weekday)) count += 1;
  }
  return count;
}

function getDayPart(timezone: string): "morning" | "afternoon" | "evening" {
  const hour = Number(new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    hour: "numeric",
    hourCycle: "h23"
  }).format(new Date()));
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

function countdownLabel(startDate: string, endDate: string): string {
  const days = daysBetween(startDate, endDate);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `${days} days`;
}

function formatRangeLabel(startDate: string, endDate: string): string {
  return startDate === endDate
    ? formatDate(startDate)
    : `${formatDate(startDate)} – ${formatDate(endDate)}`;
}

function formatDate(date: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${date}T00:00:00.000Z`));
}

function formatMonth(date: string): string {
  return new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date.slice(0, 7)}-01T00:00:00.000Z`));
}

function formatTime(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone: timezone }).format(date);
}

function formatWeekday(date: string): string {
  return new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" })
    .format(new Date(`${date}T00:00:00.000Z`));
}

function categoryLabel(category: ActivityCategory): string {
  return category.charAt(0).toUpperCase() + category.slice(1);
}

function formatDuration(minutes: number): string {
  const roundedMinutes = Math.round(minutes);
  if (roundedMinutes < 1) return "0m";
  const hours = Math.floor(roundedMinutes / 60);
  const remainingMinutes = roundedMinutes % 60;
  return hours > 0 ? `${hours}h ${remainingMinutes}m` : `${remainingMinutes}m`;
}

function formatLinkedTaskTime(taskId: string, activities: Activity[]): string {
  const minutes = activities
    .filter((activity) => activity.taskId === taskId)
    .reduce((sum, activity) => sum + activity.endAt.toMillis() - activity.startAt.toMillis(), 0) / 60_000;
  return minutes > 0 ? formatDuration(minutes) : "No linked time";
}
