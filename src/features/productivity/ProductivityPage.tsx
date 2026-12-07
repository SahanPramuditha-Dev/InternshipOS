import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  Clock3,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  LayoutDashboard,
  ListTodo,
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
import { appNavigation, isAppNavigationActive } from "../../app/navigation";
import { PageHeader } from "../../app/PageHeader";
import { useConfirm } from "../../app/ConfirmProvider";
import { useModalFocus } from "../../app/useModalFocus";
import {
  enqueueOfflineMutation,
  countOfflineMutations,
  readOfflineMutations,
  removeOfflineMutationPayload,
  type OfflineMutationScope
} from "../../lib/offlineMutationQueue";
import { AppSelect } from "../../app/AppSelect";
import { TasksWorkspace } from "./TasksWorkspace";
import { CalendarWorkspace } from "./CalendarWorkspace";
import { GoalsWorkspace, type GoalInput } from "./GoalsWorkspace";
import { SkillsLearningWorkspace } from "./SkillsLearningWorkspace";
import { useTheme } from "../../app/theme/ThemeProvider";
import { getFirebaseClient } from "../../lib/firebase/client";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { useAuth } from "../auth/AuthProvider";
import { getUserProfile } from "../auth/profile";
import { listInternships, listScheduleSnapshots, transitionInternship, type Internship } from "../internship/internshipService";
import { NotificationBell } from "../notifications/NotificationBell";
import type { TaskTrendDatum } from "./DashboardCharts";
import { getDashboardInsights } from "./dashboardInsights";
import { buildCumulativeHoursData, getDashboardDateRange, getScheduledWorkdayProgress, resolveScheduledDayType, startOfWeek, type CumulativeHoursDatum, type DashboardPeriod, type ScheduleSnapshot } from "./dashboardCalculations";
import { listInternshipWorkspaceCalendarRecords, type ScheduleException } from "../workspace/internshipWorkspaceService";
import {
  createDashboardGoal,
  createDashboardEvent,
  createDashboardSkill,
  createSupervisorFeedback,
  getDailyFocus,
  getLatestSupervisorFeedback,
  getWeeklyReview,
  listDashboardGoalPage,
  listDashboardEvents,
  listDashboardGoals,
  listDashboardSkills,
  saveDailyFocus,
  saveWeeklyReview,
  updateDashboardGoal,
  type DashboardGoal,
  type DashboardEvent,
  type DashboardSkill,
  type DailyFocus,
  type SupervisorFeedback,
  type WeeklyReview
} from "./dashboardService";
import {
  createActivity,
  correctAttendanceSession,
  createManualAttendanceSession,
  createTask,
  deleteActivity as removeActivity,
  deleteDailyLog,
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
  listDailyLogHistoryPage,
  listTaskPage,
  listTasks,
  localDateTimeToInstant,
  recordAttendanceDay,
  restoreActivity,
  restoreDailyLog,
  saveDailyLog,
  startAttendanceBreak,
  startAttendanceSession,
  updateActivity as updateActivityRecord,
  updateTaskStatus,
  updateTaskPriority,
  updateTask,
  setTaskArchived,
  deleteTask as removeTaskRecord,
  restoreTask,
  getTaskById,
  type Activity,
  type ActivityCategory,
  type ActivityInput,
  type AttendanceDay,
  type AttendanceDayType,
  type AttendanceSession,
  type DailyLog,
  type DailyLogHistoryPage,
  type TaskInput,
  type TaskPriority,
  type TaskSource,
  type TaskStatus,
  type Task
} from "./productivityService";
type Section = "dashboard" | "journal" | "tasks" | "attendance" | "calendar" | "skills" | "goals";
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
  { id: "goals", label: "Goals & Milestones", Icon: Target },
  { id: "calendar", label: "Calendar", Icon: CalendarDays },
  { id: "skills", label: "Skills & Learning", Icon: GraduationCap },
  { id: "attendance", label: "Attendance", Icon: Clock3 }
];

const dashboardPeriodOptions: Array<{ value: DashboardPeriod; label: string }> = [
  { value: "thisWeek", label: "This week" },
  { value: "lastWeek", label: "Last week" },
  { value: "thisMonth", label: "This month" },
  { value: "lastMonth", label: "Last month" },
  { value: "custom", label: "Custom" }
];

