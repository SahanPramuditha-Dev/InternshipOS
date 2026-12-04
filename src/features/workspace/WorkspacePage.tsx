import { lazy, Suspense, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import {
  ArrowRight,
  Archive,
  AlertTriangle,
  Bell,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  Clock3,
  Download,
  LayoutDashboard,
  ListTodo,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings2,
  Sparkles,
  Trash2
} from "lucide-react";
import { getFirebaseClient } from "../../lib/firebase/client";
import { ThemeControl } from "../../app/theme/ThemeControl";
import { MobileBottomNavigation } from "../../app/MobileBottomNavigation";
import { NotificationBell } from "../notifications/NotificationBell";
import { useAuth } from "../auth/AuthProvider";
import { reauthenticateForAccountDeletion, readableAuthError } from "../auth/authActions";
import { downloadAccountExport, exportAccountData, requestAccountDeletion } from "../account/accountService";
import { getUserProfile, updateUserProfile } from "../auth/profile";
import {
  listInternships,
  saveInternship,
  transitionInternship,
  type Internship,
  type InternshipInput
} from "../internship/internshipService";
import { InternshipWorkspace } from "./InternshipWorkspace";
import { InternshipHistoryView } from "./InternshipHistoryView";
import {
  listActivities,
  listAttendanceDays,
  listDailyLogs,
  listTasks,
  type Activity,
  type AttendanceDay,
  type DailyLog,
  type Task
} from "../productivity/productivityService";

const localToday = new Date();
const dateToday = `${localToday.getFullYear()}-${String(localToday.getMonth() + 1).padStart(2, "0")}-${String(localToday.getDate()).padStart(2, "0")}`;
const initialInternshipCursor: QueryDocumentSnapshot | null = null;
const WeeklyHoursChart = lazy(async () => {
  const charts = await import("../productivity/DashboardCharts");
  return { default: charts.WeeklyHoursChart };
});
const emptyInternship: InternshipInput = {
  company: "",
  logoURL: "",
  position: "",
  department: "",
  location: "",
  type: "Internship",
  startDate: dateToday,
  endDate: "",
  plannedEndDate: "",
  scheduledWeekdays: [1, 2, 3, 4, 5],
  workingHoursPerDay: 8,
  startTime: "09:00",
  endTime: "17:00",
  breakDurationMinutes: 0,
  timezone: "UTC",
  workArrangement: "onsite",
  supervisor: { name: "", position: "", department: "", email: "", phone: "" },
  universityCoordinator: { name: "", position: "", department: "", email: "", phone: "" },
  objectives: "",
  description: ""
};

export function WorkspacePage({ historyOnly = false }: { historyOnly?: boolean }) {
  const { user, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [formMode, setFormMode] = useState<"new" | Internship | null>(null);
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [completionInternship, setCompletionInternship] = useState<Internship | null>(null);
  const [completionNote, setCompletionNote] = useState("");
  const [completionDate, setCompletionDate] = useState(dateToday);
  const [statusConfirmation, setStatusConfirmation] = useState<{
    internship: Internship;
    status: "active" | "archived" | "cancelled";
  } | null>(null);
  const [historyFilter, setHistoryFilter] = useState<"all" | "active" | "upcoming" | "past">("all");
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [signOutError, setSignOutError] = useState("");
  const [deletionDialogOpen, setDeletionDialogOpen] = useState(false);
  const [deletionConfirmation, setDeletionConfirmation] = useState("");
  const [deletionPassword, setDeletionPassword] = useState("");
  const [deletionError, setDeletionError] = useState("");
  const [exportError, setExportError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const deletionDialogRef = useRef<HTMLDialogElement>(null);
  const completionDialogRef = useRef<HTMLDialogElement>(null);
  const statusDialogRef = useRef<HTMLDialogElement>(null);

  const profileQuery = useQuery({
    queryKey: ["profile", user?.uid],
    enabled: Boolean(user),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      return getUserProfile(firestore, user.uid);
    }
  });
  const internshipsQuery = useInfiniteQuery({
    queryKey: ["internships", user?.uid],
    initialPageParam: initialInternshipCursor,
    enabled: Boolean(user),
    queryFn: async ({ pageParam }) => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      return listInternships(firestore, user.uid, pageParam);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor
  });

  const profile = profileQuery.data;
  const internships = internshipsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const activeInternshipId = profile?.activeInternshipId ?? null;
  const activeInternship = internships.find((internship) => internship.id === activeInternshipId);
  const contextInternship = activeInternship ?? internships.find((internship) => internship.status === "notStarted");
  const workspaceInternship = historyOnly
    ? internships.find((internship) => internship.id === selectedWorkspaceId && (internship.status === "completed" || internship.status === "archived"))
    : internships.find((internship) => internship.id === selectedWorkspaceId) ?? contextInternship;
  const historicalInternshipCount = internships.filter((internship) => internship.status === "completed" || internship.status === "archived").length;
  const filteredInternships = internships.filter((internship) => {
    if (historyFilter === "active") return internship.status === "active";
    if (historyFilter === "upcoming") return internship.status === "notStarted";
    if (historyFilter === "past") return internship.status === "completed" || internship.status === "archived" || internship.status === "cancelled";
    return true;
  });
  const historyFilters: Array<{ id: typeof historyFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: internships.length },
    { id: "active", label: "Active", count: internships.filter((item) => item.status === "active").length },
    { id: "upcoming", label: "Upcoming", count: internships.filter((item) => item.status === "notStarted").length },
    { id: "past", label: "Past", count: internships.filter((item) => item.status === "completed" || item.status === "archived" || item.status === "cancelled").length }
  ];
  const activeInternshipToday = dateInTimezone(new Date(), activeInternship?.timezone || profile?.timezone || "UTC");
  const progressStartDate = shiftDate(activeInternshipToday, -6);
  const workspaceProgressQuery = useQuery({
    queryKey: ["workspace-progress", user?.uid, activeInternship?.id, activeInternshipToday],
    enabled: Boolean(user && activeInternship && !historyOnly),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user || !activeInternship) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      const [activities, logs, tasks, attendanceDays] = await Promise.all([
        listActivities(firestore, user.uid, activeInternship.id, progressStartDate, activeInternshipToday),
        listDailyLogs(firestore, user.uid, activeInternship.id, progressStartDate, activeInternshipToday),
        listTasks(firestore, user.uid, activeInternship.id),
        listAttendanceDays(firestore, user.uid, activeInternship.id, progressStartDate, activeInternshipToday)
      ]);
      return { activities, logs, tasks, attendanceDays };
    }
  });

  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const formData = new FormData(event.currentTarget);
    const correctionReason = String(formData.get("correctionReason") ?? "");
    if (formMode && formMode !== "new" && !correctionReason.trim()) {
      const correctionReasonField = event.currentTarget.elements.namedItem("correctionReason");
      if (correctionReasonField instanceof HTMLTextAreaElement) {
        correctionReasonField.setAttribute("aria-invalid", "true");
        correctionReasonField.focus();
      }
      setFormError("Add a short reason for this internship correction.");
      return;
    }
    setSaving(true);
    setFormError("");
    const workArrangement = String(formData.get("workArrangement") ?? "");
    if (!isWorkArrangement(workArrangement)) {
      setSaving(false);
      setFormError("Choose a valid work arrangement.");
      return;
    }
    const input: InternshipInput = {
      company: String(formData.get("company") ?? ""),
      logoURL: String(formData.get("logoURL") ?? ""),
      position: String(formData.get("position") ?? ""),
      department: String(formData.get("department") ?? ""),
      location: String(formData.get("location") ?? ""),
      type: String(formData.get("type") ?? ""),
      startDate: String(formData.get("startDate") ?? ""),
      endDate: String(formData.get("endDate") ?? ""),
      plannedEndDate: String(formData.get("plannedEndDate") ?? ""),
      scheduledWeekdays: formData.getAll("scheduledWeekdays").map(Number),
      workingHoursPerDay: Number(formData.get("workingHoursPerDay")),
      startTime: String(formData.get("startTime") ?? ""),
      endTime: String(formData.get("endTime") ?? ""),
      breakDurationMinutes: Number(formData.get("breakDurationMinutes")),
      timezone: String(formData.get("timezone") ?? profile?.timezone ?? "UTC"),
      workArrangement,
      supervisor: {
        name: String(formData.get("supervisorName") ?? ""),
        position: String(formData.get("supervisorPosition") ?? ""),
        department: String(formData.get("supervisorDepartment") ?? ""),
        email: String(formData.get("supervisorEmail") ?? ""),
        phone: String(formData.get("supervisorPhone") ?? "")
      },
      universityCoordinator: {
        name: String(formData.get("coordinatorName") ?? ""),
        position: String(formData.get("coordinatorPosition") ?? ""),
        department: String(formData.get("coordinatorDepartment") ?? ""),
        email: String(formData.get("coordinatorEmail") ?? ""),
        phone: String(formData.get("coordinatorPhone") ?? "")
      },
      objectives: String(formData.get("objectives") ?? ""),
      description: String(formData.get("description") ?? "")
    };
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      const firestore = await client.getFirestore();
      const internshipId = formMode && formMode !== "new" ? formMode.id : undefined;
      await saveInternship(
        firestore,
        user.uid,
        input,
        internshipId,
        correctionReason
      );
      setFormMode(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["internships", user.uid] }),
        queryClient.invalidateQueries({ queryKey: ["productivity", user.uid] }),
        queryClient.invalidateQueries({ queryKey: ["internship-workspace-details", user.uid] })
      ]);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "The internship could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(internship: Internship, status: "active" | "completed" | "archived" | "cancelled", reason?: string, actualEndDate?: string): Promise<boolean> {
    if (!user) return false;
    setActionError("");
    setStatusSaving(true);
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      const firestore = await client.getFirestore();
      await transitionInternship(firestore, user.uid, internship.id, status, reason, actualEndDate);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["internships", user.uid] }),
        queryClient.invalidateQueries({ queryKey: ["profile", user.uid] })
      ]);
      return true;
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "The internship status could not be changed.");
      return false;
    } finally {
      setStatusSaving(false);
    }
  }

  async function completeInternship(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!completionInternship) return;
    const completed = await changeStatus(completionInternship, "completed", completionNote, completionDate);
    if (completed) {
      setCompletionInternship(null);
      setCompletionNote("");
    }
  }

  async function confirmStatusChange() {
    if (!statusConfirmation) return;
    const { internship, status } = statusConfirmation;
    const reason = status === "cancelled" ? "Cancelled before the internship started." : undefined;
    const changed = await changeStatus(internship, status, reason);
    if (changed) setStatusConfirmation(null);
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !profile) return;
    setSaving(true);
    setProfileError("");
    const formData = new FormData(event.currentTarget);
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      const firestore = await client.getFirestore();
      await updateUserProfile(firestore, user.uid, {
        displayName: String(formData.get("displayName") ?? ""),
        timezone: String(formData.get("timezone") ?? "")
      });
      await queryClient.invalidateQueries({ queryKey: ["profile", user.uid] });
      setEditingProfile(false);
    } catch (reason) {
      setProfileError(reason instanceof Error ? reason.message : "The profile could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    setSignOutError("");
    try {
      await signOut();
      queryClient.clear();
    } catch (reason) {
      setSignOutError(reason instanceof Error ? reason.message : "Could not sign out. Please try again.");
    }
  }

  async function exportData() {
    if (!user) return;
    setExportError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      const firestore = await client.getFirestore();
      const data = await exportAccountData(firestore, user.uid);
      downloadAccountExport(data);
    } catch (reason) {
      setExportError(reason instanceof Error ? reason.message : "Your account data could not be exported.");
    }
  }

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    setDeletionError("");
    if (deletionConfirmation !== "DELETE") {
      setDeletionError("Type DELETE exactly to confirm account removal.");
      return;
    }

    setDeleting(true);
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      await reauthenticateForAccountDeletion(client.auth, deletionPassword);
      const functions = await client.getFunctions();
      await requestAccountDeletion(functions);
      queryClient.clear();
      await signOut();
    } catch (reason) {
      const code = typeof reason === "object" && reason !== null && "code" in reason
        ? String(reason.code)
        : "";
      setDeletionError(code.startsWith("auth/")
        ? readableAuthError(reason)
        : reason instanceof Error ? reason.message : "Account deletion could not be completed.");
    } finally {
      setDeleting(false);
    }
  }

  const isLoading = profileQuery.isLoading || internshipsQuery.isLoading;
  const loadError = profileQuery.error ?? internshipsQuery.error;

  useEffect(() => {
    if (!profileMenuOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !profileMenuRef.current?.contains(event.target)) {
        setProfileMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProfileMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    const dialog = deletionDialogRef.current;
    if (!dialog) return;
    if (deletionDialogOpen && !dialog.open) dialog.showModal();
    if (!deletionDialogOpen && dialog.open) dialog.close();
  }, [deletionDialogOpen]);

  useEffect(() => {
    const dialog = completionDialogRef.current;
    if (!dialog) return;
    if (completionInternship && !dialog.open) dialog.showModal();
    if (!completionInternship && dialog.open) dialog.close();
  }, [completionInternship]);

  useEffect(() => {
    const dialog = statusDialogRef.current;
    if (!dialog) return;
    if (statusConfirmation && !dialog.open) dialog.showModal();
    if (!statusConfirmation && dialog.open) dialog.close();
  }, [statusConfirmation]);

  return (
    <div className="app-shell min-h-screen bg-canvas text-ink">
      <a className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-navy focus:shadow-md" href="#main-content">
        Skip to content
      </a>
      <div className="flex min-h-screen">
        <aside id="workspace-sidebar" className={`app-sidebar sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 lg:flex ${sidebarCollapsed ? "w-[72px]" : "w-64"}`}>
          <div className={`flex min-h-16 items-center border-b border-slate-200 px-3 ${sidebarCollapsed ? "flex-col justify-center gap-1 py-2" : "justify-between"}`}>
            <a className="flex min-w-0 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600" href="/dashboard" aria-label="InternshipOS home" title={sidebarCollapsed ? "InternshipOS" : undefined}>
              <img className="size-9 shrink-0 rounded-xl" src="/internshipos-mark.svg" alt="" aria-hidden="true" />
              {!sidebarCollapsed && <span className="truncate font-display text-sm font-bold tracking-tight">Internship<span className="font-medium text-slate-500">OS</span></span>}
            </a>
            <button
              className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              type="button"
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!sidebarCollapsed}
              aria-controls="workspace-sidebar"
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            >
              {sidebarCollapsed ? <PanelLeftOpen size={17} aria-hidden="true" /> : <PanelLeftClose size={17} aria-hidden="true" />}
            </button>
          </div>
          {!sidebarCollapsed && <p className="px-5 pt-5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Workspace</p>}
          <nav className="grid gap-1 p-3" aria-label="Primary navigation">
            <Link
              className={`flex min-h-10 items-center gap-3 rounded-lg bg-blue-50 px-3 text-sm font-semibold text-blue-800 ${sidebarCollapsed ? "justify-center px-0" : ""}`}
              to={historyOnly ? "/internships/history" : "/internships#internships-heading"}
              aria-label={historyOnly ? "Internship History" : "My Internship"}
              aria-current="page"
              title={sidebarCollapsed ? (historyOnly ? "Internship History" : "My Internship") : undefined}
            >
              <BriefcaseBusiness size={17} aria-hidden="true" />
              {!sidebarCollapsed && <span>{historyOnly ? "History" : "My Internship"}</span>}
            </Link>
            <Link
              className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 ${sidebarCollapsed ? "justify-center px-0" : ""}`}
              to="/dashboard"
              aria-label="Dashboard"
              title={sidebarCollapsed ? "Dashboard" : undefined}
            >
              <LayoutDashboard size={17} aria-hidden="true" />
              {!sidebarCollapsed && <span>Dashboard</span>}
            </Link>
            <Link
              className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 ${sidebarCollapsed ? "justify-center px-0" : ""}`}
              to="/journal"
              aria-label="Daily journal"
              title={sidebarCollapsed ? "Daily journal" : undefined}
            >
              <BookOpen size={17} aria-hidden="true" />
              {!sidebarCollapsed && <span>Daily journal</span>}
            </Link>
            <Link
              className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 ${sidebarCollapsed ? "justify-center px-0" : ""}`}
              to="/tasks"
              aria-label="Tasks"
              title={sidebarCollapsed ? "Tasks" : undefined}
            >
              <ListTodo size={17} aria-hidden="true" />
              {!sidebarCollapsed && <span>Tasks</span>}
            </Link>
            <Link
              className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 ${sidebarCollapsed ? "justify-center px-0" : ""}`}
              to="/attendance"
              aria-label="Attendance"
              title={sidebarCollapsed ? "Attendance" : undefined}
            >
              <CalendarDays size={17} aria-hidden="true" />
              {!sidebarCollapsed && <span>Attendance</span>}
            </Link>
            <Link
              className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 ${sidebarCollapsed ? "justify-center px-0" : ""}`}
              to="/notifications"
              aria-label="Notifications"
              title={sidebarCollapsed ? "Notifications" : undefined}
            >
              <Bell size={17} aria-hidden="true" />
              {!sidebarCollapsed && <span>Notifications</span>}
            </Link>
          </nav>
          <div className={`mt-auto border-t border-slate-200 p-4 ${sidebarCollapsed ? "sr-only" : ""}`}>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              {activeInternship ? "Active internship" : contextInternship ? "Upcoming internship" : "Internship context"}
            </p>
            <p className="mt-1 truncate text-sm font-medium text-slate-700">
              {contextInternship ? `${contextInternship.position} · ${contextInternship.company}` : "No internship added yet"}
            </p>
          </div>
        </aside>

        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          <header className="app-topbar sticky top-0 z-20 border-b border-slate-200 bg-white">
            <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-8 lg:px-8">
              <div className="flex min-w-0 items-center gap-2">
                <a className="flex items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 lg:hidden" href="/dashboard" aria-label="InternshipOS home">
                  <img className="size-9 shrink-0 rounded-xl" src="/internshipos-mark.svg" alt="" aria-hidden="true" />
                  <span className="hidden font-display text-base font-bold tracking-tight sm:inline">Internship<span className="font-medium text-slate-500">OS</span></span>
                </a>
                <p className="hidden truncate text-sm font-semibold text-slate-700 lg:block">My Internship</p>
              </div>
              <div className="flex items-center gap-2">
                {user && <NotificationBell userId={user.uid} />}
                <ThemeControl />
                <div className="relative" ref={profileMenuRef}>
                  <button
                    className="flex min-h-10 items-center gap-2 rounded-lg px-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    type="button"
                    aria-label={profileMenuOpen ? "Close profile menu" : "Open profile menu"}
                    aria-expanded={profileMenuOpen}
                    aria-controls="profile-menu"
                    onClick={() => setProfileMenuOpen((open) => !open)}
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-blue-50 text-sm font-semibold text-blue-800" aria-hidden="true">
                      {(profile?.displayName || user?.email || "U").slice(0, 1).toUpperCase()}
                    </span>
                    <span className="hidden max-w-36 truncate text-sm font-medium text-slate-700 sm:inline">{profile?.displayName || user?.email}</span>
                  </button>
                  {profileMenuOpen && <div id="profile-menu" className="absolute right-0 z-30 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                    <div className="border-b border-slate-200 px-3 py-2">
                      <p className="truncate text-sm font-semibold text-navy">{profile?.displayName || "Your account"}</p>
                      <p className="truncate text-xs text-slate-500">{user?.email}</p>
                    </div>
                    <button
                      className="mt-1 flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-slate-700 hover:bg-slate-50"
                      type="button"
                      onClick={() => {
                        setEditingProfile((value) => !value);
                        setProfileError("");
                        setProfileMenuOpen(false);
                      }}
                    >
                      <Settings2 size={16} aria-hidden="true" />
                      Profile settings
                    </button>
                    <Link
                      className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-slate-700 hover:bg-slate-50"
                      to="/settings/privacy"
                      onClick={() => setProfileMenuOpen(false)}
                    >
                      <Settings2 size={16} aria-hidden="true" />
                      Privacy &amp; data
                    </Link>
                    <Link
                      className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-slate-700 hover:bg-slate-50"
                      to="/settings/notifications"
                      onClick={() => setProfileMenuOpen(false)}
                    >
                      <Settings2 size={16} aria-hidden="true" />
                      Notification preferences
                    </Link>
                    <button className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-slate-700 hover:bg-slate-50" type="button" onClick={() => void handleSignOut()}>
                      <LogOut size={16} aria-hidden="true" />
                      Sign out
                    </button>
                  </div>}
                </div>
              </div>
            </div>
          </header>

      <main id="main-content" className="app-main mx-auto w-full max-w-7xl flex-1 px-5 py-8 pb-24 sm:px-8 sm:py-12 lg:px-8 lg:pb-8">
        {isLoading ? (
          <div className="grid gap-4" role="status" aria-label={historyOnly ? "Loading internship history" : "Loading workspace"}>
            <div className="loading-skeleton h-8 w-64 rounded" />
            <div className="loading-skeleton h-28 rounded-xl" />
            <div className="loading-skeleton h-40 rounded-xl" />
          </div>
        ) : loadError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900" role="alert">
            <p className="font-semibold">{historyOnly ? "Internship history could not be loaded" : "Your workspace could not be loaded"}</p>
            <p className="mt-1">{loadError instanceof Error ? loadError.message : "Check your connection and try again."}</p>
            <button className="mt-4 underline underline-offset-4" type="button" onClick={() => { void profileQuery.refetch(); void internshipsQuery.refetch(); }}>Try again</button>
          </div>
        ) : (
          <>
            <nav className="mb-5 flex items-center gap-2 text-xs text-slate-500" aria-label="Breadcrumb">
              <Link className="hover:text-blue-800 hover:underline" to="/dashboard">Dashboard</Link>
              <span aria-hidden="true">/</span>
              {historyOnly ? <>
                <Link className="hover:text-blue-800 hover:underline" to="/internships">My Internship</Link>
                <span aria-hidden="true">/</span>
                <span className="font-semibold text-slate-700" aria-current="page">History</span>
              </> : <span className="font-semibold text-slate-700" aria-current="page">My Internship</span>}
            </nav>
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <p className="text-[11px] font-bold tracking-[0.16em] text-blue-800">{historyOnly ? "YOUR PAST PLACEMENTS" : "YOUR WORKSPACE"}</p>
                <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-navy sm:text-4xl">{historyOnly ? "Internship History" : "My Internship"}</h1>
                <p className="mt-2 text-sm text-slate-600">{historyOnly ? "Review completed and archived placements and open their saved workspaces." : "Manage your placement, objectives, responsibilities, schedule, and professional history."}</p>
              </div>
            {historyOnly
              ? <Link className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50" to="/internships">Back to My Internship</Link>
              : <div className="flex flex-wrap gap-2">
                <Link className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50" to="/internships/history">History <span className="ml-1 text-slate-500">({historicalInternshipCount} loaded)</span></Link>
                <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast hover:bg-accent-action-hover" type="button" onClick={() => { setFormMode("new"); setFormError(""); }}>
                  <Plus size={17} aria-hidden="true" /> Add internship
                </button>
              </div>}
            </div>

            {historyOnly ? (
            <>
              <InternshipHistoryView
                internships={internships}
                selectedInternshipId={workspaceInternship?.id ?? null}
                hasNextPage={Boolean(internshipsQuery.hasNextPage)}
                isFetchingNextPage={internshipsQuery.isFetchingNextPage}
                onLoadMore={() => void internshipsQuery.fetchNextPage()}
                onOpenDetails={setSelectedWorkspaceId}
              />
              {workspaceInternship && user && (
                <InternshipWorkspace
                  uid={user.uid}
                  internship={workspaceInternship}
                  timezone={workspaceInternship.timezone || profile?.timezone || "UTC"}
                  onEdit={() => { setFormMode(workspaceInternship); setFormError(""); }}
                />
              )}
            </>
            ) : (
            <>
            {workspaceInternship && user && (
              <>
                <InternshipWorkspace
                  uid={user.uid}
                  internship={workspaceInternship}
                  timezone={workspaceInternship.timezone || profile?.timezone || "UTC"}
                  summary={activeInternship?.id === workspaceInternship.id ? workspaceProgressQuery.data : undefined}
                  onEdit={() => { setFormMode(workspaceInternship); setFormError(""); }}
                />
                {activeInternship?.id === workspaceInternship.id && (
                  <WorkspaceProgress
                    query={workspaceProgressQuery}
                    startDate={progressStartDate}
                    endDate={activeInternshipToday}
                    targetMinutes={activeInternship.workingHoursPerDay * 60}
                    onRetry={() => void workspaceProgressQuery.refetch()}
                  />
                )}
              </>
            )}

            {editingProfile && profile && (
              <>
                <form className="mt-6 grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={(event) => void saveProfile(event)}>
                  <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                    Display name
                    <input className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" name="displayName" required maxLength={80} defaultValue={profile.displayName} />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                    Timezone
                    <input className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" name="timezone" required maxLength={100} defaultValue={profile.timezone} placeholder="America/New_York" />
                  </label>
                  <button className="min-h-11 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast disabled:opacity-60" type="submit" disabled={saving}>Save profile</button>
                  {profileError && <p className="text-sm text-rose-800 sm:col-span-3" role="alert">{profileError}</p>}
                </form>
                <section className="mt-4 flex flex-col justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 p-5 sm:flex-row sm:items-center" aria-labelledby="account-danger-heading">
                  <div>
                    <h2 id="account-danger-heading" className="text-sm font-semibold text-rose-800">Delete account</h2>
                    <p className="mt-1 max-w-2xl text-xs leading-5 text-rose-800">Permanently remove your profile, internship history, and associated records. Export a copy first if you need one.</p>
                  </div>
                  <button className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-800 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700" type="button" onClick={() => { setDeletionError(""); setExportError(""); setDeletionConfirmation(""); setDeletionPassword(""); setDeletionDialogOpen(true); }}>
                    <Trash2 size={15} aria-hidden="true" /> Delete account
                  </button>
                </section>
              </>
            )}

            {actionError && <p className="mt-5 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-900" role="alert">{actionError}</p>}
            {signOutError && <p className="mt-5 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-900" role="alert">{signOutError}</p>}
            {formMode && (
              <InternshipForm
                initial={formMode === "new"
                  ? { ...emptyInternship, timezone: profile?.timezone ?? "UTC" }
                  : { ...formMode, timezone: formMode.timezone || profile?.timezone || "UTC" }}
                error={formError}
                saving={saving}
                onCancel={() => setFormMode(null)}
                onChange={(event) => {
                  if (event.target instanceof HTMLTextAreaElement && event.target.name === "correctionReason") {
                    event.target.removeAttribute("aria-invalid");
                    setFormError("");
                  }
                }}
                onSubmit={(event) => void saveRecord(event)}
              />
            )}

            <section className="mt-8" aria-labelledby="internships-heading">
              <div className="mb-4 flex items-center justify-between">
                <h2 id="internships-heading" className="scroll-mt-20 font-display text-xl font-semibold text-navy">Internships</h2>
                <span className="text-xs text-slate-500">{internships.length} loaded · most recent first</span>
              </div>
              {internships.length === 0 ? (
                <div className="relative isolate grid gap-8 overflow-hidden rounded-3xl border border-blue-100 bg-gradient-to-br from-white via-blue-50/70 to-teal-50/70 p-6 shadow-sm sm:p-9 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
                  <span className="absolute -right-12 -top-16 -z-10 size-56 rounded-full bg-blue-100/60 blur-3xl" aria-hidden="true" />
                  <div className="max-w-xl">
                    <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-white text-blue-800 shadow-sm ring-1 ring-blue-100">
                      <Sparkles size={21} aria-hidden="true" />
                    </span>
                    <p className="mt-5 text-[10px] font-bold uppercase tracking-[0.16em] text-blue-800">Your next chapter</p>
                    <h3 className="mt-1 font-display text-2xl font-semibold tracking-tight text-navy sm:text-3xl">Make this workspace yours.</h3>
                    <p className="mt-2 max-w-lg text-sm leading-6 text-slate-600">Add an internship to bring your work, learning, and progress together. Your history stays here when a placement is complete.</p>
                    <button className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast shadow-sm transition hover:bg-accent-action-hover" type="button" onClick={() => setFormMode("new")}>
                      Add your first internship <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid gap-3 rounded-2xl border border-white/80 bg-white/70 p-4 shadow-sm backdrop-blur-sm sm:grid-cols-3 lg:grid-cols-1">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 sm:col-span-3 lg:col-span-1">A place for your progress</p>
                    <div className="flex items-center gap-3 rounded-xl bg-white/80 p-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-800"><BookOpen size={16} aria-hidden="true" /></span>
                      <span><span className="block text-xs font-semibold text-navy">Daily reflections</span><span className="mt-0.5 block text-[10px] text-slate-500">Keep track of what you learn</span></span>
                    </div>
                    <div className="flex items-center gap-3 rounded-xl bg-white/80 p-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-800"><ListTodo size={16} aria-hidden="true" /></span>
                      <span><span className="block text-xs font-semibold text-navy">Tasks and activities</span><span className="mt-0.5 block text-[10px] text-slate-500">Make the next step visible</span></span>
                    </div>
                    <div className="flex items-center gap-3 rounded-xl bg-white/80 p-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-800"><CalendarDays size={16} aria-hidden="true" /></span>
                      <span><span className="block text-xs font-semibold text-navy">Your own work history</span><span className="mt-0.5 block text-[10px] text-slate-500">Records stay private to you</span></span>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter internships">
                    {historyFilters.map((filter) => (
                      <button
                        key={filter.id}
                        className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-xs font-semibold transition-colors ${historyFilter === filter.id ? "border-blue-700 bg-blue-50 text-blue-900" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
                        type="button"
                        aria-pressed={historyFilter === filter.id}
                        onClick={() => setHistoryFilter(filter.id)}
                      >
                        {filter.label}<span className="tabular-nums text-slate-500">{filter.count}</span>
                      </button>
                    ))}
                  </div>
                  {filteredInternships.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 px-5 py-8 text-center">
                      <p className="text-sm font-semibold text-navy">No {historyFilter === "past" ? "past" : historyFilter} internships yet</p>
                      <p className="mt-1 text-xs text-slate-600">Internships in this view will appear here when their status changes.</p>
                    </div>
                  ) : <div className="grid gap-3">
                  {filteredInternships.map((internship) => (
                    <InternshipCard
                      key={internship.id}
                      internship={internship}
                      canStart={!activeInternshipId}
                      selected={workspaceInternship?.id === internship.id}
                      onEdit={() => { setFormMode(internship); setFormError(""); }}
                      onOpenWorkspace={() => setSelectedWorkspaceId(internship.id)}
                      statusSaving={statusSaving}
                      onTransition={(status) => {
                        if (status === "completed") {
                          setCompletionNote("");
                          setCompletionDate(dateInTimezone(new Date(), internship.timezone || profile?.timezone || "UTC"));
                          setCompletionInternship(internship);
                        } else if (status === "cancelled") {
                          setActionError("");
                          setStatusConfirmation({ internship, status });
                        } else if (status === "archived") {
                          setActionError("");
                          setStatusConfirmation({ internship, status });
                        } else if (status === "active") {
                          setActionError("");
                          setStatusConfirmation({ internship, status });
                        } else {
                          void changeStatus(internship, status);
                        }
                      }}
                    />
                  ))}
                  </div>}
                </>
              )}
              {internshipsQuery.hasNextPage && (
                <button className="mt-4 min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-white disabled:opacity-60" type="button" disabled={internshipsQuery.isFetchingNextPage} onClick={() => void internshipsQuery.fetchNextPage()}>
                  {internshipsQuery.isFetchingNextPage ? "Loading…" : "Load older internships"}
                </button>
              )}
            </section>

              </>
            )}
          </>
        )}
      </main>
          <footer className="app-footer mx-auto w-full max-w-7xl border-t border-slate-200/80 px-5 py-5 text-[11px] text-slate-500 sm:px-8 lg:px-8">Private workspace · Sign out on shared devices</footer>
        </div>
      </div>
      <MobileBottomNavigation />
      <dialog
        ref={completionDialogRef}
        className="m-0 h-dvh max-h-dvh w-full max-w-full overflow-y-auto bg-transparent p-0 backdrop:bg-slate-950/55 sm:m-auto sm:h-auto sm:max-h-[calc(100dvh-3rem)] sm:max-w-lg sm:rounded-2xl"
        aria-labelledby="complete-internship-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!statusSaving) setCompletionInternship(null);
        }}
        onClose={() => {
          if (!statusSaving) setCompletionInternship(null);
        }}
      >
        <form className="min-h-full bg-white p-5 sm:min-h-0 sm:rounded-2xl sm:p-6" onSubmit={(event) => void completeInternship(event)}>
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800"><Check size={18} aria-hidden="true" /></span>
            <div>
              <h2 id="complete-internship-title" className="font-display text-lg font-semibold text-navy">Complete this internship?</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {completionInternship ? `${completionInternship.position} at ${completionInternship.company} will move to your past internships.` : "This internship will move to your past internships."}
              </p>
            </div>
          </div>
          <label className="mt-5 grid gap-1.5 text-sm font-medium text-slate-700">
            Actual completion date
            <input
              className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              type="date"
              value={completionDate}
              min={completionInternship?.startDate}
              max={dateInTimezone(new Date(), completionInternship?.timezone || profile?.timezone || "UTC")}
              onChange={(event) => setCompletionDate(event.target.value)}
              required
            />
            <span className="text-xs font-normal text-slate-500">This date may differ from the expected end date.</span>
          </label>
          <label className="mt-5 grid gap-1.5 text-sm font-medium text-slate-700">
            A short reflection or outcome
            <textarea
              className="min-h-28 rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              value={completionNote}
              onChange={(event) => setCompletionNote(event.target.value)}
              minLength={10}
              maxLength={500}
              required
              placeholder="What did you learn, contribute, or achieve?"
              aria-describedby="completion-note-help"
            />
            <span id="completion-note-help" className="text-xs font-normal text-slate-500">Saved with the status-change history. 10–500 characters.</span>
          </label>
          {actionError && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{actionError}</p>}
          <div className="mt-5 flex flex-col-reverse justify-end gap-2 sm:flex-row">
            <button className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="button" disabled={statusSaving} onClick={() => setCompletionInternship(null)}>Keep active</button>
            <button className="min-h-10 rounded-lg bg-teal-action px-4 text-sm font-semibold text-teal-contrast hover:bg-teal-action-hover disabled:cursor-wait disabled:opacity-60" type="submit" disabled={statusSaving || completionNote.trim().length < 10}>
              {statusSaving ? "Saving completion…" : "Complete internship"}
            </button>
          </div>
        </form>
      </dialog>
      <dialog
        ref={statusDialogRef}
        className="m-0 h-dvh max-h-dvh w-full max-w-full overflow-y-auto bg-transparent p-0 backdrop:bg-slate-950/55 sm:m-auto sm:h-auto sm:max-h-[calc(100dvh-3rem)] sm:max-w-lg sm:rounded-2xl"
        aria-labelledby="internship-status-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!statusSaving) setStatusConfirmation(null);
        }}
        onClose={() => {
          if (!statusSaving) setStatusConfirmation(null);
        }}
      >
        <div className="min-h-full bg-white p-5 sm:min-h-0 sm:rounded-2xl sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700"><AlertTriangle size={18} aria-hidden="true" /></span>
            <div>
              <h2 id="internship-status-title" className="font-display text-lg font-semibold text-navy">
                {statusConfirmation?.status === "active" ? "Start this internship?"
                  : statusConfirmation?.status === "archived" ? "Archive this internship?"
                    : "Cancel this internship?"}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {statusConfirmation?.status === "active" ? `Start ${statusConfirmation.internship.position} at ${statusConfirmation.internship.company}?`
                  : statusConfirmation?.status === "archived" ? `Archive ${statusConfirmation.internship.position} at ${statusConfirmation.internship.company}? Its records will remain available in your history.`
                    : `Cancel ${statusConfirmation?.internship.position} at ${statusConfirmation?.internship.company}? The internship and related records will remain in your history.`}
              </p>
            </div>
          </div>
          {actionError && <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{actionError}</p>}
          <div className="mt-6 flex flex-col-reverse justify-end gap-2 sm:flex-row">
            <button className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="button" disabled={statusSaving} onClick={() => setStatusConfirmation(null)}>Go back</button>
            <button className="min-h-10 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast hover:bg-accent-action-hover disabled:cursor-wait disabled:opacity-60" type="button" disabled={statusSaving || !statusConfirmation} onClick={() => void confirmStatusChange()}>
              {statusSaving ? "Saving…" : statusConfirmation?.status === "active" ? "Start internship" : statusConfirmation?.status === "archived" ? "Archive internship" : "Cancel internship"}
            </button>
          </div>
        </div>
      </dialog>
      <dialog
        ref={deletionDialogRef}
        className="m-0 h-dvh max-h-dvh w-full max-w-full overflow-y-auto bg-transparent p-0 backdrop:bg-slate-950/55 sm:m-auto sm:h-auto sm:max-h-[calc(100dvh-3rem)] sm:max-w-lg sm:rounded-2xl"
        aria-labelledby="delete-account-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!deleting) setDeletionDialogOpen(false);
        }}
        onClose={() => setDeletionDialogOpen(false)}
      >
        <div className="min-h-full bg-white p-5 sm:min-h-0 sm:rounded-2xl sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-800"><AlertTriangle size={18} aria-hidden="true" /></span>
            <div>
              <h2 id="delete-account-title" className="font-display text-lg font-semibold text-navy">Permanently delete your account?</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">This removes your profile and all InternshipOS records. This action cannot be undone. You’ll be asked to reauthenticate before deletion starts.</p>
            </div>
          </div>
          <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-700">Download a copy first</p>
            <p className="mt-1 text-xs leading-5 text-slate-600">The JSON export contains your profile, internship records, journal, activities, tasks, attendance, and notifications.</p>
            <button className="mt-3 inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="button" onClick={() => void exportData()} disabled={deleting}>
              <Download size={14} aria-hidden="true" /> Download account data
            </button>
            {exportError && <p className="mt-2 text-xs text-rose-800" role="alert">{exportError}</p>}
          </div>
          <form className="mt-5 grid gap-4" onSubmit={(event) => void deleteAccount(event)}>
            {user?.providerData.some((provider) => provider.providerId === "password") && (
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Current password
                <input className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" type="password" autoComplete="current-password" value={deletionPassword} onChange={(event) => setDeletionPassword(event.target.value)} required />
              </label>
            )}
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
              Type DELETE to confirm
              <input className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" value={deletionConfirmation} onChange={(event) => setDeletionConfirmation(event.target.value)} autoComplete="off" required />
            </label>
            {deletionError && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{deletionError}</p>}
            <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
              <button className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="button" disabled={deleting} onClick={() => setDeletionDialogOpen(false)}>Cancel</button>
              <button className="min-h-10 rounded-lg bg-rose-800 px-4 text-sm font-semibold text-white hover:bg-rose-900 disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={deleting || deletionConfirmation !== "DELETE"}>
                {deleting ? "Deleting account…" : "Delete permanently"}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </div>
  );
}

function InternshipForm({
  initial,
  error,
  saving,
  onCancel,
  onChange,
  onSubmit
}: {
  initial: InternshipInput;
  error: string;
  saving: boolean;
  onCancel: () => void;
  onChange: (event: ChangeEvent<HTMLFormElement>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const correctionReasonInvalid = error === "Add a short reason for this internship correction.";

  return (
    <form className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7" onSubmit={onSubmit} onChange={onChange}>
      <div className="mb-6 flex items-start gap-3 border-b border-slate-200 pb-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-800">
          <BriefcaseBusiness size={20} aria-hidden="true" />
        </span>
        <div>
          <p className="text-[10px] font-bold tracking-[0.16em] text-blue-800">INTERNSHIP DETAILS</p>
          <h2 className="mt-1 font-display text-xl font-semibold tracking-tight text-navy">{ "id" in initial ? "Edit internship" : "Add internship"}</h2>
          <p className="mt-1 text-sm leading-5 text-slate-600">Keep your placement details accurate. You can update them at any time.</p>
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Company" name="company" required maxLength={120} defaultValue={initial.company} />
        <Field label="Position" name="position" required maxLength={120} defaultValue={initial.position} />
        <Field label="Department" name="department" maxLength={120} defaultValue={initial.department} />
        <Field label="Location (optional)" name="location" maxLength={160} defaultValue={initial.location} />
        <Field label="Internship type" name="type" required maxLength={80} defaultValue={initial.type} />
        <Field label="Company logo URL (optional)" name="logoURL" type="url" maxLength={2048} defaultValue={initial.logoURL} />
        <Field label="Start date" name="startDate" type="date" required defaultValue={initial.startDate} />
        <Field label="Expected end date" name="endDate" type="date" required defaultValue={initial.endDate} />
        <input type="hidden" name="plannedEndDate" value={initial.plannedEndDate || initial.endDate} readOnly />
        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          Work arrangement
          <select className={fieldControlClass} name="workArrangement" defaultValue={initial.workArrangement}>
            <option value="onsite">On-site</option>
            <option value="hybrid">Hybrid</option>
            <option value="remote">Remote</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          Hours per scheduled workday
          <input className={fieldControlClass} name="workingHoursPerDay" type="number" min="0.25" max="24" step="0.25" required defaultValue={initial.workingHoursPerDay} />
        </label>
        <Field label="Scheduled start time" name="startTime" type="time" required defaultValue={initial.startTime} />
        <Field label="Scheduled end time" name="endTime" type="time" required defaultValue={initial.endTime} />
        <Field label="Planned break (minutes)" name="breakDurationMinutes" type="number" required defaultValue={String(initial.breakDurationMinutes)} />
        <Field label="Internship timezone" name="timezone" required maxLength={100} defaultValue={initial.timezone} />
        <fieldset className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:col-span-2">
          <legend className="px-1 text-sm font-semibold text-slate-700">Scheduled weekdays</legend>
          <p className="mb-3 text-xs leading-5 text-slate-500">Choose the days you normally work.</p>
          <div className="flex flex-wrap gap-2">
            {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((day, value) => (
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 has-[:checked]:border-blue-300 has-[:checked]:bg-blue-50 has-[:checked]:font-medium has-[:checked]:text-blue-800" key={day}>
                <input className="size-4 accent-blue-700" type="checkbox" name="scheduledWeekdays" value={value} defaultChecked={initial.scheduledWeekdays.includes(value)} />
                <span>{day}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <ContactFields label="Supervisor" prefix="supervisor" value={initial.supervisor} />
        <ContactFields label="University coordinator" prefix="coordinator" value={initial.universityCoordinator} />
        <label className="grid gap-1.5 text-sm font-medium text-slate-700 sm:col-span-2">
          Objectives and expectations
          <textarea className={fieldTextAreaClass} name="objectives" rows={3} maxLength={3000} defaultValue={initial.objectives} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-slate-700 sm:col-span-2">
          Description
          <textarea className={fieldTextAreaClass} name="description" rows={3} maxLength={1000} defaultValue={initial.description} />
        </label>
        {"id" in initial && (
          <div className="grid gap-2 rounded-xl border border-amber-200 bg-amber-50/60 p-4 sm:col-span-2">
            <label className="grid gap-1.5 text-sm font-semibold text-slate-800" htmlFor="correction-reason">
              <span>Reason for this correction <span className="text-rose-700">Required</span></span>
              <textarea
                className={`${fieldTextAreaClass} ${correctionReasonInvalid ? "border-rose-400 focus:border-rose-500 focus:ring-rose-100" : ""}`}
                id="correction-reason"
                name="correctionReason"
                rows={2}
                maxLength={500}
                aria-invalid={correctionReasonInvalid ? true : undefined}
                aria-describedby={correctionReasonInvalid ? "internship-form-error" : undefined}
              />
            </label>
            <p className="text-xs leading-5 text-slate-600">This note is saved with the revision history.</p>
            {correctionReasonInvalid && <p id="internship-form-error" className="text-sm text-rose-800" role="alert">{error}</p>}
          </div>
        )}
      </div>
      {error && !correctionReasonInvalid && <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{error}</p>}
      <div className="mt-6 flex flex-col-reverse justify-between gap-3 border-t border-slate-200 pt-5 sm:flex-row">
        <p className="self-center text-xs text-slate-500">Your information is private to your account.</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <button className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600" type="button" onClick={onCancel}>Cancel</button>
          <button className="min-h-11 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={saving}>{saving ? "Saving…" : "Save internship"}</button>
        </div>
      </div>
    </form>
  );
}

const fieldControlClass = "min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal text-slate-700 shadow-sm outline-none transition-colors placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100";
const fieldTextAreaClass = "min-h-28 w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal leading-6 text-slate-700 shadow-sm outline-none transition-colors placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

function Field({
  label,
  name,
  type = "text",
  required = false,
  maxLength,
  defaultValue
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  maxLength?: number;
  defaultValue: string;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium text-slate-700">
      <span className={required ? "after:ml-1 after:font-bold after:text-rose-700 after:content-['*']" : ""}>{label}</span>
      <input className={fieldControlClass} name={name} type={type} required={required} maxLength={maxLength} defaultValue={defaultValue} />
    </label>
  );
}

function ContactFields({
  label,
  prefix,
  value
}: {
  label: string;
  prefix: "supervisor" | "coordinator";
  value: InternshipInput["supervisor"];
}) {
  return (
    <fieldset className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:col-span-2 sm:grid-cols-2 lg:grid-cols-5">
      <legend className="px-1 text-sm font-medium text-slate-700">{label} (optional)</legend>
      <Field label="Name" name={`${prefix}Name`} maxLength={120} defaultValue={value.name} />
      <Field label="Position / job title" name={`${prefix}Position`} maxLength={120} defaultValue={value.position ?? ""} />
      <Field label="Department" name={`${prefix}Department`} maxLength={120} defaultValue={value.department ?? ""} />
      <Field label="Email" name={`${prefix}Email`} type="email" maxLength={254} defaultValue={value.email} />
      <Field label="Phone" name={`${prefix}Phone`} type="tel" maxLength={40} defaultValue={value.phone} />
    </fieldset>
  );
}

function InternshipCard({
  internship,
  canStart,
  selected,
  statusSaving,
  onEdit,
  onOpenWorkspace,
  onTransition
}: {
  internship: Internship;
  canStart: boolean;
  selected: boolean;
  statusSaving: boolean;
  onEdit: () => void;
  onOpenWorkspace: () => void;
  onTransition: (status: "active" | "completed" | "archived" | "cancelled") => void;
}) {
  const statusText = internship.status === "notStarted" ? "Upcoming"
    : internship.status === "active" ? "Active"
      : internship.status === "completed" ? "Completed"
        : internship.status === "cancelled" ? "Cancelled" : "Archived";
  const badgeClass = internship.status === "active" ? "bg-teal-50 text-teal-800"
    : internship.status === "completed" ? "bg-blue-50 text-blue-800"
      : internship.status === "archived" || internship.status === "cancelled" ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-800";

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-lg font-semibold text-navy">{internship.position}</h3>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${badgeClass}`}>{statusText}</span>
          </div>
          <p className="mt-1 text-sm font-medium text-slate-700">{internship.company}{internship.department ? ` · ${internship.department}` : ""}{internship.location ? ` · ${internship.location}` : ""}</p>
          <p className="mt-1 text-xs text-slate-500">{internship.type} · {internship.workArrangement} · {internship.scheduledWeekdays.length * internship.workingHoursPerDay} scheduled hours/week{internship.timezone ? ` · ${internship.timezone}` : ""}</p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5"><CalendarDays size={13} aria-hidden="true" />{formatWorkspaceDate(internship.startDate)} – {formatWorkspaceDate(internship.endDate)}</span>
            {internship.status === "active" && <span className="inline-flex items-center gap-1.5"><Clock3 size={13} aria-hidden="true" />In progress</span>}
          </div>
          {internship.description && <p className="mt-3 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-slate-600">{internship.description}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button className="min-h-10 rounded-lg border border-blue-200 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-50" type="button" aria-pressed={selected} onClick={onOpenWorkspace}>{selected ? "Workspace open" : "Open workspace"}</button>
          {(internship.status === "notStarted" || internship.status === "active") && (
            <button className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50" type="button" onClick={onEdit}>Edit</button>
          )}
          {internship.status === "notStarted" && (
            <>
              <button className="min-h-10 rounded-lg bg-accent-action px-3 text-xs font-semibold text-accent-contrast hover:bg-accent-action-hover disabled:opacity-50" type="button" disabled={!canStart || statusSaving} onClick={() => onTransition("active")}>
                {canStart ? "Start internship" : "Finish active internship first"}
              </button>
              <button className="min-h-10 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-50 disabled:opacity-60" type="button" disabled={statusSaving} onClick={() => onTransition("cancelled")}>Cancel planned</button>
            </>
          )}
          {internship.status === "active" && (
            <Link className="inline-flex min-h-10 items-center justify-center rounded-lg border border-blue-200 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-50" to="/dashboard">Open dashboard</Link>
          )}
          {internship.status === "completed" && (
            <button className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="button" disabled={statusSaving} onClick={() => onTransition("archived")}><Archive size={13} aria-hidden="true" />Archive</button>
          )}
          {internship.status === "active" && (
            <button className="min-h-10 rounded-lg bg-teal-action px-3 text-xs font-semibold text-teal-contrast hover:bg-teal-action-hover disabled:opacity-60" type="button" disabled={statusSaving} onClick={() => onTransition("completed")}>Complete</button>
          )}
        </div>
      </div>
    </article>
  );
}