export function ProductivityPage({ sectionOverride }: { sectionOverride: Section }) {
  const section = sectionOverride;
  const { pathname } = useLocation();
  const { user, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window !== "undefined" && window.localStorage.getItem("internshipos:sidebar-collapsed") === "true"
  );
  const [actionError, setActionError] = useState("");
  const [taskUndoIds, setTaskUndoIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [offlineMutationCount, setOfflineMutationCount] = useState(0);
  const [quickEntryOpen, setQuickEntryOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [dashboardPeriod, setDashboardPeriod] = useState<DashboardPeriod>("thisWeek");
  const [customRange, setCustomRange] = useState({ start: "", end: "" });
  const [customRangeDraft, setCustomRangeDraft] = useState({ start: "", end: "" });
  const [customRangeOpen, setCustomRangeOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const profileMenuTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    window.localStorage.setItem("internshipos:sidebar-collapsed", String(sidebarCollapsed));
  }, [sidebarCollapsed]);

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
  const offlineMutationScope: OfflineMutationScope | null = user && internship
    ? { userId: user.uid, internshipId: internship.id }
    : null;

  useEffect(() => {
    if (!offlineMutationScope) {
      setOfflineMutationCount(0);
      return;
    }
    const updateCount = () => setOfflineMutationCount(countOfflineMutations(offlineMutationScope));
    window.addEventListener("storage", updateCount);
    const interval = window.setInterval(updateCount, 2000);
    updateCount();
    return () => {
      window.removeEventListener("storage", updateCount);
      window.clearInterval(interval);
    };
  }, [offlineMutationScope?.userId, offlineMutationScope?.internshipId]);

  const scheduleSnapshotsQuery = useQuery({
    queryKey: ["internship-schedule-snapshots", user?.uid, contextInternship?.id],
    enabled: Boolean(user && contextInternship),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user || !contextInternship) return [];
      return listScheduleSnapshots(await client.getFirestore(), user.uid, contextInternship.id);
    }
  });

  useEffect(() => {
    if (!user || !internship) return;
    const flushMutations = async () => {
      if (!navigator.onLine) return;
      const scope = { userId: user.uid, internshipId: internship.id };
      const queued = readOfflineMutations(scope);
      if (!queued.length) return;
      const firestore = await getFirestore();
      for (const mutation of queued) {
        try {
          if (mutation.kind === "taskStatus") {
            const payload = mutation.payload as { taskId: string; status: TaskStatus };
            await updateTaskStatus(firestore, user.uid, internship.id, payload.taskId, payload.status);
          } else if (mutation.kind === "taskUpdate") {
            const payload = mutation.payload as { taskId: string; input: TaskInput };
            await updateTask(firestore, user.uid, internship.id, payload.taskId, payload.input);
          } else if (mutation.kind === "attendanceToggle") {
            const payload = mutation.payload as { businessDate: string; timezone: string };
            const sessions = await listAttendanceSessions(firestore, user.uid, internship.id, payload.businessDate);
            const activeSession = sessions.find((session) => session.checkOutAt === null);
            if (activeSession) {
              await endAttendanceSession(firestore, user.uid, internship.id, payload.businessDate, activeSession.id);
            } else {
              await startAttendanceSession(firestore, user.uid, internship.id, payload.businessDate, payload.timezone);
            }
          } else if (mutation.kind === "attendanceBreak") {
            const payload = mutation.payload as { businessDate: string; sessionId: string; activeBreakId: string | null };
            if (payload.activeBreakId) {
              await endAttendanceBreak(
                firestore,
                user.uid,
                internship.id,
                payload.businessDate,
                payload.sessionId,
                payload.activeBreakId
              );
            } else {
              await startAttendanceBreak(
                firestore,
                user.uid,
                internship.id,
                payload.businessDate,
                payload.sessionId
              );
            }
          } else {
            continue;
          }
          removeOfflineMutationPayload(mutation.kind, mutation.payload, scope);
        } catch {
          // Keep this mutation queued for a later retry.
        }
      }
      setOfflineMutationCount(countOfflineMutations(scope));
      await invalidateProductivity();
    };
    window.addEventListener("online", flushMutations);
    if (navigator.onLine) void flushMutations();
    return () => window.removeEventListener("online", flushMutations);
  }, [internship, user, invalidateProductivity]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !profileMenuRef.current?.contains(event.target)) {
        setProfileMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setProfileMenuOpen(false);
      profileMenuTriggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    const updateScrollControl = () => setShowBackToTop(window.scrollY > 520);
    updateScrollControl();
    window.addEventListener("scroll", updateScrollControl, { passive: true });
    return () => window.removeEventListener("scroll", updateScrollControl);
  }, []);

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
  const [historyRange, setHistoryRange] = useState(() => ({ start: shiftDate(today, -89), end: today }));
  const [historySearch, setHistorySearch] = useState("");
  const [historyView, setHistoryView] = useState<"timeline" | "list" | "calendar">("timeline");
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
      const [activities, separateHeatmapActivities, logs, tasks, attendanceDays, separateTodayLog, separateTodayAttendanceDays, scheduleExceptions] = await Promise.all([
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
        periodIncludesToday ? Promise.resolve(null) : listAttendanceDays(firestore, user!.uid, internship!.id, today, today),
        listInternshipWorkspaceCalendarRecords<ScheduleException>(
          firestore,
          user!.uid,
          internship!.id,
          "scheduleExceptions",
          dashboardRange.start,
          dashboardRange.end
        )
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
          ?? null,
        scheduleExceptions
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
      const weekStartDate = shiftDate(journalDate, -6);
      const [log, weekActivities, weekLogs, tasks, deletedActivities] = await Promise.all([
        getDailyLog(firestore, user!.uid, internship!.id, journalDate),
        listActivities(firestore, user!.uid, internship!.id, weekStartDate, journalDate, 200),
        listDailyLogs(firestore, user!.uid, internship!.id, weekStartDate, journalDate),
        listTasks(firestore, user!.uid, internship!.id),
        listDeletedActivities(firestore, user!.uid, internship!.id)
      ]);
      return {
        log,
        activities: weekActivities.filter((activity) => activity.workDate === journalDate),
        weekActivities,
        weekLogs,
        tasks,
        deletedActivities
      };
    }
  });
  const journalLinksQuery = useQuery({
    queryKey: [...baseKey, "journal-links"],
    enabled: enabled && section === "journal",
    queryFn: async () => {
      const firestore = await getFirestore();
      const [skills, goals, events] = await Promise.all([
        listDashboardSkills(firestore, user!.uid, internship!.id),
        listDashboardGoals(firestore, user!.uid, internship!.id),
        listDashboardEvents(firestore, user!.uid, internship!.id, shiftDate(today, -365), shiftDate(today, 365))
      ]);
      return { skills, goals, events };
    }
  });
  const journalHistoryQuery = useInfiniteQuery({
    queryKey: [...baseKey, "journal-history", historyRange.start, historyRange.end],
    enabled: enabled && section === "journal" && isDateOnly(historyRange.start) && isDateOnly(historyRange.end) && historyRange.start <= historyRange.end,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const firestore = await getFirestore();
      return listDailyLogHistoryPage(firestore, user!.uid, internship!.id, historyRange.start, historyRange.end, pageParam);
    },
    placeholderData: keepPreviousData,
    getNextPageParam: (lastPage: DailyLogHistoryPage) => lastPage.nextCursor
  });
  const tasksQuery = useInfiniteQuery({
    queryKey: [...baseKey, "tasks"],
    enabled: enabled && section === "tasks",
    initialPageParam: null as QueryDocumentSnapshot | null,
    queryFn: async ({ pageParam }) => {
      const firestore = await getFirestore();
      const [tasks, activities] = await Promise.all([
        listTaskPage(firestore, user!.uid, internship!.id, pageParam),
        pageParam
          ? Promise.resolve(null)
          : listActivities(firestore, user!.uid, internship!.id, weekStart, today)
      ]);
      return { ...tasks, activities };
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor
  });
  const taskLinksQuery = useQuery({
    queryKey: ["productivity-task-links", user?.uid, internship?.id],
    enabled: enabled && section === "tasks",
    queryFn: async () => {
      const firestore = await getFirestore();
      const [goals, skills] = await Promise.all([
        listDashboardGoals(firestore, user!.uid, internship!.id),
        listDashboardSkills(firestore, user!.uid, internship!.id)
      ]);
      return { goals, skills };
    }
  });
  const goalsQuery = useInfiniteQuery({
    queryKey: [...baseKey, "goals"],
    enabled: enabled && section === "goals",
    initialPageParam: null as QueryDocumentSnapshot | null,
    queryFn: async ({ pageParam }) => {
      const firestore = await getFirestore();
      return listDashboardGoalPage(firestore, user!.uid, internship!.id, pageParam);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor
  });
  const attendanceQuery = useQuery({
    queryKey: [...baseKey, "attendance", monthStart, today],
    enabled: enabled && section === "attendance",
    queryFn: async () => {
      const firestore = await getFirestore();
      const [days, sessions, exceptions] = await Promise.all([
        listAttendanceDays(firestore, user!.uid, internship!.id, monthStart, today),
        listAttendanceSessions(firestore, user!.uid, internship!.id, today),
        listInternshipWorkspaceCalendarRecords<ScheduleException>(
          firestore,
          user!.uid,
          internship!.id,
          "scheduleExceptions",
          monthStart,
          today
        )
      ]);
      return { days, sessions, exceptions };
    }
  });

  const activeQuery = section === "dashboard" ? dashboardQuery
    : section === "journal" ? journalQuery
      : section === "tasks" ? tasksQuery
        : section === "goals" ? goalsQuery : attendanceQuery;
  const loadError = profileQuery.error ?? internshipsQuery.error ?? activeQuery.error
    ?? (section === "journal" ? journalLinksQuery.error ?? journalHistoryQuery.error : null);
  const isLoading = profileQuery.isLoading || internshipsQuery.isLoading || (enabled && activeQuery.isLoading)
    || (section === "journal" && (
      journalLinksQuery.isLoading
      || (journalHistoryQuery.isLoading && journalHistoryQuery.fetchStatus !== "idle")
    ));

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

  async function invalidateGoals() {
    if (!user || !internship) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [...baseKey] }),
      queryClient.invalidateQueries({ queryKey: ["productivity-task-links", user.uid, internship.id] }),
      queryClient.invalidateQueries({ queryKey: ["calendar", user.uid, internship.id] })
    ]);
  }

  async function saveJournalEntry(input: DailyLog): Promise<number> {
    if (!user || !internship) throw new Error("Your session is no longer available.");
    setSaving(true);
    setActionError("");
    try {
      const firestore = await getFirestore();
      const revision = await saveDailyLog(firestore, user.uid, internship.id, input);
      queryClient.setQueryData(
        [...baseKey, "journal", input.businessDate],
        (current: typeof journalQuery.data) => current
          ? { ...current, log: { ...input, revision } }
          : current
      );
      await invalidateProductivity();
      return revision;
    } catch (reason) {
      const message = readableError(reason, "The journal entry could not be saved.");
      setActionError(message);
      throw new Error(message, { cause: reason });
    } finally {
      setSaving(false);
    }
  }

  async function deleteJournalEntry(revision: number): Promise<void> {
    if (!user || !internship) throw new Error("Your session is no longer available.");
    await deleteDailyLog(await getFirestore(), user.uid, internship.id, journalDate, revision);
    await invalidateProductivity();
  }

  async function restoreJournalEntry(businessDate: string): Promise<void> {
    if (!user || !internship) throw new Error("Your session is no longer available.");
    await restoreDailyLog(await getFirestore(), user.uid, internship.id, businessDate);
    await invalidateProductivity();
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
      const activityTimezone = String(formData.get("activityTimezone") ?? timezone);
      const startTime = String(formData.get("startTime") ?? "");
      const endTime = String(formData.get("endTime") ?? "");
      const startAt = localDateTimeToInstant(activityDate, startTime, activityTimezone);
      const endDate = formData.get("overnight") === "on" ? shiftDate(activityDate, 1) : activityDate;
      const endAt = localDateTimeToInstant(endDate, endTime, activityTimezone);
      const category = String(formData.get("category") ?? "");
      if (!isActivityCategory(category)) throw new Error("Choose a valid activity category.");
      const taskId = String(formData.get("taskId") ?? "");
      const input: ActivityInput = {
        workDate: activityDate,
        timezone: activityTimezone,
        title: String(formData.get("title") ?? ""),
        category,
        description: String(formData.get("description") ?? ""),
        startAt,
        endAt,
        taskId: taskId || null,
        unplanned: formData.get("unplanned") === "on"
      };
      const activityId = String(formData.get("activityId") ?? "");
      if (activityId) {
        const expectedRevision = Number(formData.get("expectedRevision"));
        if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
          throw new Error("Refresh this activity before saving your edits.");
        }
        await updateActivityRecord(await getFirestore(), user.uid, internship.id, activityId, input, expectedRevision);
      } else {
        await createActivity(await getFirestore(), user.uid, internship.id, input);
      }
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

  async function saveTaskDetails(taskId: string | null, input: TaskInput): Promise<boolean> {
    if (!user || !internship) return false;
    setSaving(true);
    setActionError("");
    try {
      const firestore = await getFirestore();
      if (taskId) await updateTask(firestore, user.uid, internship.id, taskId, input);
      else await createTask(firestore, user.uid, internship.id, input);
      await invalidateProductivity();
      return true;
    } catch (reason) {
      if (taskId) {
        enqueueOfflineMutation("taskUpdate", { taskId, input }, { userId: user.uid, internshipId: internship.id });
      }
      setActionError(readableError(reason, "The task could not be saved."));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function changeTaskStatus(taskId: string, status: TaskStatus) {
    if (!user || !internship) return;
    setSaving(true);
    setActionError("");
    try {
      await updateTaskStatus(await getFirestore(), user.uid, internship.id, taskId, status, status === "done" ? today : undefined);
      if (status === "done" && dashboardContextQuery.data?.focus.taskIds.includes(taskId)) {
        const currentFocus = dashboardContextQuery.data.focus;
        await saveDailyFocus(await getFirestore(), user.uid, internship.id, {
          ...currentFocus,
          taskIds: currentFocus.taskIds.filter((id) => id !== taskId)
        });
      }
      await invalidateProductivity();
    } catch (reason) {
      enqueueOfflineMutation("taskStatus", { taskId, status }, { userId: user.uid, internshipId: internship.id });
      setActionError(readableError(reason, "The task status could not be changed."));
    } finally {
      setSaving(false);
    }
  }

  async function changeTaskPriority(taskId: string, priority: TaskPriority) {
    if (!user || !internship) return;
    setSaving(true);
    setActionError("");
    try {
      await updateTaskPriority(await getFirestore(), user.uid, internship.id, taskId, priority);
      await invalidateProductivity();
    } catch (reason) {
      setActionError(readableError(reason, "The task priority could not be changed."));
    } finally {
      setSaving(false);
    }
  }

  async function toggleTaskSubtask(taskId: string, subtaskId: string, completed: boolean): Promise<boolean> {
    const task = tasksQuery.data?.pages.flatMap((page) => page.items).find((item) => item.id === taskId);
    if (!task) return false;
    return saveTaskDetails(taskId, {
      title: task.title,
      description: task.description,
      category: task.category,
      priority: task.priority,
      startDate: task.startDate,
      dueDate: task.dueDate,
      source: task.source,
      assigner: task.assigner,
      instructions: task.instructions,
      expectedOutcome: task.expectedOutcome,
      estimatedMinutes: task.estimatedMinutes,
      tags: task.tags,
      subtasks: task.subtasks.map((subtask) => subtask.id === subtaskId ? { ...subtask, completed } : subtask),
      blockerIds: task.blockerIds,
      evidenceLinks: task.evidenceLinks,
      notes: task.notes,
      goalIds: task.goalIds,
      skillIds: task.skillIds
    });
  }

  async function changeTaskArchive(taskId: string, archived: boolean) {
    if (!user || !internship) return;
    setSaving(true);
    setActionError("");
    try {
      await setTaskArchived(await getFirestore(), user.uid, internship.id, taskId, archived);
      await invalidateProductivity();
    } catch (reason) {
      setActionError(readableError(reason, "The task archive state could not be changed."));
    } finally {
      setSaving(false);
    }
  }

  async function removeTask(taskId: string): Promise<boolean> {
    if (!user || !internship) return false;
    setSaving(true);
    setActionError("");
    try {
      await removeTaskRecord(await getFirestore(), user.uid, internship.id, taskId);
      setTaskUndoIds([taskId]);
      await invalidateProductivity();
      return true;
    } catch (reason) {
      setActionError(readableError(reason, "The task could not be deleted."));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function restoreDeletedTasks() {
    if (!user || !internship || taskUndoIds.length === 0) return;
    setSaving(true);
    setActionError("");
    try {
      for (const taskId of taskUndoIds) {
        await restoreTask(await getFirestore(), user.uid, internship.id, taskId);
      }
      setTaskUndoIds([]);
      await invalidateProductivity();
    } catch (reason) {
      setActionError(readableError(reason, "The deleted task could not be restored."));
    } finally {
      setSaving(false);
    }
  }

  async function bulkTaskAction(
    taskIds: string[],
    action: (taskId: string) => Promise<void>,
    fallback: string,
    undoAfterDelete = false
  ) {
    if (!user || !internship || taskIds.length === 0) return;
    setSaving(true);
    setActionError("");
    let completed = 0;
    try {
      for (const taskId of taskIds) {
        await action(taskId);
        completed += 1;
        if (undoAfterDelete) setTaskUndoIds((current) => [...new Set([...current, taskId])]);
      }
      await invalidateProductivity();
    } catch (reason) {
      setActionError(completed
        ? `${completed} task${completed === 1 ? "" : "s"} were updated before an error: ${readableError(reason, fallback)}`
        : readableError(reason, fallback));
      await invalidateProductivity();
    } finally {
      setSaving(false);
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

  async function saveGoal(goal: GoalInput): Promise<boolean> {
    if (!user || !internship) return false;
    setSaving(true);
    setActionError("");
    try {
      const firestore = await getFirestore();
      if ("id" in goal) {
        await updateDashboardGoal(firestore, user.uid, internship.id, goal);
      } else {
        await createDashboardGoal(firestore, user.uid, internship.id, goal);
      }
      await invalidateGoals();
      return true;
    } catch (reason) {
      setActionError(readableError(reason, "The goal could not be saved."));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function linkTaskToGoal(taskId: string, goalId: string, linked: boolean): Promise<boolean> {
    if (!user || !internship) return false;
    setSaving(true);
    setActionError("");
    try {
      const firestore = await getFirestore();
      const task = await getTaskById(firestore, user.uid, internship.id, taskId);
      if (!task) throw new Error("The selected task no longer exists.");
      const goalIds = linked
        ? [...new Set([...task.goalIds, goalId])]
        : task.goalIds.filter((id) => id !== goalId);
      await updateTask(firestore, user.uid, internship.id, taskId, {
        title: task.title,
        description: task.description,
        category: task.category,
        priority: task.priority,
        startDate: task.startDate,
        dueDate: task.dueDate,
        source: task.source,
        assigner: task.assigner,
        instructions: task.instructions,
        expectedOutcome: task.expectedOutcome,
        estimatedMinutes: task.estimatedMinutes,
        tags: task.tags,
        subtasks: task.subtasks,
        blockerIds: task.blockerIds,
        evidenceLinks: task.evidenceLinks,
        notes: task.notes,
        goalIds,
        skillIds: task.skillIds
      });
      await invalidateProductivity();
      return true;
    } catch (reason) {
      setActionError(readableError(reason, "The task could not be linked to this goal."));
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
        category: "Career development",
        priority: "medium",
        startDate: today,
        targetDate: String(formData.get("targetDate") ?? "") || null,
        completedAt: null,
        status: "in_progress",
        successCriteria: [],
        expectedOutcome: "",
        skillIds: [],
        internshipObjectiveIds: [],
        projectId: null,
        notes: "",
        resources: [],
        milestones: milestoneTitle ? [{
          id: "",
          title: milestoneTitle,
          description: "",
          targetDate: milestoneDate || null,
          status: "not_started",
          completed: false,
          completedAt: null,
          taskIds: [],
          skillIds: [],
          evidenceIds: [],
          notes: "",
          order: 0,
          revision: 1
        }] : []
      });
      await invalidateGoals();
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
          ? {
            ...item,
            completed: !item.completed,
            status: item.completed ? "in_progress" : "completed",
            completedAt: item.completed ? null : today
          }
          : item)
      });
      await invalidateGoals();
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
    const scheduledDayType = resolveScheduledDayType(
      today,
      { scheduledWeekdays: internship.scheduledWeekdays },
      scheduleSnapshotsQuery.data ?? [],
      attendanceQuery.data?.exceptions ?? []
    );
    const savedDay = attendanceQuery.data?.days.find((day) => day.businessDate === today);
    const effectiveDayType = savedDay?.dayType ?? scheduledDayType;
    if (!savedDay && effectiveDayType !== "work") {
      setActionError("This is a non-working day according to your schedule. Save a day record instead of checking in.");
      return;
    }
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
      enqueueOfflineMutation("attendanceToggle", { businessDate: today, timezone }, { userId: user.uid, internshipId: internship.id });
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
      enqueueOfflineMutation(
        "attendanceBreak",
        { businessDate: today, timezone, sessionId, activeBreakId },
        { userId: user.uid, internshipId: internship.id }
      );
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
        expectedRevision: attendanceQuery.data?.days.find((day) => day.businessDate === today)?.revision ?? 0,
        dayType,
        leaveType: String(formData.get("leaveType") ?? ""),
        note: String(formData.get("note") ?? ""),
        reason: String(formData.get("reason") ?? ""),
        overtimeStatus: String(formData.get("overtimeStatus") ?? "none") as AttendanceDay["overtimeStatus"],
        overtimeMinutes: Number(formData.get("overtimeMinutes") || 0),
        leaveStatus: String(formData.get("leaveStatus") ?? "none") as AttendanceDay["leaveStatus"],
        compensationStatus: String(formData.get("compensationStatus") ?? "none") as AttendanceDay["compensationStatus"]
      });
      await invalidateProductivity();
    } catch (reason) {
      setActionError(readableError(reason, "The attendance day could not be saved."));
    } finally {
      setSaving(false);
    }
  }

  async function addManualAttendance(
    checkInTime: string,
    checkOutTime: string,
    reason: string
  ) {
    if (!user || !internship) return;
    setSaving(true);
    setActionError("");
    try {
      await createManualAttendanceSession(
        await getFirestore(),
        user.uid,
        internship.id,
        today,
        timezone,
        checkInTime,
        checkOutTime,
        reason
      );
      await invalidateProductivity();
    } catch (reasonError) {
      setActionError(readableError(reasonError, "The missing attendance session could not be added."));
    } finally {
      setSaving(false);
    }
  }

  async function correctAttendance(
    sessionId: string,
    checkInTime: string,
    checkOutTime: string,
    reason: string
  ) {
    if (!user || !internship) return;
    setSaving(true);
    setActionError("");
    try {
      await correctAttendanceSession(
        await getFirestore(),
        user.uid,
        internship.id,
        today,
        sessionId,
        timezone,
        checkInTime,
        checkOutTime,
        reason
      );
      await invalidateProductivity();
    } catch (reasonError) {
      setActionError(readableError(reasonError, "The attendance correction could not be saved."));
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
        <aside className={`app-sidebar relative sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 lg:flex ${sidebarCollapsed ? "w-[72px]" : "w-64"}`}>
          <div className={`app-sidebar__brand-row flex min-h-16 items-center border-b border-slate-200 ${sidebarCollapsed ? "is-collapsed" : "justify-between px-3"}`}>
            {!sidebarCollapsed && <Link to="/dashboard" className="flex min-w-0 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600" aria-label="InternshipOS home">
              <img className="size-9 shrink-0 rounded-xl" src="/internshipos-mark.svg" alt="" aria-hidden="true" />
              <span className="truncate font-display text-sm font-bold tracking-tight">Internship<span className="font-medium text-slate-500">OS</span></span>
            </Link>}
            <button
              className="sidebar-collapse-toggle grid size-9 shrink-0 place-items-center rounded-lg border border-transparent text-slate-600 transition-[background,color,border,box-shadow,transform] duration-200 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              type="button"
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!sidebarCollapsed}
              aria-controls="productivity-sidebar"
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            >
              {sidebarCollapsed ? <ChevronRight size={15} strokeWidth={2} aria-hidden="true" /> : <ChevronLeft size={15} strokeWidth={2} aria-hidden="true" />}
            </button>
          </div>
          {!sidebarCollapsed && <p className="px-5 pt-5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Workspace</p>}
          <nav id="productivity-sidebar" className="app-sidebar__navigation grid gap-1 p-3" aria-label="Primary navigation">
            {appNavigation.map(({ to, label, Icon }) => {
              const isCurrent = isAppNavigationActive(pathname, to);
              return (
                <Link
                  key={to}
                  to={to}
                  title={sidebarCollapsed ? label : undefined}
                  className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm ${isCurrent ? "bg-blue-50 font-semibold text-blue-800" : "font-medium text-slate-600 hover:bg-slate-50"} ${sidebarCollapsed ? "justify-center px-0" : ""}`}
                  aria-label={label}
                  aria-current={isCurrent ? "page" : undefined}
                >
                  <Icon size={17} aria-hidden="true" />{!sidebarCollapsed && <span>{label}</span>}
                </Link>
              );
            })}
          </nav>
          <div className={`sidebar-internship-context mt-auto border-t border-slate-200 p-4 ${sidebarCollapsed ? "sr-only" : ""}`}>
            <p className="sidebar-internship-context__eyebrow">
              {contextInternship?.status === "active" ? "Active internship"
                : contextInternship?.status === "notStarted" ? "Upcoming internship"
                  : contextInternship ? "Previous internship" : "Internship context"}
            </p>
            {contextInternship ? (
              <>
                <p className="sidebar-internship-context__position">{contextInternship.position}</p>
                <p className="sidebar-internship-context__company">{contextInternship.company}</p>
              </>
            ) : (
              <p className="sidebar-internship-context__empty">No internship added yet</p>
            )}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="app-topbar sticky top-0 z-20 border-b border-slate-200 bg-white">
            <div className="app-frame-inner flex min-h-16 items-center justify-between gap-3 px-5 sm:px-8 lg:px-8">
              <div className="flex min-w-0 items-center gap-2">
                <Link to="/internships" className="rounded-md text-slate-600 hover:text-navy lg:hidden" aria-label="Back to my internship">
                  <ArrowLeft size={18} aria-hidden="true" />
                </Link>
              </div>
              <div className="flex items-center gap-2">
                {user && <NotificationBell userId={user.uid} />}
                <ThemeControl />
                {user && (
                  <div className="profile-menu" ref={profileMenuRef}>
                    <button
                      ref={profileMenuTriggerRef}
                      className="profile-menu__trigger"
                      type="button"
                      aria-label={profileMenuOpen ? "Close profile menu" : "Open profile menu"}
                      aria-expanded={profileMenuOpen}
                      aria-controls={profileMenuOpen ? "productivity-profile-menu" : undefined}
                      onClick={() => setProfileMenuOpen((open) => !open)}
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-blue-50 text-sm font-semibold text-blue-800" aria-hidden="true">
                        {(profile?.displayName || user.email || "U").slice(0, 1).toUpperCase()}
                      </span>
                    </button>
                    {profileMenuOpen && (
                      <div id="productivity-profile-menu" className="profile-menu-content" aria-label="Account options">
                        <div className="profile-menu-content__identity">
                          <span>{profile?.displayName || "Your account"}</span>
                          <p>{user.email}</p>
                        </div>
                        <Link to="/settings" onClick={() => setProfileMenuOpen(false)}>Settings</Link>
                        <Link to="/internships" onClick={() => setProfileMenuOpen(false)}>Profile &amp; internship</Link>
                        <Link to="/settings/notifications" onClick={() => setProfileMenuOpen(false)}>Notification settings</Link>
                        <button
                          className="profile-menu-content__sign-out"
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            void handleSignOut();
                          }}
                        >
                          <LogOut size={14} aria-hidden="true" /> Sign out
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </header>

          <main
            id="main-content"
            className={`app-main w-full flex-1 px-5 py-8 ${section === "dashboard" && dashboardQuery.data?.todayLog ? "pb-40" : "pb-32"} sm:px-8 sm:py-12 lg:px-8 lg:pb-8`}
          >
            {isLoading ? (
              <div className="grid gap-4" role="status" aria-label="Loading productivity workspace">
                <div className="loading-skeleton h-8 w-64 rounded" />
                <div className="loading-skeleton h-32 rounded-xl" />
                <div className="loading-skeleton h-52 rounded-xl" />
              </div>
            ) : loadError ? (
              <ErrorPanel
                message={readableError(loadError, "Your productivity data could not be loaded.")}
                onRetry={() => {
                  if (section === "journal") {
                    void Promise.all([journalQuery.refetch(), journalLinksQuery.refetch(), journalHistoryQuery.refetch()]);
                  } else {
                    void activeQuery.refetch();
                  }
                }}
              />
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
                {offlineMutationCount > 0 && <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">{offlineMutationCount} offline change{offlineMutationCount === 1 ? "" : "s"} queued. Keep this device connected while changes synchronize.</p>}
                {actionError && section !== "tasks" && section !== "goals" && <p className="mt-5 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-900" role="alert">{actionError}</p>}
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
                    customRangeDraft={customRangeDraft}
                    customRangeOpen={customRangeOpen}
                    onPeriodChange={(period) => {
                      if (period === "custom") {
                        setCustomRangeDraft(customRange.start && customRange.end ? customRange : dashboardRange);
                        setCustomRangeOpen((open) => !open);
                        return;
                      }
                      setCustomRangeOpen(false);
                      setDashboardPeriod(period);
                    }}
                    onCustomRangeDraftChange={(range) => setCustomRangeDraft(range)}
                    onCustomRangeApply={() => {
                      setCustomRange(customRangeDraft);
                      setDashboardPeriod("custom");
                      setCustomRangeOpen(false);
                    }}
                    onCustomRangeCancel={() => setCustomRangeOpen(false)}
                    internship={internship}
                    scheduleSnapshots={scheduleSnapshotsQuery.data ?? []}
                    scheduleExceptions={dashboardQuery.data.scheduleExceptions}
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
                    onEventCreate={(event) => createDashboardEventForm(event)}
                    onFeedbackCreate={(event) => createFeedbackForm(event)}
                  />
                )}
                {section === "journal" && journalQuery.data && (
                  <JournalContent
                    key={`${user!.uid}:${internship.id}:${journalDate}`}
                    userId={user!.uid}
                    internshipId={internship.id}
                    today={journalDate}
                    recoveryKey={`internshipos.journal.${user!.uid}.${internship.id}.${journalDate}`}
                    timezone={timezone}
                    log={journalQuery.data.log}
                    activities={journalQuery.data.activities}
                    weekActivities={journalQuery.data.weekActivities}
                    weekLogs={journalQuery.data.weekLogs}
                    deletedActivities={journalQuery.data.deletedActivities}
                    tasks={journalQuery.data.tasks}
                    skills={journalLinksQuery.data?.skills ?? []}
                    goals={journalLinksQuery.data?.goals ?? []}
                    events={journalLinksQuery.data?.events ?? []}
                    saving={saving}
                    onSaveLog={saveJournalEntry}
                    onDeleteLog={deleteJournalEntry}
                    onRestoreLog={restoreJournalEntry}
                    onDateChange={(date) => {
                      const next = new URLSearchParams(searchParams);
                      next.set("date", date);
                      setSearchParams(next);
                    }}
                    history={journalHistoryQuery.data?.pages.flatMap((page) => page.items) ?? []}
                    historySearch={historySearch}
                    onHistorySearchChange={setHistorySearch}
                    historyRange={historyRange}
                    onHistoryRangeChange={setHistoryRange}
                    historyView={historyView}
                    onHistoryViewChange={setHistoryView}
                    historyLoading={journalHistoryQuery.isFetching}
                    historyHasNextPage={journalHistoryQuery.hasNextPage}
                    onHistoryNextPage={() => void journalHistoryQuery.fetchNextPage()}
                    onSaveActivity={(event) => addActivity(event)}
                    onDeleteActivity={(id) => void deleteActivity(id)}
                    onRestoreActivity={(id) => void restoreDeletedActivity(id)}
                  />
                )}
                {section === "goals" && goalsQuery.data && (
                  <GoalsWorkspace
                    userId={user?.uid ?? ""}
                    internshipId={internship?.id ?? ""}
                    goals={goalsQuery.data.pages.flatMap((page) => page.items)}
                    today={today}
                    saving={saving}
                    error={actionError}
                    hasNextPage={goalsQuery.hasNextPage}
                    loadingMore={goalsQuery.isFetchingNextPage}
                    onSave={saveGoal}
                    onLoadMore={() => void goalsQuery.fetchNextPage()}
                    onLinkTask={linkTaskToGoal}
                  />
                )}
                {section === "tasks" && tasksQuery.data && (
                  <TasksWorkspace
                    userId={user?.uid ?? ""}
                    internshipId={internship?.id ?? ""}
                    tasks={tasksQuery.data.pages.flatMap((page) => page.items)}
                    activities={tasksQuery.data.pages[0]?.activities ?? []}
                    today={today}
                    timezone={timezone}
                    goals={taskLinksQuery.data?.goals ?? []}
                    skills={taskLinksQuery.data?.skills ?? []}
                    linkError={taskLinksQuery.error ? readableError(taskLinksQuery.error, "Related goals and skills could not be loaded.") : ""}
                    onRetryLinks={() => void taskLinksQuery.refetch()}
                    completedOn={parseDateParam(searchParams.get("completedOn"), "")}
                    saving={saving}
                    hasNextPage={tasksQuery.hasNextPage}
                    loadingMore={tasksQuery.isFetchingNextPage}
                    error={actionError}
                    onLoadMore={() => void tasksQuery.fetchNextPage()}
                    onSave={saveTaskDetails}
                    onStatusChange={(id, status) => void changeTaskStatus(id, status)}
                    onPriorityChange={(id, priority) => void changeTaskPriority(id, priority)}
                    onToggleSubtask={(id, subtaskId, completed) => toggleTaskSubtask(id, subtaskId, completed)}
                    onArchive={(id, archived) => void changeTaskArchive(id, archived)}
                    onDelete={(id) => removeTask(id)}
                    onBulkStatusChange={(ids, status) => void bulkTaskAction(
                      ids,
                      async (id) => updateTaskStatus(await getFirestore(), user!.uid, internship!.id, id, status),
                      "The selected tasks could not be completed."
                    )}
                    onBulkArchive={(ids, archived) => void bulkTaskAction(
                      ids,
                      async (id) => setTaskArchived(await getFirestore(), user!.uid, internship!.id, id, archived),
                      "The selected tasks could not be archived."
                    )}
                    onBulkDelete={(ids) => void bulkTaskAction(
                      ids,
                      async (id) => removeTaskRecord(await getFirestore(), user!.uid, internship!.id, id),
                      "The selected tasks could not be deleted.",
                      true
                    )}
                    undoCount={taskUndoIds.length}
                    onUndoDelete={() => void restoreDeletedTasks()}
                    onDismissUndo={() => setTaskUndoIds([])}
                    onCompletedOnClear={() => {
                      const next = new URLSearchParams(searchParams);
                      next.delete("completedOn");
                      setSearchParams(next);
                    }}
                  />
                )}
                {section === "calendar" && user && (
                  <CalendarWorkspace
                    userId={user.uid}
                    internship={internship}
                    today={today}
                    timezone={timezone}
                  />
                )}
                {section === "skills" && user && (
                  <SkillsLearningWorkspace
                    userId={user.uid}
                    internship={internship}
                    today={today}
                  />
                )}
                {section === "attendance" && attendanceQuery.data && (
                  <AttendanceContent
                    today={today}
                    timezone={timezone}
                    days={attendanceQuery.data.days}
                    sessions={attendanceQuery.data.sessions}
                    scheduledWeekdays={internship.scheduledWeekdays}
                    scheduleSnapshots={scheduleSnapshotsQuery.data ?? []}
                    exceptions={attendanceQuery.data.exceptions}
                    saving={saving}
                    onToggle={() => void toggleAttendance()}
                    onToggleBreak={(sessionId, activeBreakId) => void toggleAttendanceBreak(sessionId, activeBreakId)}
                    onSaveDay={(event) => void saveAttendanceDay(event)}
                    onCorrectSession={(sessionId, checkInTime, checkOutTime, reason) => void correctAttendance(sessionId, checkInTime, checkOutTime, reason)}
                    onAddManualSession={(checkInTime, checkOutTime, reason) => void addManualAttendance(checkInTime, checkOutTime, reason)}
                  />
                )}
              </>
            )}
          </main>
          {showBackToTop && (
            <button
              type="button"
              className="workspace-back-to-top"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              aria-label="Back to top"
              title="Back to top"
            >
              <ArrowUp size={18} aria-hidden="true" />
            </button>
          )}
          <footer className="app-footer app-frame-inner border-t border-slate-200/80 px-5 py-5 text-[11px] text-slate-500 sm:px-8 lg:px-8">Private records · Activity time, task time, and attendance are separate measures</footer>
        </div>
      </div>
      <MobileBottomNavigation />
      {section === "journal" && !isLoading && !loadError && internship && journalQuery.data && (
        <a
          className="app-mobile-entry-fab bg-accent-action text-accent-contrast hover:bg-accent-action-hover"
          href="#activity-title"
          aria-label="Log activity"
          title="Log activity"
        >
          <Plus size={22} aria-hidden="true" />
        </a>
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
      title: "Your day, in your words.",
      description: "Notice the progress you made, the things you learned, and what you want to carry into tomorrow."
    },
    tasks: {
      eyebrow: "TASKS",
      title: "Your work, made visible.",
      description: "Plan the next step, keep priorities in view, and connect your work to what you’re learning."
    },
    attendance: {
      eyebrow: "ATTENDANCE",
      title: "Record your work sessions.",
      description: "Personal records only—not employer-verified timesheets. Attendance is separate from activity time."
    },
    skills: {
      eyebrow: "SKILLS & LEARNING",
      title: "Make your growth visible.",
      description: "Track what you are learning, assess your progress honestly, and connect it to real work and evidence."
    },
    goals: {
      eyebrow: "GOALS & MILESTONES",
      title: "Make meaningful progress.",
      description: "Define outcomes for your internship, set clear milestones, and track each step as you go."
    },
    calendar: {
      eyebrow: "CALENDAR & SCHEDULE",
      title: "Your internship, in view.",
      description: "See deadlines, workdays, milestones, and personal events together—without duplicating your records."
    }
  };
  const item = content[section];
  return (
    <PageHeader
      eyebrow={item.eyebrow}
      title={item.title}
      description={item.description}
      actions={section === "journal" ? (
        <a className="page-header-action hidden min-h-10 items-center gap-2 rounded-lg bg-accent-action px-3 text-sm font-semibold text-accent-contrast hover:bg-accent-action-hover" href="#activity-title">
          <Plus size={16} aria-hidden="true" />
          <span>Log activity</span>
        </a>
      ) : (
        <span className="page-header-date inline-flex min-h-9 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-xs text-slate-600">
          <CalendarDays size={14} aria-hidden="true" /> {formatDate(today)}
        </span>
      )}
    />
  );
}

function DashboardInternshipSummary({
  internship,
  today,
  elapsedScheduledDays,
  totalScheduledDays,
  scheduledProgressPercent,
  elapsedCalendarDays,
  remainingCalendarDays,
  totalCalendarDays,
  timePercent,
  milestones
}: {
  internship: Internship;
  today: string;
  elapsedScheduledDays: number;
  totalScheduledDays: number;
  scheduledProgressPercent: number;
  elapsedCalendarDays: number;
  remainingCalendarDays: number;
  totalCalendarDays: number;
  timePercent: number;
  milestones: Array<{ id: string; date: string; title: string; completed: boolean }>;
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
          <span>Calendar progress</span><strong>{timePercent}%</strong>
        </div>
        <div
          className="internship-progress-track"
          role="progressbar"
          aria-label="Calendar time elapsed"
          aria-valuenow={timePercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuetext={`${elapsedCalendarDays} of ${totalCalendarDays} calendar days elapsed; ${remainingCalendarDays} remaining`}
        >
          <span style={{ width: `${timePercent}%` }} />
          {milestones.map((milestone) => {
            const position = Math.min(100, Math.max(
              0,
              ((daysBetween(internship.startDate, milestone.date) + 0.5) / totalCalendarDays) * 100
            ));
            return (
              <span
                key={milestone.id}
                className={`internship-progress-marker ${milestone.completed ? "is-complete" : ""}`}
                style={{ left: `${position}%` }}
                title={`${milestone.title} · ${formatDate(milestone.date)}${milestone.completed ? " · Complete" : ""}`}
                aria-hidden="true"
              />
            );
          })}
        </div>
        <div className="internship-summary-dates">
          <span>Started {formatDate(internship.startDate)}</span>
          <span>Ends {formatDate(internship.endDate)}</span>
        </div>
        <p className="internship-summary-calendar-count">
          {elapsedCalendarDays} elapsed · {remainingCalendarDays} calendar days remaining
        </p>
        <div className="internship-summary-schedule">
          <div className="internship-summary-progress-heading">
            <span>Scheduled workdays</span>
            <strong>{elapsedScheduledDays} / {totalScheduledDays}{totalScheduledDays > 0 ? ` · ${scheduledProgressPercent}%` : ""}</strong>
          </div>
          <div
            className="internship-schedule-track"
            role="progressbar"
            aria-label="Scheduled workdays elapsed"
            aria-valuenow={scheduledProgressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuetext={totalScheduledDays > 0
              ? `${elapsedScheduledDays} of ${totalScheduledDays} scheduled workdays elapsed`
              : "No scheduled workdays"}
          >
            <span style={{ width: `${scheduledProgressPercent}%` }} />
          </div>
        </div>
      </div>
      <Link to="/internships" className="internship-summary-link">View internship <ArrowRight size={14} aria-hidden="true" /></Link>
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
      <div className="dashboard-stat__heading"><p>{label}</p><span className="dashboard-stat__icon">{icon}</span></div>
      <strong className="dashboard-stat__value">{value}</strong>
      <small className="dashboard-stat__note">{note}</small>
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
  customRangeDraft,
  customRangeOpen,
  onPeriodChange,
  onCustomRangeDraftChange,
  onCustomRangeApply,
  onCustomRangeCancel,
  internship,
  scheduleSnapshots,
  scheduleExceptions,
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
  customRangeDraft: { start: string; end: string };
  customRangeOpen: boolean;
  onPeriodChange: (period: DashboardPeriod) => void;
  onCustomRangeDraftChange: (range: { start: string; end: string }) => void;
  onCustomRangeApply: () => void;
  onCustomRangeCancel: () => void;
  internship: Internship;
  scheduleSnapshots: ScheduleSnapshot[];
  scheduleExceptions: ScheduleException[];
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
  const customRangePopoverRef = useRef<HTMLDivElement>(null);
  const customRangeTriggerRef = useRef<HTMLButtonElement>(null);
  const quickEntryDialogRef = useRef<HTMLElement | null>(null);
  const { preference, setPreference } = useTheme();
  useModalFocus(quickEntryDialogRef, quickEntryOpen, () => onQuickEntryOpenChange(false));

  useEffect(() => {
    if (!customRangeOpen) return;
    customRangePopoverRef.current?.querySelector<HTMLInputElement>("input[type=date]")?.focus();
    const closeOnOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !customRangePopoverRef.current?.contains(event.target)
        && !customRangeTriggerRef.current?.contains(event.target)) onCustomRangeCancel();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onCustomRangeCancel();
      customRangeTriggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [customRangeOpen]);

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
  const customRangeValid = Boolean(customRangeDraft.start && customRangeDraft.end)
    && customRangeDraft.start <= customRangeDraft.end
    && customRangeDraft.end <= today
    && daysBetween(customRangeDraft.start, customRangeDraft.end) <= 30;
  const startDate = range.start;
  const periodActivities = activities.filter((activity) => activity.workDate >= startDate && activity.workDate <= endDate);
  useEffect(() => setSelectedCategory(null), [startDate, endDate]);
  const minutesByDate = new Map<string, number>();
  for (const activity of periodActivities) {
    const minutes = Math.max(0, (activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000);
    minutesByDate.set(activity.workDate, (minutesByDate.get(activity.workDate) ?? 0) + minutes);
  }
  const activityMinutes = Array.from(minutesByDate.values()).reduce((sum, minutes) => sum + minutes, 0);
  const activeDaysInPeriod = new Set(periodActivities.map((activity) => activity.workDate)).size;

  const scheduledProgress = getScheduledWorkdayProgress(
    internship.startDate,
    internship.endDate,
    today,
    internship.scheduledWeekdays
  );
  const totalScheduledDays = scheduledProgress.total;
  const elapsedScheduledDays = scheduledProgress.elapsed;

  const totalCalendarDays = daysBetween(internship.startDate, internship.endDate) + 1;
  const elapsedCalendarDays = today < internship.startDate
    ? 0
    : Math.min(daysBetween(internship.startDate, today) + 1, totalCalendarDays);
  const remainingCalendarDays = Math.max(0, totalCalendarDays - elapsedCalendarDays);
  const timePercent = totalCalendarDays > 0 ? Math.min(100, Math.round(elapsedCalendarDays / totalCalendarDays * 100)) : 0;
  const scheduledProgressPercent = scheduledProgress.percent;
  const openTasks = tasks.filter((task) => task.status !== "done" && task.status !== "cancelled");
  const completedTasks = tasks.filter((task) => task.status === "done");
  const completedTasksInPeriod = completedTasks.filter((task) => task.completedAt
    && dateInTimezone(task.completedAt.toDate(), timezone) >= startDate
    && dateInTimezone(task.completedAt.toDate(), timezone) <= endDate);
  const overdueTasks = openTasks.filter((task) => task.dueDate && task.dueDate < today).length;
  const highPriorityTasks = openTasks.filter((task) => task.priority === "high" || task.priority === "urgent");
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
    workingHoursPerDay: internship.workingHoursPerDay,
    scheduleSnapshots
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
  const activeGoals = goals.filter((goal) =>
    goal.status === "active" || goal.status === "in_progress" || goal.status === "at_risk"
  );
  const internshipMilestones = goals.flatMap((goal) => goal.milestones.flatMap((milestone) => (
    milestone.targetDate && milestone.targetDate >= internship.startDate && milestone.targetDate <= internship.endDate
      ? [{
          id: `${goal.id}-${milestone.id}`,
          date: milestone.targetDate,
          title: milestone.title,
          completed: milestone.completed
        }]
      : []
  ))).sort((left, right) => left.date.localeCompare(right.date));
  const trackedSkills = skills;
  const todayActivityMinutes = heatmapActivities
    .filter((activity) => activity.workDate === today)
    .reduce((sum, activity) => sum + Math.max(0, (activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000), 0);
  const hasOpenFocusedTask = focus.taskIds.some((taskId) => openTasks.some((task) => task.id === taskId));
  const dashboardInsights = getDashboardInsights({
    overdueTaskCount: overdueTasks,
    hasOpenTasks: openTasks.length > 0,
    hasOpenFocusedTask,
    activityMinutesToday: todayActivityMinutes,
    hasJournalEntryToday: Boolean(todayLog),
    skillCount: trackedSkills.length,
    skillsAvailable: !contextLoading && !contextError
  });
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
    <div className="dashboard-overview grid gap-5">
      <PageHeader
        eyebrow={`Good ${getDayPart(timezone)}, ${name}`}
        title="Internship overview"
        description={`${formatDate(today)} · ${internship.position} at ${internship.company}`}
        actions={
          <div className="dashboard-heading__actions w-full">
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
            <button className="dashboard-primary-action" type="button" onClick={() => onQuickEntryOpenChange(true)}>
              <Plus size={16} aria-hidden="true" />
              Log activity
            </button>
          </div>
        }
      />

      <section className="dashboard-date-filter flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3" aria-label="Dashboard date filter">
        <p className="text-sm font-semibold text-slate-700 sm:text-xs sm:font-medium sm:text-slate-500">
          <span className="sm:hidden">Date range</span>
          <span className="hidden sm:inline">Cards and charts update together</span>
        </p>
        <div className="dashboard-period-picker" role="group" aria-label="Date range">
          {dashboardPeriodOptions.map(({ value, label }) => (
            <button
              key={value}
              ref={value === "custom" ? customRangeTriggerRef : undefined}
              type="button"
              className="dashboard-period-picker__option"
              aria-pressed={period === value || (value === "custom" && customRangeOpen)}
              aria-expanded={value === "custom" ? customRangeOpen : undefined}
              aria-controls={value === "custom" ? "dashboard-custom-range-popover" : undefined}
              onClick={() => onPeriodChange(value)}
            >
              {label}
            </button>
          ))}
        </div>
        {customRangeOpen && (
          <div id="dashboard-custom-range-popover" className="dashboard-custom-range-popover" ref={customRangePopoverRef} aria-label="Choose a custom date range">
            <div className="dashboard-custom-range-popover__heading">
              <div><strong>Choose date range</strong><span>Up to 31 days</span></div>
              <button type="button" aria-label="Close date range picker" onClick={onCustomRangeCancel}>×</button>
            </div>
            <div className="dashboard-custom-range-popover__fields">
              <label>From
                <input type="date" max={today} value={customRangeDraft.start} onChange={(event) => {
                  const start = event.target.value;
                  let end = customRangeDraft.end;
                  if (end && end < start) end = start;
                  if (start && end && end > shiftDate(start, 30)) end = shiftDate(start, 30);
                  onCustomRangeDraftChange({ start, end });
                }} />
              </label>
              <label>To
                <input type="date" min={customRangeDraft.start || undefined} max={customRangeDraft.start ? [today, shiftDate(customRangeDraft.start, 30)].sort()[0] : today} value={customRangeDraft.end} onChange={(event) => onCustomRangeDraftChange({ ...customRangeDraft, end: event.target.value })} />
              </label>
            </div>
            <p className="dashboard-custom-range-popover__hint">Choose a start and end date. The range can’t exceed 31 days.</p>
            {!customRangeValid && customRangeDraft.start && customRangeDraft.end && (
              <p className="dashboard-custom-range-popover__error" role="alert">Choose an end date on or after the start date, within the last 31 days.</p>
            )}
            <div className="dashboard-custom-range-popover__actions">
              <button type="button" onClick={onCustomRangeCancel}>Cancel</button>
              <button type="button" disabled={!customRangeValid} onClick={onCustomRangeApply}>Apply range</button>
            </div>
          </div>
        )}
      </section>

      <nav className="dashboard-section-nav" aria-label="Jump to dashboard section">
        <span>Jump to</span>
        <a href="#dashboard-analytics">Analytics</a>
        <a href="#dashboard-plan">Focus and goals</a>
        <a href="#dashboard-recent">Activity and deadlines</a>
        <a href="#dashboard-reflection">Weekly reflection</a>
      </nav>

      <section className="dashboard-progress-story" aria-label="Progress story">
        <span className="dashboard-progress-story__icon" aria-hidden="true"><Sparkles size={19} /></span>
        <div className="dashboard-progress-story__copy">
          <p>YOUR PROGRESS · {formatRangeLabel(startDate, endDate)}</p>
          <h2>{activityMinutes > 0 ? "Your work is adding up." : completedTasksInPeriod.length > 0 ? "You’re moving tasks forward." : "Start with one small update."}</h2>
          <span>{activityMinutes > 0
            ? `${formatDuration(activityMinutes)} logged across ${activeDaysInPeriod} ${activeDaysInPeriod === 1 ? "day" : "days"}, with ${completedTasksInPeriod.length} ${completedTasksInPeriod.length === 1 ? "task" : "tasks"} completed.`
            : completedTasksInPeriod.length > 0
              ? `${completedTasksInPeriod.length} ${completedTasksInPeriod.length === 1 ? "task has" : "tasks have"} been completed. Add an activity to capture the work behind that progress.`
              : "Log a work session or journal entry to begin building a record of your internship."}</span>
        </div>
        {activityMinutes > 0
          ? <Link className="dashboard-progress-story__action" to="/journal">Review your progress <ArrowRight size={14} aria-hidden="true" /></Link>
          : <button className="dashboard-progress-story__action" type="button" onClick={() => onQuickEntryOpenChange(true)}>Log an activity <Plus size={14} aria-hidden="true" /></button>}
      </section>

      {!contextLoading && !contextError && (
        todayLog ? (
          <div className="dashboard-entry-reminder dashboard-entry-reminder--complete">
            <span className="dashboard-entry-reminder__icon" aria-hidden="true"><Check size={18} /></span>
            <div className="dashboard-entry-reminder__copy">
              <strong>Today’s journal is saved</strong>
              <p>Your entry is ready whenever you want to review it.</p>
            </div>
            <Link className="dashboard-entry-reminder__action" to={`/journal?date=${today}`}>View or edit entry <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
        ) : (
          <div className="dashboard-entry-reminder">
            <span className="dashboard-entry-reminder__icon" aria-hidden="true"><CalendarDays size={18} /></span>
            <div className="dashboard-entry-reminder__copy">
              <strong>No entry yet today</strong>
              <p>Capture a quick update before the day gets away.</p>
            </div>
            <Link className="dashboard-entry-reminder__action" to={`/journal?date=${today}`}>Add today’s entry <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
        )
      )}

      <DashboardInternshipSummary
        internship={internship}
        today={today}
        elapsedScheduledDays={elapsedScheduledDays}
        totalScheduledDays={totalScheduledDays}
        scheduledProgressPercent={scheduledProgressPercent}
        elapsedCalendarDays={elapsedCalendarDays}
        remainingCalendarDays={remainingCalendarDays}
        totalCalendarDays={totalCalendarDays}
        timePercent={timePercent}
        milestones={internshipMilestones}
      />

      <section className="dashboard-summary-grid grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Dashboard summary">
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
          to="/skills"
          label="Skills tracked"
          value={contextLoading ? "Loading" : contextError ? "Unavailable" : trackedSkills.length >= 50 ? "50+" : String(trackedSkills.length)}
          note={contextLoading ? "Loading skill assessments" : contextError ? "Skills are temporarily unavailable" : trackedSkills.length === 0 ? "No skill assessments yet" : trackedSkills.length >= 50 ? "50+ current assessments" : "Current recorded assessments"}
          icon={<TrendingUp size={16} aria-hidden="true" />}
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,0.6fr)]" id="dashboard-analytics" aria-label="Dashboard analytics">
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
              : <div className="dashboard-graph-empty"><span aria-hidden="true"><Clock3 size={18} /></span><div><strong>Your activity graph starts here.</strong><p>Capture a focused work session and it will appear in this date range.</p></div><button type="button" onClick={() => onQuickEntryOpenChange(true)}>Log activity <ArrowRight size={13} aria-hidden="true" /></button></div>
            : hasCumulativeHours
              ? <Suspense fallback={<div className="chart-loading" role="status">Loading chart…</div>}><CumulativeHoursChart data={cumulativeHoursData} /></Suspense>
              : <div className="dashboard-graph-empty"><span aria-hidden="true"><TrendingUp size={18} /></span><div><strong>No scheduled hours in this range.</strong><p>Choose another date range to see your cumulative progress.</p></div><button type="button" onClick={() => onPeriodChange("thisMonth")}>View this month <ArrowRight size={13} aria-hidden="true" /></button></div>}
        </article>

        <article className={`dashboard-panel ${completedTasksInPeriod.length === 0 ? "dashboard-panel--empty-trend" : ""}`}>
          <div className="dashboard-panel-heading">
            <div><p>TASKS</p><h2>Completion trend</h2></div>
            <Link to="/tasks">All tasks</Link>
          </div>
          {completedTasksInPeriod.length > 0
            ? <Suspense fallback={<div className="chart-loading" role="status">Loading chart…</div>}><TaskTrendChart data={taskTrendData} /></Suspense>
            : <div className="dashboard-graph-empty"><span aria-hidden="true"><ListTodo size={18} /></span><div><strong>Completions will shape this trend.</strong><p>When you finish a task, its completion date will show here.</p></div><Link to="/tasks">Review tasks <ArrowRight size={13} aria-hidden="true" /></Link></div>}
        </article>
      </section>

      <section className="dashboard-insights dashboard-panel" aria-label="Suggested next steps">
        <div className="dashboard-insights__heading">
          <div>
            <p>SMALL, PRACTICAL NEXT STEPS</p>
            <h2>Suggestions from your progress</h2>
          </div>
          <span>Based on saved records</span>
        </div>
        {dashboardInsights.length > 0 ? (
          <ul className="dashboard-insights__list">
            {dashboardInsights.map((insight) => (
              <li className="dashboard-insight" key={insight.id}>
                <span className="dashboard-insight__mark" aria-hidden="true"><Sparkles size={16} /></span>
                <div>
                  <h3>{insight.title}</h3>
                  <p>{insight.description}</p>
                  <Link to={insight.href}>{insight.actionLabel}<ArrowRight size={14} aria-hidden="true" /></Link>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="dashboard-insights__empty">No follow-up suggestions from the loaded records right now.</p>
        )}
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
                scheduleSnapshots={scheduleSnapshots}
                exceptions={scheduleExceptions}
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

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]" id="dashboard-plan" aria-label="Today and upcoming work">
        <article className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div><p>TODAY’S FOCUS</p><h2>Plan today</h2></div>
            <Link to="/tasks">Open tasks</Link>
          </div>
          <div className="focus-summary">
            <span>{overdueTasks} overdue</span><span>{highPriorityTasks.length} high priority</span><span>{inProgressTasks.length} in progress</span>
          </div>
          <div className="today-task-list">
            {focusCandidates.length > 0 && (
              <div className="today-task-list__header" aria-hidden="true">
                <span />
                <span className="today-task-list__task-heading">Task</span>
                <div className="today-task-list__control-headings"><span>Status</span><span>Priority</span></div>
              </div>
            )}
            {focusCandidates.length > 0 ? focusCandidates.map((task) => (
              <div key={task.id}>
                <button className={`task-checkbox ${focus.taskIds.includes(task.id) ? "selected" : ""}`} type="button" aria-label={`${focus.taskIds.includes(task.id) ? "Remove from" : "Add to"} today's focus: ${task.title}`} aria-pressed={focus.taskIds.includes(task.id)} onClick={() => onFocusToggle(task.id)} />
                <div className="min-w-0">
                  <Link to="/tasks" className="block min-w-0 truncate text-sm font-semibold text-navy hover:underline">{task.title}</Link>
                  <small>{task.dueDate && task.dueDate < today ? `Overdue · ${formatDate(task.dueDate)}` : task.dueDate === today ? "Due today" : task.status === "inProgress" ? "In progress" : "High priority"}</small>
                </div>
                <div className="task-controls">
                  <AppSelect aria-label={`Status for ${task.title}`} value={task.status} disabled={taskSaving} onChange={(event) => {
                    if (isTaskStatus(event.target.value)) onTaskStatusChange(task.id, event.target.value);
                  }}>
                    <option value="todo">To do</option><option value="inProgress">In progress</option><option value="blocked">Blocked</option><option value="review">In review</option><option value="done">Done</option><option value="cancelled">Cancelled</option>
                  </AppSelect>
                  <AppSelect aria-label={`Priority for ${task.title}`} value={task.priority} disabled={taskSaving} onChange={(event) => {
                    if (isTaskPriority(event.target.value)) onTaskPriorityChange(task.id, event.target.value);
                  }}>
                    <option value="urgent">Urgent</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
                  </AppSelect>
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
                  <label>Priority<AppSelect name="priority" defaultValue="medium"><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></AppSelect></label>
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
            <Link className="dashboard-panel-heading__link" to="/goals">Manage goals <ArrowRight size={14} aria-hidden="true" /></Link>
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
                        </div>
                      ))}
                      <p className="recent-learning">Self-assessments include a reason and are never inferred from activity. <Link to="/skills" className="underline underline-offset-2">Review skills</Link></p>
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
                        <label>Starting level<AppSelect name="startingLevel" defaultValue="0">{[0, 1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>{level}</option>)}</AppSelect></label>
                        <label>Current level<AppSelect name="currentLevel" defaultValue="0">{[0, 1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>{level}</option>)}</AppSelect></label>
                        <label>Target level<AppSelect name="targetLevel" defaultValue="5">{[0, 1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>{level}</option>)}</AppSelect></label>
                      </div>
                      <div><button type="submit" disabled={taskSaving}>{taskSaving ? "Saving…" : "Save assessment"}</button><button type="button" onClick={() => setShowSkillForm(false)}>Cancel</button></div>
                    </form>
                  )}
                </div>
              )}
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(280px,0.75fr)]" id="dashboard-recent" aria-label="Recent work and deadlines">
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
                <label>Type<AppSelect name="type" defaultValue="meeting"><option value="meeting">Meeting</option><option value="report">Report</option><option value="evaluation">Evaluation</option><option value="reminder">Reminder</option></AppSelect></label>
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
          <section ref={quickEntryDialogRef} className="quick-entry-dialog" role="dialog" aria-modal="true" aria-labelledby="quick-entry-title" tabIndex={-1}>
            <header className="quick-entry-dialog__header dashboard-panel-heading">
              <div><p>QUICK CAPTURE</p><h2 id="quick-entry-title">Log an activity</h2></div>
              <button type="button" className="dialog-close" aria-label="Close quick entry" onClick={() => onQuickEntryOpenChange(false)}>×</button>
            </header>
            <div className="quick-entry-dialog__content">
              <p className="quick-entry-note">This saves a real activity interval and updates your charts. Attendance is recorded separately.</p>
              <form className="quick-entry-form" onSubmit={(event) => {
                event.preventDefault();
                void onActivityCreate(event).then((saved) => {
                  if (saved) onQuickEntryOpenChange(false);
                });
              }}>
                <label>Date<input type="date" name="activityDate" max={today} defaultValue={today} required /></label>
                <label>What did you work on?<input data-dialog-initial-focus name="title" maxLength={160} required placeholder="Activity title" /></label>
                <div className="grid grid-cols-2 gap-3">
                  <label>Category<AppSelect name="category" defaultValue="development"><option value="development">Development</option><option value="testing">Testing</option><option value="meeting">Meeting</option><option value="learning">Learning</option><option value="unplanned">Unplanned</option></AppSelect></label>
                  <label>Linked task<AppSelect name="taskId" defaultValue=""><option value="">No task linked</option>{tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</AppSelect></label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label>Start time<input type="time" name="startTime" required /></label>
                  <label>End time<input type="time" name="endTime" required /></label>
                </div>
                <label>Short note<textarea name="description" rows={3} maxLength={3000} placeholder="What changed or did you learn?" /></label>
                <div className="quick-entry-actions">
                  <button type="button" className="quick-entry-cancel" onClick={() => onQuickEntryOpenChange(false)}>Cancel</button>
                  <button type="submit" className="quick-entry-save" disabled={taskSaving}>{taskSaving ? "Saving…" : "Save activity"}</button>
                </div>
              </form>
            </div>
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
    <section className="dashboard-panel weekly-reflection" id="dashboard-reflection" aria-labelledby="weekly-reflection-heading">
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
  scheduleSnapshots,
  exceptions,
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
  scheduleSnapshots: ScheduleSnapshot[];
  exceptions: ScheduleException[];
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

  const scheduledDayType = resolveScheduledDayType(
    today,
    { scheduledWeekdays },
    scheduleSnapshots,
    exceptions
  );
  const effectiveDayType = day?.dayType ?? scheduledDayType;
  const explicitlyNonWorking = Boolean(day && ["leave", "holiday", "absence", "nonWorkingDay"].includes(day.dayType));
  const isOnBreak = Boolean(session?.activeBreakId);
  const active = Boolean(day?.activeSessionId);
  const isCompleted = Boolean(session && session.checkOutAt);
  const incomplete = Boolean(day?.dayType === "work" && !active && !isCompleted);
  const nonWorking = effectiveDayType !== "work" || explicitlyNonWorking;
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
  userId,
  internshipId,
  today,
  recoveryKey,
  timezone,
  log,
  activities,
  weekActivities,
  weekLogs,
  deletedActivities,
  tasks,
  skills,
  goals,
  events,
  saving,
  onSaveLog,
  onDeleteLog,
  onRestoreLog,
  onDateChange,
  history,
  historySearch,
  onHistorySearchChange,
  historyRange,
  onHistoryRangeChange,
  historyView,
  onHistoryViewChange,
  historyLoading,
  historyHasNextPage,
  onHistoryNextPage,
  onSaveActivity,
  onDeleteActivity,
  onRestoreActivity
}: {
  userId: string;
  internshipId: string;
  today: string;
  recoveryKey: string;
  timezone: string;
  log: Awaited<ReturnType<typeof getDailyLog>>;
  activities: Activity[];
  weekActivities: Activity[];
  weekLogs: DailyLog[];
  deletedActivities: Activity[];
  tasks: Array<{ id: string; title: string }>;
  skills: DashboardSkill[];
  goals: DashboardGoal[];
  events: DashboardEvent[];
  saving: boolean;
  onSaveLog: (log: DailyLog) => Promise<number>;
  onDeleteLog: (revision: number) => Promise<void>;
  onRestoreLog: (businessDate: string) => Promise<void>;
  onDateChange: (date: string) => void;
  history: DailyLog[];
  historySearch: string;
  onHistorySearchChange: (value: string) => void;
  historyRange: { start: string; end: string };
  onHistoryRangeChange: (range: { start: string; end: string }) => void;
  historyView: "timeline" | "list" | "calendar";
  onHistoryViewChange: (view: "timeline" | "list" | "calendar") => void;
  historyLoading: boolean;
  historyHasNextPage: boolean;
  onHistoryNextPage: () => void;
  onSaveActivity: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
  onDeleteActivity: (id: string) => void;
  onRestoreActivity: (id: string) => void;
}) {
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const activityTitleRef = useRef<HTMLInputElement>(null);
  const weekActivityMinutes = weekActivities.reduce((total, activity) =>
    total + (activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000, 0);

  useEffect(() => {
    if (editingActivity) activityTitleRef.current?.focus();
  }, [editingActivity]);

  return (
    <div className="mt-7 grid gap-5">
      <section className="journal-weekly-summary" aria-label="Weekly journal summary">
        <div className="journal-weekly-summary__intro">
          <span className="journal-weekly-summary__mark" aria-hidden="true"><BookOpen size={18} /></span>
          <div>
            <p className="journal-weekly-summary__eyebrow">YOUR LAST 7 DAYS</p>
            <h2>A little progress, every day.</h2>
            <p>Every note helps you see how far you’ve come.</p>
          </div>
        </div>
        <div className="journal-weekly-summary__stats">
          <div className="journal-weekly-summary__stat">
            <span>Journal days</span>
            <strong>{weekLogs.length}<small> / 7</small></strong>
            <span className="journal-weekly-summary__track" aria-hidden="true"><i style={{ width: `${Math.min(100, weekLogs.length / 7 * 100)}%` }} /></span>
          </div>
          <div className="journal-weekly-summary__stat">
            <span>Work captured</span>
            <strong>{weekActivityMinutes > 0 ? formatDuration(weekActivityMinutes) : "—"}</strong>
            <span>{weekActivities.length ? `${weekActivities.length} logged ${weekActivities.length === 1 ? "activity" : "activities"}` : "Your activity will show here"}</span>
          </div>
          <div className="journal-weekly-summary__stat journal-weekly-summary__stat--status">
            <span>Selected day</span>
            <strong>{log?.status === "published" ? "Published" : log ? "Draft saved" : "Fresh page"}</strong>
            <span>{formatDate(today)}</span>
          </div>
        </div>
      </section>
      <div className="journal-desktop-grid">
        <JournalEditor
          userId={userId}
          internshipId={internshipId}
          today={today}
          recoveryKey={recoveryKey}
          timezone={timezone}
          log={log}
          saving={saving}
          tasks={tasks}
          skills={skills}
          goals={goals}
          events={events}
          onSave={onSaveLog}
          onDelete={onDeleteLog}
          onRestore={onRestoreLog}
          onDateChange={onDateChange}
        />
        <div className="journal-side-stack">
          <JournalHistory
            today={today}
            history={history}
            search={historySearch}
            onSearchChange={onHistorySearchChange}
            range={historyRange}
            onRangeChange={onHistoryRangeChange}
            view={historyView}
            onViewChange={onHistoryViewChange}
            loading={historyLoading}
            hasNextPage={historyHasNextPage}
            onNextPage={onHistoryNextPage}
            onDateChange={onDateChange}
          />
          <section className="journal-activity-panel" aria-label={`Activity for ${formatDate(today)}`}>
            <ActivityList
              activities={activities}
              tasks={tasks}
              timezone={timezone}
              onEdit={(activity) => setEditingActivity(activity)}
              onDelete={onDeleteActivity}
            />
            <section className="journal-activity-form" aria-labelledby="journal-activity-form-title">
              <div className="journal-activity-form__heading">
                <h2 id="journal-activity-form-title">{editingActivity ? "Edit activity" : "Log an activity"}</h2>
                <p>Capture work connected to this journal day.</p>
              </div>
              <form
                key={editingActivity?.id ?? "new"}
                className="grid gap-3"
                onSubmit={async (event) => {
                  if (await onSaveActivity(event)) setEditingActivity(null);
                }}
              >
                <input type="hidden" name="activityId" value={editingActivity?.id ?? ""} />
                <input type="hidden" name="expectedRevision" value={editingActivity?.revision ?? ""} />
                <input type="hidden" name="activityDate" value={editingActivity?.workDate ?? today} />
                <input type="hidden" name="activityTimezone" value={editingActivity?.timezone ?? timezone} />
                <label className="journal-activity-field">Title
                  <input ref={activityTitleRef} id="activity-title" name="title" type="text" required maxLength={160} placeholder="What did you work on?" defaultValue={editingActivity?.title ?? ""} />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="journal-activity-field">Category
                    <AppSelect className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal" name="category" defaultValue={editingActivity?.category ?? "development"}>
                      <option value="development">Development</option><option value="meeting">Meeting</option><option value="learning">Learning</option><option value="testing">Testing</option><option value="unplanned">Unplanned</option>
                    </AppSelect>
                  </label>
                  <label className="journal-activity-field">Linked task
                    <AppSelect className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal" name="taskId" defaultValue={editingActivity?.taskId ?? ""}>
                      <option value="">No linked task</option>{tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
                    </AppSelect>
                  </label>
                </div>
                <label className="journal-activity-field">Description
                  <textarea name="description" maxLength={3000} defaultValue={editingActivity?.description ?? ""} />
                </label>
                <p className="journal-activity-date">Work date: {formatDate(editingActivity?.workDate ?? today)} · {editingActivity?.timezone ?? timezone}</p>
                <div className="grid grid-cols-2 gap-3">
                  <label className="journal-activity-field">Start
                    <input name="startTime" type="time" required defaultValue={editingActivity ? formatTimeInput(editingActivity.startAt.toDate(), editingActivity.timezone) : "09:00"} />
                  </label>
                  <label className="journal-activity-field">End
                    <input name="endTime" type="time" required defaultValue={editingActivity ? formatTimeInput(editingActivity.endAt.toDate(), editingActivity.timezone) : "09:30"} />
                  </label>
                </div>
                <label className="journal-activity-check"><input name="overnight" type="checkbox" defaultChecked={editingActivity ? dateInTimezone(editingActivity.endAt.toDate(), editingActivity.timezone) !== editingActivity.workDate : false} /> Ends the next day</label>
                <label className="journal-activity-check"><input name="unplanned" type="checkbox" defaultChecked={editingActivity?.unplanned ?? false} /> Mark as unplanned work</label>
                <div className="journal-activity-form__actions">
                  {editingActivity && <button className="journal-activity-cancel" type="button" disabled={saving} onClick={() => setEditingActivity(null)}>Cancel</button>}
                  <button className="journal-activity-submit" type="submit" disabled={saving}>{saving ? "Saving…" : editingActivity ? "Save changes" : "Add activity"}</button>
                </div>
              </form>
            </section>
            <DeletedActivityList activities={deletedActivities} timezone={timezone} onRestore={onRestoreActivity} />
          </section>
        </div>
      </div>
    </div>
  );
}

export function JournalEditor({
  userId,
  internshipId,
  today,
  timezone,
  recoveryKey,
  log,
  saving,
  tasks,
  skills,
  goals,
  events,
  onSave,
  onDelete,
  onRestore,
  onDateChange
}: {
  userId: string;
  internshipId: string;
  today: string;
  timezone: string;
  recoveryKey: string;
  log: DailyLog | null;
  saving: boolean;
  tasks: Array<{ id: string; title: string }>;
  skills: DashboardSkill[];
  goals: DashboardGoal[];
  events: DashboardEvent[];
  onSave: (log: DailyLog) => Promise<number>;
  onDelete: (revision: number) => Promise<void>;
  onRestore: (date: string) => Promise<void>;
  onDateChange: (date: string) => void;
}) {
  const confirm = useConfirm();
  const [recovery] = useState(() => loadJournalRecovery(recoveryKey, log, today, timezone));
  const [draft, setDraft] = useState(recovery.draft);
  const draftRef = useRef(draft);
  const [dirty, setDirty] = useState(recovery.recovered);
  const dirtyRef = useRef(recovery.recovered);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error" | "queued">(() => recovery.storageError ? "error" : "saved");
  const [saveMessage, setSaveMessage] = useState(recovery.storageError);
  const [tagInput, setTagInput] = useState(recovery.draft.tags.join(", "));
  const [deleted, setDeleted] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const requestInFlight = useRef(false);
  const latestDraftRef = useRef(draft);
  const journalBodyRef = useRef<HTMLTextAreaElement>(null);
  const bodyWordCount = draft.body.trim() ? draft.body.trim().split(/\s+/).length : 0;
  const offlineMutationScope = { userId, internshipId };

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  useEffect(() => {
    if (!online) return;
    const queued = readOfflineMutations(offlineMutationScope).filter((mutation) => mutation.kind === "journalSave");
    if (queued.length === 0) return;
    let cancelled = false;
    void (async () => {
      for (const mutation of queued) {
        if (cancelled) return;
        try {
          await onSave(mutation.payload as DailyLog);
          removeOfflineMutationPayload("journalSave", mutation.payload, offlineMutationScope);
        } catch {
          setSaveState("error");
          setSaveMessage("A queued journal entry could not sync. It remains queued for another retry.");
          return;
        }
      }
      if (!cancelled) {
        setSaveState("saved");
        setSaveMessage("Queued journal entries synced.");
      }
    })();
    return () => { cancelled = true; };
  }, [online, onSave, userId, internshipId]);

  function updateDraft(patch: Partial<DailyLog>) {
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    latestDraftRef.current = next;
    setDraft(next);
    dirtyRef.current = true;
    setDirty(true);
    setSaveState("saved");
    setSaveMessage("");
    try {
      window.localStorage.setItem(recoveryKey, JSON.stringify(next));
      window.sessionStorage.setItem(recoveryKey, JSON.stringify(next));
    } catch (reason) {
      setSaveState("error");
      setSaveMessage(readableError(reason, "Local draft recovery is unavailable in this browser session."));
    }
  }

  function addWritingPrompt(prompt: string) {
    const current = draftRef.current.body.trimEnd();
    const nextBody = `${current}${current ? "\n\n" : ""}${prompt} `;
    updateDraft({ body: nextBody });
    window.requestAnimationFrame(() => {
      journalBodyRef.current?.focus();
      journalBodyRef.current?.setSelectionRange(nextBody.length, nextBody.length);
    });
  }

  async function persist(status = draftRef.current.status) {
    if (requestInFlight.current || !dirtyRef.current) return;
    const snapshot = { ...latestDraftRef.current, status };
    if (!online) {
      enqueueOfflineMutation("journalSave", snapshot, offlineMutationScope);
      setSaveState("queued");
      setSaveMessage("Queued for sync when your connection returns.");
      return;
    }
    requestInFlight.current = true;
    const fingerprint = journalFingerprint(snapshot);
    setSaveState("saving");
    setSaveMessage("");
    try {
      const revision = await onSave(snapshot);
      const stillCurrent = journalFingerprint(latestDraftRef.current) === fingerprint;
      const saved = { ...snapshot, revision };
      if (stillCurrent) {
        draftRef.current = saved;
        latestDraftRef.current = saved;
        setDraft(saved);
        dirtyRef.current = false;
        setDirty(false);
        removeOfflineMutationPayload("journalSave", snapshot, offlineMutationScope);
        try {
          window.localStorage.removeItem(recoveryKey);
          window.sessionStorage.removeItem(recoveryKey);
        } catch (reason) {
          setSaveState("error");
          setSaveMessage(readableError(reason, "The saved draft could not be cleared from this browser session."));
          return;
        }
      } else {
        const newer = { ...latestDraftRef.current, revision };
        draftRef.current = newer;
        latestDraftRef.current = newer;
        setDraft(newer);
        dirtyRef.current = true;
        setDirty(true);
      }
      setSaveState("saved");
    } catch (reason) {
      setSaveState("error");
      setSaveMessage(readableError(reason, "The journal entry could not be saved. Your text remains in this browser session."));
    } finally {
      requestInFlight.current = false;
    }
  }

  const persistRef = useRef(persist);
  persistRef.current = persist;
  useEffect(() => {
    if (!dirty || saving || !online || deleted) return;
    const timer = window.setTimeout(() => void persistRef.current(), 900);
    return () => window.clearTimeout(timer);
  }, [dirty, draft, saving, online, deleted]);

  async function removeEntry() {
    if (!log || !await confirm({
      title: "Remove this journal entry?",
      message: "You can restore it from the confirmation message after it is removed.",
      confirmLabel: "Remove entry",
      tone: "danger"
    })) return;
    setDeleting(true);
    try {
      await onDelete(log.revision);
      setDeleted(true);
      dirtyRef.current = false;
      setDirty(false);
    } catch (reason) {
      setSaveState("error");
      setSaveMessage(readableError(reason, "The journal entry could not be removed."));
    } finally {
      setDeleting(false);
    }
  }

  async function undoRemove() {
    try {
      await onRestore(today);
      setDeleted(false);
      const restored = { ...draftRef.current, revision: (log?.revision ?? draftRef.current.revision) + 2 };
      draftRef.current = restored;
      latestDraftRef.current = restored;
      setDraft(restored);
      setSaveState("saved");
      setSaveMessage("");
    } catch (reason) {
      setSaveState("error");
      setSaveMessage(readableError(reason, "The journal entry could not be restored."));
    }
  }

  const statusText = !online
    ? "Offline · edits are saved locally, but not synchronized until connection returns"
    : saveState === "queued"
      ? "Queued offline · will sync when connection returns"
    : saveState === "saving"
      ? "Saving…"
      : saveState === "error"
        ? saveMessage || "Unable to save"
        : dirty
          ? "Unsaved changes · autosaving shortly"
          : "All changes saved";

  return (
    <section id="journal-editor" className="journal-editor">
      <header className="journal-editor__header">
        <div className="journal-editor__identity">
          <span className="journal-editor__icon" aria-hidden="true"><BookOpen size={19} /></span>
          <div>
            <p className="journal-editor__eyebrow">YOUR PRIVATE WORK LOG</p>
            <h2>What would you like to remember?</h2>
            <p className="journal-editor__date">{formatDate(today)} <span aria-hidden="true">·</span> {timezone}</p>
          </div>
        </div>
        <div className="journal-editor__header-actions">
          <div className="journal-date-control" aria-label="Choose journal date">
            <button type="button" onClick={() => onDateChange(shiftDate(today, -1))} aria-label="Previous day"><ArrowLeft size={16} aria-hidden="true" /></button>
            <input aria-label="Journal date" type="date" value={today} onChange={(event) => { if (isDateOnly(event.target.value)) onDateChange(event.target.value); }} />
            <button type="button" onClick={() => onDateChange(shiftDate(today, 1))} aria-label="Next day"><ArrowRight size={16} aria-hidden="true" /></button>
          </div>
          <span className={`journal-status-pill ${draft.status === "published" ? "is-published" : ""}`}>
            <span aria-hidden="true" />{draft.status === "published" ? "Published" : "Draft"}
          </span>
          {draft.isLate && <span className="journal-status-pill is-late">Late entry</span>}
        </div>
      </header>
      {today === dateInTimezone(new Date(), timezone) && !log && <div className="journal-empty-nudge">
        <span className="journal-empty-nudge__mark" aria-hidden="true"><Sparkles size={16} /></span>
        <div><strong>A fresh page</strong><p>No entry yet. Start with one thing you worked on—small progress counts.</p></div>
      </div>}
      {deleted ? (
        <p className="journal-undo-banner" role="status">This entry was removed. <button type="button" onClick={() => void undoRemove()}>Undo</button></p>
      ) : (
        <>
          {recovery.recovered && <p className="journal-recovery-banner" role="status">Your unsaved writing was recovered from this browser session.</p>}
          {recovery.staleDraft && <p className="journal-conflict-banner">A local draft differs from the saved version. <button type="button" onClick={() => {
            const candidate = { ...recovery.staleDraft!, revision: log?.revision ?? 0 };
            draftRef.current = candidate;
            latestDraftRef.current = candidate;
            setDraft(candidate);
            setTagInput(candidate.tags.join(", "));
            dirtyRef.current = true;
            setDirty(true);
          }}>Restore local draft</button></p>}
          <form className="journal-editor__form" onSubmit={(event) => { event.preventDefault(); void persistRef.current(); }}>
            <label className="journal-title-field">Title
              <input value={draft.title} maxLength={160} onChange={(event) => updateDraft({ title: event.target.value })} placeholder="Give today a name (optional)" />
            </label>
            <label className="journal-summary-field">A few words to remember
              <textarea value={draft.summary} maxLength={2000} onChange={(event) => updateDraft({ summary: event.target.value })} placeholder="What was the most meaningful part of your day?" />
            </label>
            <div className="journal-writing-section">
              <div className="journal-writing-section__heading">
                <div><h3>Your notes</h3><p>Capture the details you’ll want to remember.</p></div>
                <span>{bodyWordCount} {bodyWordCount === 1 ? "word" : "words"}</span>
              </div>
              <div className="journal-prompt-row">
                <span>Need a starting point?</span>
                <div>
                  {["A small win", "Something I learned", "A challenge I worked through", "Tomorrow I want to"].map((prompt) => <button key={prompt} type="button" onClick={() => addWritingPrompt(`${prompt}…`)}>{prompt}</button>)}
                </div>
              </div>
              <textarea ref={journalBodyRef} aria-label="Journal" value={draft.body} maxLength={20000} onChange={(event) => updateDraft({ body: event.target.value })} placeholder="Write as much or as little as you like. This space is yours." />
            </div>
            <details className="journal-disclosure">
              <summary>Optional reflection prompts <span>Open only what feels useful</span></summary>
              <div className="mt-4 grid gap-4">
                <JournalTextArea label="Today’s priorities" value={draft.priorities} maxLength={3000} rows={2} onChange={(value) => updateDraft({ priorities: value })} />
                <JournalTextArea label="Work completed" value={draft.accomplishments} maxLength={5000} rows={3} onChange={(value) => updateDraft({ accomplishments: value })} />
                <JournalTextArea label="Learning and knowledge gained" value={draft.learning} maxLength={5000} rows={3} onChange={(value) => updateDraft({ learning: value })} />
                <JournalTextArea label="Challenges" value={draft.challenges} maxLength={5000} rows={2} onChange={(value) => updateDraft({ challenges: value })} />
                <JournalTextArea label="Solutions or support needed" value={draft.solutions} maxLength={5000} rows={2} onChange={(value) => updateDraft({ solutions: value })} />
                <JournalTextArea label="Achievements and contributions" value={draft.achievements} maxLength={5000} rows={2} onChange={(value) => updateDraft({ achievements: value })} />
                <JournalTextArea label="Reflection" value={draft.reflection} maxLength={10000} rows={3} onChange={(value) => updateDraft({ reflection: value })} />
                <JournalTextArea label="Tomorrow’s priorities" value={draft.tomorrowFocus} maxLength={3000} rows={2} onChange={(value) => updateDraft({ tomorrowFocus: value })} />
              </div>
            </details>
            <label className="journal-tags-field">Tags
              <input value={tagInput} maxLength={400} placeholder="Add a few tags, separated by commas" onChange={(event) => {
                const value = event.target.value;
                setTagInput(value);
                updateDraft({ tags: [...new Set(value.split(",").map((tag) => tag.trim()).filter(Boolean))].slice(0, 20) });
              }} />
              <span>Optional · separate tags with commas</span>
            </label>
            <details className="journal-disclosure">
              <summary>Connect this day <span>Link tasks, skills, goals or events</span></summary>
              <div className="mt-4 grid gap-3 lg:grid-cols-2">
                <JournalMultiSelect label="Tasks" name="journal-tasks" values={draft.relatedTaskIds} options={tasks} onChange={(values) => updateDraft({ relatedTaskIds: values })} />
                <JournalMultiSelect label="Skills" name="journal-skills" values={draft.relatedSkillIds} options={skills.map(({ id, name }) => ({ id, title: name }))} onChange={(values) => updateDraft({ relatedSkillIds: values })} />
                <JournalMultiSelect label="Goals" name="journal-goals" values={draft.relatedGoalIds} options={goals.map(({ id, title }) => ({ id, title }))} onChange={(values) => updateDraft({ relatedGoalIds: values })} />
                <JournalMultiSelect label="Events" name="journal-events" values={draft.relatedEventIds} options={events.map(({ id, title, date }) => ({ id, title: `${title} · ${formatDate(date)}` }))} onChange={(values) => updateDraft({ relatedEventIds: values })} />
              </div>
            </details>
            <div className="journal-editor__footer">
              <div className={`journal-save-state ${saveState === "error" ? "is-error" : ""}`} aria-live="polite">
                <span aria-hidden="true" />{statusText}
              </div>
              <div className="journal-editor__buttons">
              {log && <button className="journal-delete-button" type="button" disabled={deleting || saving || dirty || !online} onClick={() => void removeEntry()}>{deleting ? "Removing…" : "Delete"}</button>}
              <button className="journal-publish-button" type="button" disabled={saving || draft.status === "published" || !online} onClick={() => {
                updateDraft({ status: "published" });
                window.setTimeout(() => void persistRef.current("published"), 0);
              }}>Publish entry</button>
              <button className="journal-save-button" type="submit" disabled={saving || !dirty || !online}>
                <Check size={16} aria-hidden="true" /> {saving ? "Saving…" : "Save now"}
              </button>
              </div>
            </div>
          </form>
          <p className="journal-private-note">A private space for your reflection. Please avoid confidential company, customer, or personal information.</p>
        </>
      )}
    </section>
  );
}

function JournalTextArea({ label, value, maxLength, rows, onChange }: { label: string; value: string; maxLength: number; rows: number; onChange: (value: string) => void }) {
  return <label className="grid gap-1.5 text-sm font-medium text-slate-700">{label}<textarea className="min-h-20 rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" value={value} maxLength={maxLength} rows={rows} onChange={(event) => onChange(event.target.value)} /></label>;
}

function JournalMultiSelect({ label, name, values, options, onChange }: { label: string; name: string; values: string[]; options: Array<{ id: string; title: string }>; onChange: (values: string[]) => void }) {
  return <fieldset className="journal-multi-select">
    <legend>{label}</legend>
    {options.length ? (
      <div className="journal-multi-select__options">
        {options.map((option) => <label key={option.id}>
          <input
            type="checkbox"
            name={name}
            value={option.id}
            checked={values.includes(option.id)}
            onChange={(event) => onChange(event.target.checked
              ? [...values, option.id]
              : values.filter((value) => value !== option.id))}
          />
          <span>{option.title}</span>
        </label>)}
      </div>
    ) : <p className="journal-multi-select__empty">No {label.toLocaleLowerCase()} to link yet.</p>}
    {options.length > 0 && <p className="journal-multi-select__hint">Select any that apply.</p>}
  </fieldset>;
}

function JournalHistory({
  today,
  history,
  search,
  onSearchChange,
  range,
  onRangeChange,
  view,
  onViewChange,
  loading,
  hasNextPage,
  onNextPage,
  onDateChange
}: {
  today: string;
  history: DailyLog[];
  search: string;
  onSearchChange: (value: string) => void;
  range: { start: string; end: string };
  onRangeChange: (range: { start: string; end: string }) => void;
  view: "timeline" | "list" | "calendar";
  onViewChange: (view: "timeline" | "list" | "calendar") => void;
  loading: boolean;
  hasNextPage: boolean;
  onNextPage: () => void;
  onDateChange: (date: string) => void;
}) {
  const query = search.trim().toLocaleLowerCase();
  const invalidRange = Boolean(range.start && range.end && range.start > range.end);
  const entries = history.filter((entry) => !query || [
    entry.title, entry.summary, entry.body, entry.accomplishments, entry.learning, entry.reflection, ...entry.tags
  ].join(" ").toLocaleLowerCase().includes(query)).sort((left, right) => right.businessDate.localeCompare(left.businessDate));
  const month = isDateOnly(range.start) ? range.start.slice(0, 7) : today.slice(0, 7);
  const daysInMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const offset = (new Date(`${month}-01T00:00:00.000Z`).getUTCDay() + 6) % 7;

  function navigateCalendarMonth(delta: number) {
    const nextMonthDate = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + delta, 1));
    const nextMonth = `${nextMonthDate.getUTCFullYear()}-${String(nextMonthDate.getUTCMonth() + 1).padStart(2, "0")}`;
    const nextDays = new Date(Date.UTC(nextMonthDate.getUTCFullYear(), nextMonthDate.getUTCMonth() + 1, 0)).getUTCDate();
    onRangeChange({ start: `${nextMonth}-01`, end: `${nextMonth}-${String(nextDays).padStart(2, "0")}` });
  }

  return (
    <section className="journal-history rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="font-display text-lg font-semibold text-navy">Journal history</h2><p className="mt-1 text-xs text-slate-500" aria-live="polite">{history.length} entries loaded · newest first{loading ? " · Updating…" : ""}</p></div>
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="Journal history view">
          {(["timeline", "list", "calendar"] as const).map((item) => <button key={item} type="button" aria-pressed={view === item} onClick={() => onViewChange(item)} className={`min-h-8 rounded-md px-2.5 text-xs font-medium capitalize ${view === item ? "bg-white text-navy shadow-sm" : "text-slate-600"}`}>{item}</button>)}
        </div>
      </div>
      <div className="journal-history__filters">
        <label className="relative"><span className="sr-only">Search loaded journal entries</span><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} /><input className="min-h-10 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm" value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Search loaded entries" /></label>
        <label className="grid gap-1 text-[11px] font-medium text-slate-500">From<input className="min-h-10 rounded-lg border border-slate-300 px-2 text-sm font-normal text-slate-700" type="date" value={range.start} onChange={(event) => onRangeChange({ ...range, start: event.target.value })} /></label>
        <label className="grid gap-1 text-[11px] font-medium text-slate-500">To<input className="min-h-10 rounded-lg border border-slate-300 px-2 text-sm font-normal text-slate-700" type="date" value={range.end} onChange={(event) => onRangeChange({ ...range, end: event.target.value })} /></label>
      </div>
      {invalidRange && <p className="journal-history__range-error" role="alert">The start date must be on or before the end date.</p>}
      {!invalidRange && (view === "calendar" ? (
        <div className="mt-5">
          <div className="journal-history__calendar-heading">
            <p>{new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00.000Z`))}</p>
            <div role="group" aria-label="Calendar month navigation">
              <button type="button" aria-label="Previous month" onClick={() => navigateCalendarMonth(-1)}><ArrowLeft size={14} aria-hidden="true" /></button>
              <button type="button" aria-label="Next month" onClick={() => navigateCalendarMonth(1)}><ArrowRight size={14} aria-hidden="true" /></button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => <span className="py-2 text-[10px] font-semibold text-slate-500" aria-label={day} key={day}>{day.slice(0, 1)}</span>)}
            {Array.from({ length: offset }, (_, index) => <span key={`blank-${index}`} />)}
            {Array.from({ length: daysInMonth }, (_, index) => {
              const date = `${month}-${String(index + 1).padStart(2, "0")}`;
              const hasEntry = history.some((entry) => entry.businessDate === date);
              return <button key={date} type="button" aria-label={`${date}${date === today ? ", selected" : ""}${hasEntry ? ", journal entry" : ""}`} aria-pressed={date === today} onClick={() => onDateChange(date)} className={`min-h-10 rounded-lg text-xs ${date === today ? "journal-history__calendar-day--selected" : hasEntry ? "bg-blue-100 font-semibold text-blue-950" : "text-slate-600 hover:bg-slate-100"}`}>{index + 1}{hasEntry && <span className="mx-auto mt-0.5 block size-1 rounded-full bg-blue-700" />}</button>;
            })}
          </div>
        </div>
      ) : entries.length ? (
        <ol className={`mt-4 ${view === "timeline" ? "space-y-3 border-l border-slate-200 pl-4" : "divide-y divide-slate-100"}`}>
          {entries.map((entry) => <li key={entry.businessDate} className={view === "timeline" ? "relative" : "py-3"}>
            {view === "timeline" && <span className="absolute -left-[21px] top-4 size-2 rounded-full bg-blue-700 ring-4 ring-white" />}
            <button type="button" onClick={() => onDateChange(entry.businessDate)} className="w-full rounded-lg px-3 py-3 text-left hover:bg-slate-50">
              <span className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm text-navy">{entry.title || formatDate(entry.businessDate)}</strong><span className="text-xs text-slate-500">{formatDate(entry.businessDate)} · {entry.status}</span></span>
              <span className="mt-1 block line-clamp-2 text-xs leading-5 text-slate-600">{entry.summary || entry.accomplishments || entry.body || entry.learning || "No preview text in this entry."}</span>
              {entry.tags.length > 0 && <span className="mt-2 flex flex-wrap gap-1">{entry.tags.map((tag) => <span key={tag} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">{tag}</span>)}</span>}
            </button>
          </li>)}
        </ol>
      ) : (
        <>
          <EmptyState
            compact
            eyebrow="Your writing, over time"
            title={query ? "No entries match your search" : history.length ? "No entries in this range" : "No entries yet"}
            text={query ? "Clear the search or try different words." : history.length ? "Try a different date range." : "Your journal entries will appear here after you write and save one."}
            icon={<BookOpen size={18} aria-hidden="true" />}
          />
          {query && <button className="journal-history__empty-action" type="button" onClick={() => onSearchChange("")}>Clear search</button>}
          {!query && history.length === 0 && <a className="journal-history__empty-action" href="#journal-editor">Write an entry <ArrowRight size={14} aria-hidden="true" /></a>}
        </>
      ))}
      {!invalidRange && hasNextPage && <button className="mt-4 min-h-10 w-full rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="button" disabled={loading} onClick={onNextPage}>{loading ? "Loading…" : "Load more entries"}</button>}
    </section>
  );
}

function AttendanceContent({
  today,
  timezone,
  days,
  sessions,
  scheduledWeekdays,
  scheduleSnapshots,
  exceptions,
  saving,
  onToggle,
  onToggleBreak,
  onSaveDay,
  onCorrectSession,
  onAddManualSession
}: {
  today: string;
  timezone: string;
  days: Array<{ businessDate: string; dayType: AttendanceDayType; activeSessionId: string | null; note: string; leaveType: string; overtimeStatus?: AttendanceDay["overtimeStatus"]; overtimeMinutes?: number; leaveStatus?: AttendanceDay["leaveStatus"]; compensationStatus?: AttendanceDay["compensationStatus"] }>;
  scheduledWeekdays: number[];
  scheduleSnapshots: ScheduleSnapshot[];
  exceptions: ScheduleException[];
  sessions: Array<{
    id: string;
    checkInAt: { toDate: () => Date };
    checkOutAt: { toDate: () => Date } | null;
    activeBreakId: string | null;
    breaks: Array<{ id: string; startAt: { toDate: () => Date }; endAt: { toDate: () => Date } | null }>;
    correctionReason?: string;
  }>;
  saving: boolean;
  onToggle: () => void;
  onToggleBreak: (sessionId: string, activeBreakId: string | null) => void;
  onSaveDay: (event: FormEvent<HTMLFormElement>) => void;
  onCorrectSession: (sessionId: string, checkInTime: string, checkOutTime: string, reason: string) => void;
  onAddManualSession: (checkInTime: string, checkOutTime: string, reason: string) => void;
}) {
  const todayRecord = days.find((day) => day.businessDate === today);
  const scheduledDayType = resolveScheduledDayType(
    today,
    { scheduledWeekdays },
    scheduleSnapshots,
    exceptions
  );
  const effectiveDayType = todayRecord?.dayType ?? scheduledDayType;
  const isNonWorkingDay = effectiveDayType !== "work";
  const [correctionSessionId, setCorrectionSessionId] = useState<string | null>(null);
  const [manualSessionOpen, setManualSessionOpen] = useState(false);
  const [exceptionOpen, setExceptionOpen] = useState(Boolean(todayRecord));
  const [dayType, setDayType] = useState(effectiveDayType);
  const [overtimeStatus, setOvertimeStatus] = useState<NonNullable<AttendanceDay["overtimeStatus"]>>(todayRecord?.overtimeStatus ?? "none");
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
    <div className="attendance-layout mt-7 grid items-start gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
      <section className="attendance-session-panel rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-blue-800">TODAY · {formatDate(today)}</p>
            <h2 className="mt-1 font-display text-xl font-semibold text-navy">
              {active ? "You’re checked in" : isNonWorkingDay ? "No work session expected" : "Record a work session"}
            </h2>
            <p className="mt-1 text-sm text-slate-600">Times use {timezone}. Overnight sessions belong to their check-in date.</p>
          </div>
          {isNonWorkingDay && !active ? (
            <span className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-600">
              {effectiveDayType === "leave" ? "Leave" : effectiveDayType === "holiday" ? "Holiday" : "No check-in needed"}
            </span>
          ) : (
            <button className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:opacity-60 ${active ? "border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100" : "bg-accent-action text-accent-contrast hover:bg-accent-action-hover"}`} type="button" disabled={saving || onBreak} onClick={onToggle}>
              {active ? <><Check size={16} aria-hidden="true" /> {onBreak ? "End break first" : "Check out"}</> : <><Clock3 size={16} aria-hidden="true" /> Check in</>}
            </button>
          )}
        </div>
        <p className="mt-5 rounded-lg bg-blue-50 px-3 py-2.5 text-xs leading-5 text-blue-900">This is a personal record, not an employer-verified timesheet. Activity intervals are tracked separately.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <MetricCard label="Time at work" value={sessions.length ? formatDuration(workMinutes) : "—"} note="Sessions minus recorded breaks" icon={<Clock3 size={16} />} />
          <MetricCard label="Break time" value={sessions.length ? formatDuration(breakMinutes) : "—"} note="From saved break intervals" icon={<Clock3 size={16} />} />
        </div>
        <div className="mt-5 border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-navy">Today’s sessions</h3>
            <button className="text-xs font-semibold text-blue-700 underline underline-offset-2" type="button" onClick={() => setManualSessionOpen((open) => !open)}>Add missing session</button>
          </div>
          {sessions.length === 0 ? (
            <EmptyState
              className="attendance-session-empty"
              compact
              eyebrow={isNonWorkingDay ? "No attendance expected" : "Today is a blank page"}
              title={isNonWorkingDay ? "This day is outside your schedule" : "Your first session will appear here"}
              text={isNonWorkingDay ? "Save leave or a non-working day record if needed. No check-in is required." : "Check in when you begin. Your session and any breaks will be listed here."}
              icon={<Clock3 size={18} aria-hidden="true" />}
              action={isNonWorkingDay && !todayRecord ? <button className="attendance-empty-action" type="button" onClick={() => setExceptionOpen(true)}>Record a day note <ArrowRight size={13} aria-hidden="true" /></button> : undefined}
            />
          ) : (
            <ul className="mt-3 grid gap-2">
              {sessions.map((session) => <li key={session.id} className="attendance-session-row flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2.5 text-xs">
                <span>{formatTime(session.checkInAt.toDate(), timezone)} – {session.checkOutAt ? formatTime(session.checkOutAt.toDate(), timezone) : "In progress"}<span className="mt-1 block text-xs text-slate-500">{session.breaks.length} breaks recorded{session.correctionReason ? " · corrected" : ""}</span></span>
                {!session.checkOutAt ? (
                  <div className="flex shrink-0 gap-2">
                    <button className="inline-flex min-h-11 items-center rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50" type="button" disabled={saving} onClick={() => onToggleBreak(session.id, session.activeBreakId)}>
                      {session.activeBreakId ? "End break" : "Start break"}
                    </button>
                    <span className="self-center text-slate-500">{session.activeBreakId ? "On break" : "Active"}</span>
                  </div>
                ) : <div className="flex shrink-0 flex-col items-end gap-1"><span className="text-slate-500">Completed</span><button className="text-xs font-semibold text-blue-700 underline underline-offset-2" type="button" onClick={() => setCorrectionSessionId(session.id)}>Correct times</button></div>}
              </li>)}
            </ul>
          )}
          {manualSessionOpen && (
            <form
              className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-white p-3"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                onAddManualSession(
                  String(data.get("manualCheckInTime") ?? ""),
                  String(data.get("manualCheckOutTime") ?? ""),
                  String(data.get("manualReason") ?? "")
                );
                setManualSessionOpen(false);
              }}
            >
              <h3 className="text-sm font-semibold text-navy">Add missing work session</h3>
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1 text-xs font-medium text-slate-700">Check-in
                  <input className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm" name="manualCheckInTime" type="time" required />
                </label>
                <label className="grid gap-1 text-xs font-medium text-slate-700">Check-out
                  <input className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm" name="manualCheckOutTime" type="time" />
                </label>
              </div>
              <label className="grid gap-1 text-xs font-medium text-slate-700">Reason
                <textarea className="min-h-16 rounded-lg border border-slate-300 px-3 py-2 text-sm" name="manualReason" maxLength={500} required />
              </label>
              <div className="flex justify-end gap-2">
                <button className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700" type="button" onClick={() => setManualSessionOpen(false)}>Cancel</button>
                <button className="min-h-10 rounded-lg bg-accent-action px-3 text-xs font-semibold text-accent-contrast" type="submit" disabled={saving}>Add session</button>
              </div>
            </form>
          )}
          {correctionSessionId && (() => {
            const correctionSession = sessions.find((session) => session.id === correctionSessionId);
            if (!correctionSession) return null;
            const checkInDefault = formatTimeInput(correctionSession.checkInAt.toDate(), timezone);
            const checkOutDefault = correctionSession.checkOutAt
              ? formatTimeInput(correctionSession.checkOutAt.toDate(), timezone)
              : "";
            return (
              <form
                className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-white p-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  onCorrectSession(
                    correctionSessionId,
                    String(data.get("checkInTime") ?? ""),
                    String(data.get("checkOutTime") ?? ""),
                    String(data.get("reason") ?? "")
                  );
                  setCorrectionSessionId(null);
                }}
              >
                <h3 className="text-sm font-semibold text-navy">Correct attendance times</h3>
                <div className="grid grid-cols-2 gap-2">
                  <label className="grid gap-1 text-xs font-medium text-slate-700">Check-in
                    <input className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm" name="checkInTime" type="time" defaultValue={checkInDefault.length === 5 ? checkInDefault : ""} required />
                  </label>
                  <label className="grid gap-1 text-xs font-medium text-slate-700">Check-out
                    <input className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm" name="checkOutTime" type="time" defaultValue={checkOutDefault.length === 5 ? checkOutDefault : ""} />
                  </label>
                </div>
                <label className="grid gap-1 text-xs font-medium text-slate-700">Correction reason
                  <textarea className="min-h-16 rounded-lg border border-slate-300 px-3 py-2 text-sm" name="reason" maxLength={500} required />
                </label>
                <div className="flex justify-end gap-2">
                  <button className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700" type="button" onClick={() => setCorrectionSessionId(null)}>Cancel</button>
                  <button className="min-h-10 rounded-lg bg-accent-action px-3 text-xs font-semibold text-accent-contrast" type="submit" disabled={saving}>Save correction</button>
                </div>
              </form>
            );
          })()}
        </div>
      </section>

      <div className="grid gap-5">
        <details className="attendance-day-record rounded-2xl border border-slate-200 bg-white p-5" open={exceptionOpen} onToggle={(event) => setExceptionOpen(event.currentTarget.open)}>
          <summary>
            <span><strong>Record leave or an exception</strong><small>For leave, holidays, absences, or overtime</small></span>
            <span className="attendance-day-record__toggle" aria-hidden="true">+</span>
          </summary>
          <form className="mt-4 grid gap-3" onSubmit={onSaveDay}>
            <label className="grid gap-1.5 text-xs font-medium text-slate-700">Day type
              <AppSelect className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal" name="dayType" value={dayType} onChange={(event) => setDayType(event.currentTarget.value as AttendanceDayType)}>
                <option value="work">Work day</option><option value="leave">Leave</option><option value="holiday">Holiday</option><option value="absence">Absence</option><option value="nonWorkingDay">Non-working day</option>
              </AppSelect>
            </label>
            {dayType === "leave" && <>
              <Field label="Leave type (optional)" name="leaveType" maxLength={80} defaultValue={todayRecord?.leaveType ?? ""} />
              <label className="grid gap-1.5 text-xs font-medium text-slate-700">Leave status
                <AppSelect className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal" name="leaveStatus" defaultValue={todayRecord?.leaveStatus ?? "none"}><option value="none">Not applicable</option><option value="requested">Requested</option><option value="approved">Approved</option><option value="unapproved">Not approved</option></AppSelect>
              </label>
            </>}
            <label className="grid gap-1.5 text-xs font-medium text-slate-700">Overtime status
              <AppSelect className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal" name="overtimeStatus" value={overtimeStatus} onChange={(event) => setOvertimeStatus(event.currentTarget.value as NonNullable<AttendanceDay["overtimeStatus"]>)}><option value="none">No overtime</option><option value="voluntary">Voluntary</option><option value="supervisorRequested">Supervisor requested</option><option value="approved">Approved</option><option value="unapproved">Not approved</option><option value="compensated">Compensated</option></AppSelect>
            </label>
            {overtimeStatus !== "none" && <>
              <Field label="Overtime minutes (optional)" name="overtimeMinutes" type="number" min="0" max="1440" defaultValue={todayRecord?.overtimeMinutes?.toString() ?? ""} />
              <label className="grid gap-1.5 text-xs font-medium text-slate-700">Compensation
                <AppSelect className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal" name="compensationStatus" defaultValue={todayRecord?.compensationStatus ?? "none"}><option value="none">Not applicable</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="paid">Paid</option></AppSelect>
              </label>
            </>}
            <label className="grid gap-1.5 text-xs font-medium text-slate-700">Note
              <textarea className="min-h-16 rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" name="note" maxLength={1000} defaultValue={todayRecord?.note ?? ""} />
            </label>
            {todayRecord && <Field label="Correction reason (required when changing this record)" name="reason" maxLength={500} />}
            <button className="attendance-day-record__save min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="submit" disabled={saving || active}>{saving ? "Saving record…" : todayRecord ? "Update day record" : "Save day record"}</button>
          </form>
        </details>
        <section className="attendance-month-panel rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-semibold text-navy">This month</h2>
          <p className="mt-1 text-xs text-slate-500">{days.length} dates with saved attendance records · {formatMonth(today)}</p>
          {days.length === 0 ? (
            <EmptyState
              compact
              className="attendance-month-empty"
              eyebrow="Your month, as it happens"
              title="No days recorded yet"
              text="Your saved sessions, leave, and day notes will appear here."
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

function ActivityList({
  activities,
  tasks,
  timezone,
  onEdit,
  onDelete
}: {
  activities: Activity[];
  tasks: Array<{ id: string; title: string }>;
  timezone: string;
  onEdit: (activity: Activity) => void;
  onDelete: (id: string) => void;
}) {
  const chronologicalActivities = activities.slice().sort((first, second) =>
    first.startAt.toMillis() - second.startAt.toMillis());
  return (
    <section className="journal-activity-list" aria-labelledby="activity-list-title">
      <h2 id="activity-list-title" className="font-display text-base font-semibold text-navy">Activities for this day</h2>
      {activities.length === 0 ? (
        <EmptyState
          compact
          eyebrow="A moment worth noting"
          title="No activities for this day yet"
          text="Capture a focused work block to connect your time with this journal day."
          icon={<Clock3 size={18} aria-hidden="true" />}
          action={<a className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold text-blue-800 transition hover:bg-blue-50" href="#activity-title">Add an activity <ArrowRight size={13} aria-hidden="true" /></a>}
        />
      ) : (
        <ol className="journal-activity-timeline">
          {chronologicalActivities.map((activity) => (
            <li key={activity.id} className="py-3 first:pt-0 last:pb-0">
              <div className="journal-activity-timeline__item">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-navy">{activity.title}</h3>
                  <p className="mt-1 text-[11px] capitalize text-slate-500">{categoryLabel(activity.category)} · {formatTime(activity.startAt.toDate(), timezone)}–{formatTime(activity.endAt.toDate(), timezone)} · {formatDuration((activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000)}</p>
                  {activity.taskId && <p className="journal-activity-task">Task · {tasks.find((task) => task.id === activity.taskId)?.title ?? "Linked task"}</p>}
                  {activity.description && <p className="mt-2 text-xs leading-5 text-slate-600">{activity.description}</p>}
                </div>
                <div className="journal-activity-actions">
                  <button type="button" aria-label={`Edit ${activity.title}`} onClick={() => onEdit(activity)}>Edit</button>
                  <button type="button" aria-label={`Delete ${activity.title}`} onClick={() => onDelete(activity.id)}>Delete</button>
                </div>
              </div>
            </li>
          ))}
        </ol>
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
    <section className="journal-deleted-activities" aria-labelledby="removed-activities-title">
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
  return <article className="attendance-summary-card rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-center justify-between gap-2"><p className="text-xs font-medium text-slate-600">{label}</p><span className="text-blue-800">{icon}</span></div><p className="mt-3 font-display text-2xl font-semibold tabular-nums text-navy">{value}</p><p className="mt-1 text-[11px] text-slate-500">{note}</p></article>;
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
  compact = false,
  className = ""
}: {
  eyebrow: string;
  title: string;
  text: string;
  icon: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={`relative isolate overflow-hidden text-center ${compact ? "rounded-xl bg-slate-50 px-4 py-6" : "px-5 py-10 sm:px-8 sm:py-12"} ${className}`}>
      {!compact && <span className="absolute -right-6 -top-8 -z-10 size-28 rounded-full bg-blue-100/50 blur-2xl" aria-hidden="true" />}
      <span className={`mx-auto inline-flex items-center justify-center rounded-2xl bg-blue-100 text-blue-800 shadow-sm shadow-blue-900/5 ${compact ? "size-10 rounded-xl" : "size-12"}`} aria-hidden="true">
        {icon}
      </span>
      <p className={`page-eyebrow ${compact ? "mt-3" : "mt-4"}`}>{eyebrow}</p>
      <h3 className={`mt-1 font-display font-semibold text-navy ${compact ? "text-sm" : "text-base"}`}>{title}</h3>
      <p className={`mx-auto mt-1.5 max-w-sm text-xs leading-5 text-slate-600`}>{text}</p>
      {action && <div className="mt-4">{action}</div>}
      {!compact && (
        <div className="mx-auto mt-6 flex max-w-48 items-center justify-center gap-2" aria-hidden="true">
          <span className="h-1.5 flex-1 rounded-full bg-blue-200/80" />
          <span className="size-2 rounded-full bg-slate-500" />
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
    goals: "Set outcomes and break them into manageable milestones.",
    attendance: "Record check-ins, breaks, and your working hours.",
    calendar: "See deadlines, workdays, milestones, and events together.",
    skills: "Track your learning, self-assess skills, and connect them to practical evidence."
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
    <section className="relative isolate grid gap-8 overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9 lg:grid-cols-[1.1fr_0.9fr] lg:items-center" aria-labelledby="internship-prerequisite-title">
      <span className="absolute -right-10 -top-14 -z-10 size-52 rounded-full bg-slate-100/60 blur-3xl" aria-hidden="true" />
      <div className="max-w-xl">
        <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-white text-blue-800 shadow-sm ring-1 ring-blue-100">
          {internshipReadyToStart ? <BriefcaseBusiness size={21} aria-hidden="true" /> : <Sparkles size={21} aria-hidden="true" />}
        </span>
        <p className="page-eyebrow mt-5">
          {internshipReadyToStart ? "Ready when you are" : hasInternships ? "Your next step" : "A workspace for your progress"}
        </p>
        <h1 id="internship-prerequisite-title" className="page-title mt-1 max-w-2xl text-navy">
          {title}
        </h1>
        <p className="page-description mt-2">{description}</p>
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
        <p className="page-eyebrow sm:col-span-3 lg:col-span-1">When your workspace is ready</p>
        <div className="flex items-center gap-3 rounded-xl bg-white/80 p-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-800"><BookOpen size={16} aria-hidden="true" /></span>
          <span><span className="block text-xs font-semibold text-navy">Capture the day</span><span className="mt-0.5 block text-[10px] text-slate-500">Journal and activities</span></span>
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-white/80 p-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-800"><ListTodo size={16} aria-hidden="true" /></span>
          <span><span className="block text-xs font-semibold text-navy">Keep work moving</span><span className="mt-0.5 block text-xs text-slate-500">Tasks and next steps</span></span>
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-white/80 p-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-800"><CalendarDays size={16} aria-hidden="true" /></span>
          <span><span className="block text-xs font-semibold text-navy">Notice your progress</span><span className="mt-0.5 block text-xs text-slate-500">Attendance and real trends</span></span>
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

function emptyDailyLog(businessDate: string, timezone: string, revision = 0): DailyLog {
  return {
    businessDate,
    timezone,
    title: "",
    summary: "",
    body: "",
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
    recordedAt: null,
    submittedAt: null,
    isLate: false,
    editCount: 0,
    revision
  };
}

function loadJournalRecovery(
  key: string,
  log: DailyLog | null,
  businessDate: string,
  timezone: string
): { draft: DailyLog; recovered: boolean; staleDraft: DailyLog | null; storageError: string } {
  const current = log ?? emptyDailyLog(businessDate, timezone);
  try {
    const stored = window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key);
    if (!stored) return { draft: current, recovered: false, staleDraft: null, storageError: "" };
    const parsed: unknown = JSON.parse(stored);
    if (!isStoredJournalDraft(parsed) || parsed.businessDate !== businessDate) {
      return { draft: current, recovered: false, staleDraft: null, storageError: "" };
    }
    if (parsed.revision === current.revision) {
      return { draft: { ...current, ...parsed, timezone }, recovered: true, staleDraft: null, storageError: "" };
    }
    return { draft: current, recovered: false, staleDraft: { ...current, ...parsed, timezone }, storageError: "" };
  } catch (reason) {
    return {
      draft: current,
      recovered: false,
      staleDraft: null,
      storageError: readableError(reason, "Local journal recovery could not be read.")
    };
  }
}

function isStoredJournalDraft(value: unknown): value is DailyLog {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  const stringLimits: Record<string, number> = {
    businessDate: 10,
    timezone: 100,
    title: 160,
    summary: 2000,
    body: 20000,
    priorities: 3000,
    accomplishments: 5000,
    learning: 5000,
    challenges: 5000,
    solutions: 5000,
    reflection: 10000,
    achievements: 5000,
    tomorrowFocus: 3000
  };
  const listLimits: Record<string, { count: number; length: number }> = {
    tags: { count: 20, length: 40 },
    relatedTaskIds: { count: 50, length: 128 },
    relatedSkillIds: { count: 50, length: 128 },
    relatedGoalIds: { count: 50, length: 128 },
    relatedEventIds: { count: 50, length: 128 }
  };
  return Object.entries(stringLimits).every(([key, maximum]) =>
    typeof record[key] === "string" && record[key].length <= maximum)
    && Object.entries(listLimits).every(([key, limits]) =>
      Array.isArray(record[key])
      && record[key].length <= limits.count
      && (record[key] as unknown[]).every((item) => typeof item === "string" && item.length <= limits.length))
    && Number.isInteger(record.revision)
    && Number(record.revision) >= 0
    && isDateOnly(String(record.businessDate))
    && (record.status === "draft" || record.status === "published");
}

function journalFingerprint(log: DailyLog): string {
  return JSON.stringify({ ...log, revision: 0 });
}

function readableError(reason: unknown, fallback: string): string {
  return reason instanceof Error ? reason.message : fallback;
}

function isActivityCategory(value: string): value is ActivityCategory {
  return value === "development" || value === "meeting" || value === "learning" || value === "testing" || value === "unplanned";
}

function isTaskPriority(value: string): value is TaskPriority {
  return value === "low" || value === "medium" || value === "high" || value === "urgent";
}

function isTaskSource(value: string): value is TaskSource {
  return value === "supervisor" || value === "teamMember" || value === "self" || value === "other";
}

function isTaskStatus(value: string): value is TaskStatus {
  return value === "todo" || value === "inProgress" || value === "blocked"
    || value === "review" || value === "done" || value === "cancelled";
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

function formatTimeInput(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("hour") ?? "00"}:${values.get("minute") ?? "00"}`;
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