interface WorkspaceProgressData {
  activities: Activity[];
  logs: DailyLog[];
  tasks: Task[];
  attendanceDays: AttendanceDay[];
}

function WorkspaceProgress({
  query,
  startDate,
  endDate,
  targetMinutes,
  onRetry
}: {
  query: { data?: WorkspaceProgressData; isLoading: boolean; error: unknown };
  startDate: string;
  endDate: string;
  targetMinutes: number;
  onRetry: () => void;
}) {
  if (query.isLoading) {
    return (
      <section className="workspace-weekly-progress mt-5" aria-label="Recent progress" role="status">
        <div className="loading-skeleton h-7 w-48 rounded" />
        <div className="loading-skeleton mt-5 h-32 rounded-lg" />
      </section>
    );
  }
  if (query.error) {
    return (
      <section className="workspace-weekly-progress mt-5 text-sm" aria-label="Recent progress" role="alert">
        <p className="font-semibold">Recent progress could not be loaded</p>
        <p className="mt-1">{query.error instanceof Error ? query.error.message : "Check your connection and try again."}</p>
        <button className="mt-3 underline underline-offset-4" type="button" onClick={onRetry}>Try again</button>
      </section>
    );
  }
  if (!query.data) return null;

  const { activities, logs, tasks, attendanceDays } = query.data;
  const dailyMinutes = Array.from({ length: 7 }, (_, index) => {
    const date = shiftDate(startDate, index);
    const total = activities
      .filter((activity) => activity.workDate === date)
      .reduce((sum, activity) => sum + Math.max(0, activity.endAt.toMillis() - activity.startAt.toMillis()) / 60_000, 0);
    return { date, total };
  });
  const totalMinutes = dailyMinutes.reduce((sum, day) => sum + day.total, 0);
  const hoursChartData = dailyMinutes.map(({ date, total }) => ({ date, minutes: total }));
  const recentActivities = [...activities].reverse().slice(0, 3);
  const latestLog = [...logs].reverse()[0];
  const completedTasks = tasks.filter((task) => task.status === "done").length;
  const openTasks = tasks.filter((task) => task.status !== "done" && task.status !== "cancelled").length;

  return (
    <section className="workspace-weekly-progress mt-5" aria-labelledby="recent-progress-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-blue-800">Saved records only</p>
          <h2 id="recent-progress-heading" className="mt-1 font-display text-lg font-semibold text-navy">Your latest progress</h2>
        </div>
        <p className="text-xs text-slate-500">{formatWorkspaceDate(startDate)} – {formatWorkspaceDate(endDate)}</p>
      </div>
      <div className="workspace-progress__content mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(220px,0.6fr)]">
        <article className="workspace-progress__activity">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-700">Activity this week</p>
              <p className="mt-1 font-display text-2xl font-semibold tracking-tight tabular-nums text-navy">{formatWorkspaceDuration(totalMinutes)} <span className="text-xs font-normal text-slate-500">· {activities.length} {activities.length === 1 ? "session" : "sessions"}</span></p>
            </div>
            <Link className="text-xs font-semibold text-blue-800 hover:underline" to="/dashboard">Full dashboard</Link>
          </div>
          {totalMinutes > 0
            ? <Suspense fallback={<div className="chart-loading" role="status">Loading activity chart…</div>}>
              <WeeklyHoursChart data={hoursChartData} targetMinutes={targetMinutes} />
            </Suspense>
            : <div className="workspace-progress__empty-chart">
              <p>No activity recorded this week.</p>
              <Link to="/journal">Add a journal activity</Link>
            </div>}
          {recentActivities.length > 0 && (
            <ul className="workspace-progress__recent mt-4 grid gap-2 pt-3">
              {recentActivities.map((activity) => (
                <li key={activity.id} className="flex min-w-0 items-center justify-between gap-3 text-xs">
                  <span className="truncate font-medium text-slate-700">{activity.title}</span>
                  <span className="shrink-0 text-slate-500">{formatWorkspaceDate(activity.workDate)}</span>
                </li>
              ))}
            </ul>
          )}
        </article>

        <div className="workspace-progress__details grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
          <article className="workspace-progress__detail">
            <div className="flex items-center gap-2">
              <BookOpen size={15} className="text-blue-800" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-slate-700">Journal</h3>
            </div>
            {latestLog ? (
              <>
                <p className="mt-2 text-xs font-medium text-navy">Latest entry · {formatWorkspaceDate(latestLog.businessDate)}</p>
                <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">{latestLog.accomplishments || latestLog.learning || latestLog.reflection || "Entry saved."}</p>
              </>
            ) : <p className="mt-2 text-xs text-slate-600">No journal entries in the last 7 days.</p>}
          </article>
          <article className="workspace-progress__detail">
            <div className="flex items-center gap-2">
              <ListTodo size={15} className="text-teal-800" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-slate-700">Tasks</h3>
            </div>
            <p className="mt-2 text-xs text-slate-600"><span className="font-semibold tabular-nums text-navy">{openTasks}</span> open · <span className="font-semibold tabular-nums text-navy">{completedTasks}</span> completed</p>
          </article>
          <article className="workspace-progress__detail">
            <div className="flex items-center gap-2">
              <CalendarDays size={15} className="text-amber-800" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-slate-700">Attendance</h3>
            </div>
            <p className="mt-2 text-xs text-slate-600"><span className="font-semibold tabular-nums text-navy">{attendanceDays.length}</span> saved day records this week</p>
          </article>
        </div>
      </div>
    </section>
  );
}

function isWorkArrangement(value: string): value is InternshipInput["workArrangement"] {
  return value === "onsite" || value === "hybrid" || value === "remote";
}

function dateInTimezone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
}

function shiftDate(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function formatWorkspaceDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${value}T00:00:00.000Z`));
}

function formatWorkspaceDuration(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = Math.round(minutes % 60);
  return remainingMinutes === 0 ? `${hours}h` : `${hours}h ${remainingMinutes}m`;
}
