import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock3,
  Code2,
  Coffee,
  FileText,
  Flag,
  LayoutDashboard,
  ListTodo,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Timer,
  Video
} from "lucide-react";
import { ThemeControl } from "../../app/theme/ThemeControl";
import { AppSelect } from "../../app/AppSelect";

type Screen = "dashboard" | "journal" | "tasks" | "attendance";
type ActivityCategory = "Development" | "Meeting" | "Learning" | "Testing" | "Unplanned";
type TaskStatus = "To do" | "In progress" | "Review" | "Done";

interface Activity {
  id: number;
  title: string;
  description: string;
  start: string;
  end: string;
  category: ActivityCategory;
  task?: string;
  unplanned?: boolean;
}

interface Task {
  id: number;
  title: string;
  project: string;
  priority: "High" | "Medium" | "Low";
  due: string;
  status: TaskStatus;
}

const initialActivities: Activity[] = [
  { id: 1, title: "Daily team sync", description: "Sprint priorities and API review", start: "09:00", end: "09:25", category: "Meeting" },
  { id: 2, title: "Implement search endpoint", description: "Added pagination and query validation", start: "09:30", end: "11:10", category: "Development", task: "Build search endpoint" },
  { id: 3, title: "Database indexing notes", description: "Compared query plans and documented findings", start: "11:20", end: "12:00", category: "Learning" },
  { id: 4, title: "Search endpoint tests", description: "Covered empty queries and cursor boundaries", start: "13:00", end: "14:15", category: "Testing", task: "Build search endpoint" },
  { id: 5, title: "Investigate staging alert", description: "Checked service logs with the platform team", start: "14:30", end: "15:00", category: "Unplanned", unplanned: true }
];

const initialTasks: Task[] = [
  { id: 1, title: "Build search endpoint", project: "Internship portal", priority: "High", due: "Today", status: "In progress" },
  { id: 2, title: "Document API pagination", project: "Developer documentation", priority: "Medium", due: "Tomorrow", status: "To do" },
  { id: 3, title: "Review database index proposal", project: "Platform improvements", priority: "Low", due: "Fri, Dec 11", status: "Review" },
  { id: 4, title: "Add request validation tests", project: "Internship portal", priority: "Medium", due: "Mon, Dec 14", status: "Done" }
];

const screens: Array<{ id: Screen; label: string; Icon: typeof LayoutDashboard }> = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { id: "journal", label: "Daily Journal", Icon: BookOpen },
  { id: "tasks", label: "Tasks", Icon: ListTodo },
  { id: "attendance", label: "Attendance", Icon: CalendarDays }
];

export function CoreScreensPreview() {
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window !== "undefined" && window.localStorage.getItem("internshipos:sidebar-collapsed") === "true"
  );
  useEffect(() => {
    window.localStorage.setItem("internshipos:sidebar-collapsed", String(sidebarCollapsed));
  }, [sidebarCollapsed]);
  const [activities, setActivities] = useState(initialActivities);
  const [tasks, setTasks] = useState(initialTasks);
  const [activityFormOpen, setActivityFormOpen] = useState(false);
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [taskView, setTaskView] = useState<"list" | "board">("list");
  const [attendanceActive, setAttendanceActive] = useState(false);
  const [attendanceStarted, setAttendanceStarted] = useState(false);
  const [selectedDay, setSelectedDay] = useState(7);
  const [notice, setNotice] = useState("");

  function navigate(next: Screen) {
    setScreen(next);
    setNotice("");
  }

  function addActivity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const title = String(formData.get("title") ?? "").trim();
    if (!title) return;
    const category = String(formData.get("category") ?? "Development") as ActivityCategory;
    const start = String(formData.get("start") ?? "15:00");
    const end = String(formData.get("end") ?? "15:30");
    const taskId = Number(formData.get("taskId") ?? "");
    const task = tasks.find((item) => item.id === taskId);
    setActivities((current) => [...current, {
      id: Date.now(),
      title,
      description: "Added in this preview; not saved.",
      start,
      end,
      category,
      task: task?.title,
      unplanned: formData.get("unplanned") === "on"
    }].sort((a, b) => a.start.localeCompare(b.start)));
    setActivityFormOpen(false);
    setNotice("Preview activity added. It has not been saved.");
  }

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const title = String(formData.get("title") ?? "").trim();
    if (!title) return;
    setTasks((current) => [...current, {
      id: Date.now(),
      title,
      project: "Personal task",
      priority: "Medium",
      due: "No due date",
      status: "To do"
    }]);
    setTaskFormOpen(false);
    setNotice("Preview task added. It has not been saved.");
  }

  function cycleTask(task: Task) {
    const order: TaskStatus[] = ["To do", "In progress", "Review", "Done"];
    const next = order[(order.indexOf(task.status) + 1) % order.length];
    setTasks((current) => current.map((item) => item.id === task.id ? { ...item, status: next } : item));
    setNotice(`Preview task moved to ${next}. It has not been saved.`);
  }

  const page = screens.find((item) => item.id === screen);
  const PageIcon = page?.Icon ?? LayoutDashboard;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <a className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-navy focus:shadow-md" href="#preview-main">
        Skip to content
      </a>
      <div className="flex min-h-screen">
        <aside className={`app-sidebar relative sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 lg:flex ${sidebarCollapsed ? "w-[72px]" : "w-60"}`}>
          <div className={`flex min-h-16 items-center border-b border-slate-200 ${sidebarCollapsed ? "justify-between gap-1 px-1" : "justify-between px-3"}`}>
            <a href="/" className="flex min-w-0 items-center gap-2.5 rounded-md" aria-label="InternshipOS home" title={sidebarCollapsed ? "InternshipOS" : undefined}>
              <img className="size-8 shrink-0" src="/internshipos-mark.svg" alt="" aria-hidden="true" />
              {!sidebarCollapsed && <span className="truncate font-display text-sm font-bold tracking-tight">Internship<span className="font-medium text-slate-500">OS</span></span>}
            </a>
            <button
              className={`grid shrink-0 place-items-center text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${sidebarCollapsed ? "sidebar-collapse-toggle relative size-7 rounded-md border border-slate-200 bg-white shadow-sm hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700" : "size-9 rounded-lg"}`}
              type="button"
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!sidebarCollapsed}
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            >
              {sidebarCollapsed ? <ChevronRight size={15} strokeWidth={2} aria-hidden="true" /> : <ChevronLeft size={15} strokeWidth={2} aria-hidden="true" />}
            </button>
          </div>
          <div className="px-3 pt-5">
            {!sidebarCollapsed && <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Workspace preview</p>}
            <nav className="mt-2 grid gap-1" aria-label="Design preview screens">
              {screens.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${sidebarCollapsed ? "justify-center px-0" : ""} ${screen === id ? "bg-blue-50 font-semibold text-blue-800" : "text-slate-600 hover:bg-slate-50 hover:text-navy"}`}
                  type="button"
                  aria-current={screen === id ? "page" : undefined}
                  aria-label={label}
                  title={sidebarCollapsed ? label : undefined}
                  onClick={() => navigate(id)}
                >
                  <Icon size={17} aria-hidden="true" />
                  {!sidebarCollapsed && label}
                </button>
              ))}
            </nav>
          </div>
          <div className={`mt-auto border-t border-slate-200 p-4 ${sidebarCollapsed ? "sr-only" : ""}`}>
            <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-3">
              <ShieldCheck className="mt-0.5 shrink-0 text-teal-700" size={16} aria-hidden="true" />
              <p className="text-xs leading-5 text-slate-600">Private by default. Records in this preview are illustrative only.</p>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
            <div className="mx-auto flex min-h-16 w-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-7">
              <div className="flex min-w-0 items-center gap-2">
                <a className="flex items-center gap-2 lg:hidden" href="/" aria-label="InternshipOS home">
                  <img className="size-8" src="/internshipos-mark.svg" alt="" aria-hidden="true" />
                </a>
                <PageIcon className="hidden shrink-0 text-slate-500 sm:block lg:hidden" size={17} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-navy">{page?.label}</p>
                  <p className="hidden text-[11px] text-slate-500 lg:block">Core screen design review</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 sm:inline-flex">
                  <Sparkles size={13} aria-hidden="true" /> Preview data
                </span>
                <ThemeControl />
              </div>
            </div>
          </header>

          <div className="border-b border-slate-200 bg-amber-50 px-4 py-2.5 sm:px-7">
            <p className="mx-auto flex max-w-[1440px] items-start gap-2 text-xs leading-5 text-amber-800">
              <span className="mt-0.5 shrink-0 font-semibold">Design preview:</span>
              <span>Illustrative records for layout review only. Changes stay in this browser session and are not saved to your account.</span>
            </p>
          </div>

          <main id="preview-main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 pb-24 sm:px-7 sm:py-8 lg:pb-10">
            {notice && (
              <div className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-blue-50 px-4 py-3 text-sm text-blue-800" role="status">
                <span>{notice}</span>
                <button className="shrink-0 rounded px-2 py-1 font-medium hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-700" type="button" onClick={() => setNotice("")}>Dismiss</button>
              </div>
            )}
            {screen === "dashboard" && (
              <DashboardScreen
                onNavigate={navigate}
                onQuickCapture={() => { setScreen("journal"); setActivityFormOpen(true); }}
                attendanceActive={attendanceActive}
                tasks={tasks}
                activities={activities}
              />
            )}
            {screen === "journal" && (
              <JournalScreen
                activities={activities}
                tasks={tasks}
                formOpen={activityFormOpen}
                onFormOpenChange={setActivityFormOpen}
                onAddActivity={addActivity}
              />
            )}
            {screen === "tasks" && (
              <TasksScreen
                tasks={tasks}
                view={taskView}
                formOpen={taskFormOpen}
                onViewChange={setTaskView}
                onFormOpenChange={setTaskFormOpen}
                onAddTask={addTask}
                onCycleTask={cycleTask}
              />
            )}
            {screen === "attendance" && (
              <AttendanceScreen
                active={attendanceActive}
                started={attendanceStarted}
                selectedDay={selectedDay}
                onShowCorrections={() => setNotice("Correction history preview: before/after values, reason, and edit timestamp. No record is stored here.")}
                onToggle={() => {
                  setAttendanceStarted(true);
                  setAttendanceActive((current) => !current);
                  setNotice(attendanceActive
                    ? "Preview shift checked out. No attendance record was saved."
                    : "Preview shift started. No attendance record was saved.");
                }}
                onSelectDay={setSelectedDay}
              />
            )}
          </main>
        </div>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-slate-200 bg-white px-2 pt-1.5 lg:hidden" style={{ paddingBottom: "max(0.35rem, env(safe-area-inset-bottom))" }} aria-label="Design preview navigation">
        {screens.map(({ id, label, Icon }) => (
          <button
            key={id}
            className={`grid min-h-12 content-center justify-items-center gap-0.5 rounded-lg text-[10px] font-medium focus-visible:outline-2 focus-visible:outline-blue-600 ${screen === id ? "text-blue-800" : "text-slate-500"}`}
            type="button"
            aria-current={screen === id ? "page" : undefined}
            onClick={() => navigate(id)}
          >
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function DashboardScreen({
  onNavigate,
  onQuickCapture,
  attendanceActive,
  tasks,
  activities
}: {
  onNavigate: (screen: Screen) => void;
  onQuickCapture: () => void;
  attendanceActive: boolean;
  tasks: Task[];
  activities: Activity[];
}) {
  const openTasks = tasks.filter((task) => task.status !== "Done");
  const dueTodayCount = openTasks.filter((task) => task.due === "Today").length;
  const activityMinutes = activities.reduce((total, activity) => total + durationMinutes(activity.start, activity.end), 0);
  const upcomingTasks = openTasks.filter((task) => task.due !== "Today").slice(0, 2);

  return (
    <div className="grid gap-7">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-800">Monday, December 7</p>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-navy sm:text-3xl">Good morning, Alex</h1>
          <p className="mt-2 text-sm text-slate-600">A clear view of your internship, today’s focus, and what’s coming up.</p>
        </div>
        <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast hover:bg-accent-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600" type="button" onClick={onQuickCapture}>
          <Plus size={17} aria-hidden="true" /> Quick capture
        </button>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Illustrative overview">
        <StatCard label="Internship progress" value="42 of 60 days" note="Scheduled workdays elapsed" icon={<BriefcaseBusiness size={17} />} trend="68%" />
        <StatCard label="Open tasks" value={`${openTasks.length} tasks`} note={`${dueTodayCount} due today`} icon={<ListTodo size={17} />} trend="View tasks" onClick={() => onNavigate("tasks")} />
        <StatCard label="Today’s attendance" value={attendanceActive ? "Checked in · preview" : "Not checked in"} note="Local time · UTC−05:00" icon={<Clock3 size={17} />} trend={attendanceActive ? "View shift" : "Check in"} onClick={() => onNavigate("attendance")} />
        <StatCard label="Activity recorded" value={formatTotalDuration(activityMinutes)} note="Today · separate from attendance" icon={<Timer size={17} />} trend="Add activity" onClick={onQuickCapture} />
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.85fr)]">
        <Surface className="p-5 sm:p-6">
          <SectionHeading eyebrow="YOUR PLACEMENT" title="Software Engineering Intern" action="My Internship" onAction={() => window.location.assign("/")} />
          <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium text-slate-700">Internship timeline</span>
                <span className="font-semibold tabular-nums text-navy">68%</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Internship timeline" aria-valuenow={68} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full w-[68%] rounded-full bg-blue-700" />
              </div>
              <div className="mt-2 flex justify-between text-xs text-slate-500"><span>Oct 5, 2026</span><span>Jan 29, 2027</span></div>
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
              <MiniMetric label="Work arrangement" value="Hybrid" />
              <MiniMetric label="Schedule" value="Mon–Fri" />
            </div>
          </div>
          <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <MapPin size={14} aria-hidden="true" /> Aurora Labs <span aria-hidden="true">·</span> America/New_York
          </div>
        </Surface>

        <Surface className="p-5 sm:p-6">
          <SectionHeading eyebrow="TODAY" title="Your priorities" action="Open journal" onAction={() => onNavigate("journal")} />
          <div className="mt-4 grid gap-3">
            {[
              ["Finish search endpoint", "High priority · due today", "bg-blue-700"],
              ["Review database notes", "Learning goal", "bg-teal-700"],
              ["Prepare sprint demo", "Before 3:00 PM", "bg-amber-800"]
            ].map(([title, detail, color]) => (
              <div className="flex items-start gap-3" key={title}>
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${color}`} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-navy">{title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{detail}</p>
                </div>
              </div>
            ))}
          </div>
          <button className="mt-5 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600" type="button" onClick={() => onNavigate("tasks")}>
            Review task list <ArrowRight size={15} aria-hidden="true" />
          </button>
        </Surface>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]">
        <Surface className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <SectionHeading eyebrow="RECENT WORK" title="Today’s activity" />
            <button className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-blue-800 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600" type="button" onClick={() => onNavigate("journal")}>View journal <ArrowRight size={14} aria-hidden="true" /></button>
          </div>
          <div className="mt-4 grid gap-0">
            {activities.slice(0, 3).map((activity, index) => (
              <div className="flex gap-3 border-l border-slate-200 pb-4 pl-4 last:border-l-transparent last:pb-0" key={activity.id}>
                <span className={`-ml-[21px] mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-white ${index === 0 ? "bg-blue-700" : "bg-slate-300"}`} aria-hidden="true" />
                <span className="w-20 shrink-0 text-xs tabular-nums text-slate-500">{formatTime(activity.start)}</span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-navy">{activity.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{activity.category} · {formatDuration(activity.start, activity.end)}</p>
                </div>
              </div>
            ))}
          </div>
        </Surface>
        <Surface className="p-5 sm:p-6">
          <SectionHeading eyebrow="COMING UP" title="Next on your list" action="All tasks" onAction={() => onNavigate("tasks")} />
          <div className="mt-4 grid gap-3">
            {upcomingTasks.map((task) => <UpcomingTask key={task.id} title={task.title} due={task.due} priority={task.priority} />)}
            <button className="mt-1 inline-flex min-h-9 items-center gap-1 text-left text-xs font-medium text-blue-800 hover:underline" type="button" onClick={() => onNavigate("attendance")}>View attendance <ArrowRight size={14} aria-hidden="true" /></button>
          </div>
        </Surface>
      </section>
    </div>
  );
}

function JournalScreen({
  activities,
  tasks,
  formOpen,
  onFormOpenChange,
  onAddActivity
}: {
  activities: Activity[];
  tasks: Task[];
  formOpen: boolean;
  onFormOpenChange: (open: boolean) => void;
  onAddActivity: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const [selectedFilter, setSelectedFilter] = useState("All activities");
  const filtered = selectedFilter === "All activities" ? activities : activities.filter((activity) => activity.category === selectedFilter);
  const totalMinutes = activities.reduce((total, activity) => total + durationMinutes(activity.start, activity.end), 0);

  return (
    <div className="grid gap-6">
      <PageIntro eyebrow="DAILY JOURNAL" title="Your work, in context." description="Capture what you worked on, what you learned, and what you want to carry forward." action={<button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast hover:bg-accent-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600" type="button" onClick={() => onFormOpenChange(!formOpen)}><Plus size={17} aria-hidden="true" /> Add activity</button>} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid content-start gap-4">
          <Surface className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-blue-800">MONDAY · DECEMBER 7, 2026</p>
                <h2 className="mt-1 font-display text-xl font-semibold text-navy">Daily work log</h2>
                <p className="mt-1 text-xs text-slate-500">America/New_York · Local time (UTC−05:00)</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600"><Sparkles size={14} aria-hidden="true" /> Preview-only data</span>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <JournalMeta label="Today’s priorities" value="Ship search endpoint" />
              <JournalMeta label="Activities" value={`${activities.length} recorded`} />
              <JournalMeta label="Recorded activity time" value={formatTotalDuration(totalMinutes)} />
            </div>
            <p className="mt-3 text-[11px] text-slate-500">Activity time describes how work was spent; it is not added to attendance time.</p>
          </Surface>

          {formOpen && (
            <Surface className="p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-navy">Add an activity</h2>
                  <p className="mt-1 text-xs text-slate-500">Preview only; this entry will not be saved.</p>
                </div>
                <button className="min-h-9 rounded-md px-3 text-xs font-medium text-slate-600 hover:bg-slate-100" type="button" onClick={() => onFormOpenChange(false)}>Cancel</button>
              </div>
              <form className="grid gap-3 sm:grid-cols-2" onSubmit={onAddActivity}>
                <label className="grid gap-1.5 text-xs font-medium text-slate-700 sm:col-span-2">Activity title
                  <input className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" name="title" required maxLength={120} placeholder="What did you work on?" autoFocus />
                </label>
                <label className="grid gap-1.5 text-xs font-medium text-slate-700">Type
                  <AppSelect className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" name="category">
                    {(["Development", "Meeting", "Learning", "Testing", "Unplanned"] as ActivityCategory[]).map((category) => <option key={category}>{category}</option>)}
                  </AppSelect>
                </label>
                <label className="grid gap-1.5 text-xs font-medium text-slate-700">Related task (optional)
                  <AppSelect className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" name="taskId" defaultValue="">
                    <option value="">No linked task</option>
                    {tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
                  </AppSelect>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="grid gap-1.5 text-xs font-medium text-slate-700">Start
                    <input className="min-h-10 min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" name="start" type="time" defaultValue="15:00" required />
                  </label>
                  <label className="grid gap-1.5 text-xs font-medium text-slate-700">End
                    <input className="min-h-10 min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" name="end" type="time" defaultValue="15:30" required />
                  </label>
                </div>
                <label className="flex min-h-9 items-center gap-2 text-xs text-slate-600 sm:col-span-2"><input className="size-4 accent-blue-700" type="checkbox" name="unplanned" /> Mark as unplanned work</label>
                <div className="flex justify-end sm:col-span-2"><button className="min-h-10 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast hover:bg-accent-action-hover" type="submit">Add to preview</button></div>
              </form>
            </Surface>
          )}

          <Surface className="p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-base font-semibold text-navy">Activity timeline</h2>
                <p className="mt-1 text-xs text-slate-500">In chronological order · durations calculated from start and end</p>
              </div>
              <label className="flex min-h-9 items-center gap-2 self-start rounded-lg border border-slate-200 px-2.5 text-xs text-slate-600 sm:self-auto">
                <span className="sr-only">Filter activities</span><Search size={14} aria-hidden="true" />
                <AppSelect className="max-w-36 bg-transparent py-1 outline-none" value={selectedFilter} onChange={(event) => setSelectedFilter(event.target.value)} aria-label="Filter activities">
                  <option>All activities</option>
                  {(["Development", "Meeting", "Learning", "Testing", "Unplanned"] as ActivityCategory[]).map((category) => <option key={category}>{category}</option>)}
                </AppSelect>
              </label>
            </div>
            {filtered.length === 0 ? <EmptyState title="No activities match this filter" description="Choose another activity type to see the rest of the day." /> : (
              <div className="mt-5 grid gap-0">
                {filtered.map((activity) => <ActivityRow key={activity.id} activity={activity} />)}
              </div>
            )}
            <button className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-blue-800 hover:bg-blue-50" type="button" onClick={() => onFormOpenChange(true)}><Plus size={14} aria-hidden="true" /> Add another activity</button>
          </Surface>
        </div>
        <aside className="grid content-start gap-4">
          <Surface className="p-5">
            <SectionHeading eyebrow="END OF DAY" title="Reflection" />
            <div className="mt-4 grid gap-4">
              <ReflectionPrompt title="What went well?" text="The endpoint is now paginated and covered by tests." />
              <ReflectionPrompt title="What was challenging?" text="Choosing an index strategy for mixed filters." />
              <ReflectionPrompt title="Tomorrow’s focus" text="Review the API with the team and update docs." />
            </div>
            <p className="mt-4 border-t border-slate-100 pt-3 text-[11px] leading-5 text-slate-500">Reflection stays private to your account.</p>
          </Surface>
          <Surface className="p-5">
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-lg bg-teal-50 text-teal-800"><Sparkles size={16} aria-hidden="true" /></span>
              <h2 className="text-sm font-semibold text-navy">Learning note</h2>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-600">Composite indexes can reduce the cost of filtered queries, but query patterns should guide which ones are created.</p>
            <span className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-500"><BookOpen size={13} aria-hidden="true" /> Database performance</span>
          </Surface>
        </aside>
      </div>
    </div>
  );
}

function TasksScreen({
  tasks,
  view,
  formOpen,
  onViewChange,
  onFormOpenChange,
  onAddTask,
  onCycleTask
}: {
  tasks: Task[];
  view: "list" | "board";
  formOpen: boolean;
  onViewChange: (view: "list" | "board") => void;
  onFormOpenChange: (open: boolean) => void;
  onAddTask: (event: FormEvent<HTMLFormElement>) => void;
  onCycleTask: (task: Task) => void;
}) {
  const [query, setQuery] = useState("");
  const visibleTasks = tasks.filter((task) => `${task.title} ${task.project}`.toLowerCase().includes(query.toLowerCase()));
  const statuses: TaskStatus[] = ["To do", "In progress", "Review", "Done"];

  return (
    <div className="grid gap-6">
      <PageIntro eyebrow="TASKS" title="Keep the next step clear." description="Keep ownership, priority, and next steps clear without losing the work behind each task." action={<button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast hover:bg-accent-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600" type="button" onClick={() => onFormOpenChange(!formOpen)}><Plus size={17} aria-hidden="true" /> New task</button>} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard label="Open tasks" value={`${tasks.filter((task) => task.status !== "Done").length}`} note="Across all statuses" icon={<ListTodo size={17} />} />
        <StatCard label="Due today" value={`${tasks.filter((task) => task.due === "Today" && task.status !== "Done").length}`} note="Needs your attention" icon={<Clock3 size={17} />} />
        <StatCard label="Completed tasks" value={`${tasks.filter((task) => task.status === "Done").length}`} note="From your task list" icon={<CheckCircle2 size={17} />} />
      </div>
      {formOpen && (
        <Surface className="p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div><h2 className="text-sm font-semibold text-navy">Create a task</h2><p className="mt-1 text-xs text-slate-500">This preview task is temporary and will not be saved.</p></div>
            <button className="min-h-9 rounded-md px-3 text-xs text-slate-600 hover:bg-slate-100" type="button" onClick={() => onFormOpenChange(false)}>Cancel</button>
          </div>
          <form className="flex flex-col gap-3 sm:flex-row" onSubmit={onAddTask}>
            <label className="sr-only" htmlFor="preview-task-title">Task title</label>
            <input id="preview-task-title" className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" name="title" required maxLength={120} placeholder="Task title" autoFocus />
            <button className="min-h-10 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast" type="submit">Add to preview</button>
          </form>
        </Surface>
      )}
      <Surface className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 sm:w-64">
            <Search size={15} className="shrink-0 text-slate-500" aria-hidden="true" />
            <label className="sr-only" htmlFor="task-search">Filter tasks</label>
            <input id="task-search" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-500" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter tasks" />
          </div>
          <div className="inline-flex self-start rounded-lg border border-slate-200 bg-slate-50 p-1" role="group" aria-label="Task view">
            <button className={`min-h-8 rounded-md px-3 text-xs font-medium ${view === "list" ? "bg-white text-navy shadow-sm" : "text-slate-600"}`} type="button" aria-pressed={view === "list"} onClick={() => onViewChange("list")}><span className="inline-flex items-center gap-1.5"><FileText size={14} aria-hidden="true" /> List</span></button>
            <button className={`min-h-8 rounded-md px-3 text-xs font-medium ${view === "board" ? "bg-white text-navy shadow-sm" : "text-slate-600"}`} type="button" aria-pressed={view === "board"} onClick={() => onViewChange("board")}><span className="inline-flex items-center gap-1.5"><LayoutDashboard size={14} aria-hidden="true" /> Board</span></button>
          </div>
        </div>
        {visibleTasks.length === 0 ? <div className="p-8"><EmptyState title="No matching tasks" description="Try a different title or project name." /></div> : view === "list" ? (
          <>
            <div className="hidden grid-cols-[minmax(220px,2fr)_minmax(120px,1fr)_100px_110px_130px] gap-3 border-b border-slate-100 bg-slate-50 px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 md:grid">
              <span>Task</span><span>Assigned by</span><span>Priority</span><span>Due date</span><span>Status</span>
            </div>
            <div className="divide-y divide-slate-100">
              {visibleTasks.map((task) => <TaskListRow key={task.id} task={task} onCycle={() => onCycleTask(task)} />)}
            </div>
          </>
        ) : (
          <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-4">
            {statuses.map((status) => {
              const statusTasks = visibleTasks.filter((task) => task.status === status);
              return (
                <section key={status} aria-label={`${status} tasks`} className="min-w-0 rounded-lg bg-slate-50 p-3">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold text-slate-700">{status}</h2><span className="rounded-full bg-white px-2 py-0.5 text-[10px] tabular-nums text-slate-500">{statusTasks.length}</span>
                  </div>
                  <div className="grid content-start gap-2">
                    {statusTasks.map((task) => <TaskBoardCard key={task.id} task={task} onCycle={() => onCycleTask(task)} />)}
                    {statusTasks.length === 0 && <p className="rounded-md border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500">No tasks</p>}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </Surface>
      <p className="text-xs text-slate-500">Task time is derived from linked activity intervals; it is not added to attendance time.</p>
    </div>
  );
}

function AttendanceScreen({
  active,
  started,
  selectedDay,
  onShowCorrections,
  onToggle,
  onSelectDay
}: {
  active: boolean;
  started: boolean;
  selectedDay: number;
  onShowCorrections: () => void;
  onToggle: () => void;
  onSelectDay: (day: number) => void;
}) {
  const days = [
    { day: 1, state: "attended" }, { day: 2, state: "attended" }, { day: 3, state: "attended" }, { day: 4, state: "attended" }, { day: 5, state: "off" },
    { day: 6, state: "off" }, { day: 7, state: "active" }, { day: 8, state: "planned" }, { day: 9, state: "planned" }, { day: 10, state: "planned" },
    { day: 11, state: "planned" }, { day: 12, state: "off" }, { day: 13, state: "off" }, { day: 14, state: "planned" }, { day: 15, state: "planned" },
    { day: 16, state: "planned" }, { day: 17, state: "planned" }, { day: 18, state: "planned" }, { day: 19, state: "off" }, { day: 20, state: "off" },
    { day: 21, state: "planned" }, { day: 22, state: "planned" }, { day: 23, state: "planned" }, { day: 24, state: "planned" }, { day: 25, state: "holiday" },
    { day: 26, state: "off" }, { day: 27, state: "off" }, { day: 28, state: "planned" }, { day: 29, state: "planned" }, { day: 30, state: "planned" }, { day: 31, state: "planned" }
  ];

  return (
    <div className="grid gap-6">
      <PageIntro eyebrow="ATTENDANCE" title="Your workday, clearly tracked." description="Attendance records presence. Activity records how that time was spent. They remain separate." />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(300px,0.8fr)]">
        <Surface className="p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-blue-800">TODAY · MON, DEC 7</p>
              <h2 className="mt-1 font-display text-xl font-semibold text-navy">{active ? "You’re checked in" : "Ready to start your day?"}</h2>
              <p className="mt-1 text-sm text-slate-600">Times use America/New_York · overnight shifts are grouped by check-in date.</p>
            </div>
            <button className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 ${active ? "border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 focus-visible:outline-rose-700" : "bg-accent-action text-accent-contrast hover:bg-accent-action-hover focus-visible:outline-blue-600"}`} type="button" onClick={onToggle}>
              {active ? <><Check size={16} aria-hidden="true" /> Check out</> : <><Clock3 size={16} aria-hidden="true" /> Check in</>}
            </button>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <AttendanceMetric label="Shift started" value={active ? "8:42 AM" : started ? "Checked out" : "Not checked in"} icon={<Timer size={16} />} />
            <AttendanceMetric label="Breaks" value={active ? "0m recorded" : started ? "30m" : "—"} icon={<Coffee size={16} />} />
            <AttendanceMetric label="Time at work" value={active ? "02h 18m" : started ? "07h 30m" : "—"} icon={<Clock3 size={16} />} />
          </div>
          <p className="mt-4 rounded-lg bg-blue-50 px-3 py-2.5 text-xs leading-5 text-blue-800">This is a personal record, not an employer-verified timesheet. The clock here is a preview and is not saved.</p>
        </Surface>

        <Surface className="p-5 sm:p-6">
          <SectionHeading eyebrow="THIS MONTH" title="December 2026" action="Corrections" onAction={onShowCorrections} />
          <div className="mt-4 grid grid-cols-7 gap-1 text-center">
            {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => <span className="py-1 text-[10px] font-semibold text-slate-500" key={`${day}-${index}`}>{day}</span>)}
            {Array.from({ length: 1 }, (_, index) => <span key={`blank-${index}`} aria-hidden="true" />)}
            {days.map(({ day, state }) => (
              <button
                key={day}
                className={`relative grid aspect-square min-h-8 place-items-center rounded-lg text-xs tabular-nums focus-visible:outline-2 focus-visible:outline-blue-600 ${selectedDay === day ? "bg-blue-700 font-semibold text-white" : "text-slate-700 hover:bg-slate-100"} ${state === "holiday" && selectedDay !== day ? "bg-amber-50" : ""}`}
                type="button"
                aria-label={`December ${day}, ${state === "attended" ? "attended" : state === "active" ? "today" : state === "holiday" ? "holiday" : state === "planned" ? "scheduled" : "non-working day"}`}
                aria-pressed={selectedDay === day}
                onClick={() => onSelectDay(day)}
              >
                {day}
                {state === "attended" && <span className={`absolute bottom-1 size-1 rounded-full ${selectedDay === day ? "bg-white" : "bg-teal-700"}`} aria-hidden="true" />}
                {state === "active" && !active && <span className="absolute bottom-1 size-1 rounded-full bg-blue-700" aria-hidden="true" />}
                {state === "holiday" && <span className={`absolute bottom-1 size-1 rounded-full ${selectedDay === day ? "bg-white" : "bg-amber-800"}`} aria-hidden="true" />}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-[10px] text-slate-500">
            <Legend color="bg-teal-700" label="Attended" /><Legend color="bg-blue-700" label="Today" /><Legend color="bg-amber-800" label="Holiday" />
          </div>
        </Surface>
      </div>

      <section className="grid gap-4 md:grid-cols-3" aria-label="Illustrative monthly attendance summary">
        <StatCard label="Time at work" value="30h" note="Shift duration minus breaks" icon={<Clock3 size={17} />} />
        <StatCard label="Days attended" value="4 days" note="December to date" icon={<CalendarDays size={17} />} />
        <StatCard label="Holidays this month" value="1 day" note="Explicitly recorded" icon={<Flag size={17} />} />
      </section>
      <Surface className="p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div><h2 className="font-display text-base font-semibold text-navy">Shift details · December {selectedDay}</h2><p className="mt-1 text-xs text-slate-500">Check-in date determines the business day for an overnight shift.</p></div>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><ShieldCheck size={14} aria-hidden="true" /> Private record</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <JournalMeta label="Check in" value={selectedDay === 7 && (active || started) ? "8:42 AM" : "No shift recorded"} />
          <JournalMeta label="Check out" value={selectedDay === 7 && started && !active ? "5:12 PM" : "—"} />
          <JournalMeta label="Breaks" value={selectedDay === 7 && started ? "12:15–12:45 PM" : "—"} />
        </div>
      </Surface>
    </div>
  );

}

function ActivityRow({ activity }: { activity: Activity }) {
  const Icon = activity.category === "Meeting" ? Video
    : activity.category === "Learning" ? BookOpen
      : activity.category === "Testing" ? CheckCircle2
        : activity.category === "Unplanned" ? Sparkles : Code2;
  return (
    <article className="relative grid grid-cols-[65px_minmax(0,1fr)] gap-3 border-l border-slate-200 pb-5 pl-4 last:border-l-transparent last:pb-0 sm:grid-cols-[78px_minmax(0,1fr)] sm:gap-4">
      <span className="absolute -left-[5px] top-1.5 size-2.5 rounded-full border-2 border-white bg-blue-700" aria-hidden="true" />
      <div className="pt-0.5 text-xs tabular-nums text-slate-500">{formatTime(activity.start)}<span className="block text-[10px] text-slate-400">{formatTime(activity.end)}</span></div>
      <div className="min-w-0 border-b border-slate-200 pb-3 last:border-0 sm:pb-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-700"><Icon size={15} aria-hidden="true" /></span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-navy">{activity.title}</h3>
              <p className="mt-1 text-xs leading-5 text-slate-600">{activity.description}</p>
            </div>
          </div>
          <span className="whitespace-nowrap rounded-full bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-600">{formatDuration(activity.start, activity.end)}</span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-medium text-slate-500">{activity.category}</span>
          {activity.task && <><span className="text-slate-300" aria-hidden="true">·</span><span className="text-[10px] text-blue-800">{activity.task}</span></>}
          {activity.unplanned && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">Unplanned</span>}
        </div>
      </div>
    </article>
  );
}

function TaskListRow({ task, onCycle }: { task: Task; onCycle: () => void }) {
  return (
    <article className="grid gap-3 px-4 py-4 md:grid-cols-[minmax(220px,2fr)_minmax(120px,1fr)_100px_110px_130px] md:items-center md:px-5">
      <div className="min-w-0">
        <h3 className="text-sm font-medium text-navy">{task.title}</h3>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500"><BriefcaseBusiness size={12} aria-hidden="true" />{task.project}</p>
        <p className="mt-1 text-[10px] text-slate-500 md:hidden">From supervisor · {task.due}</p>
      </div>
      <span className="hidden text-xs text-slate-600 md:block">Supervisor</span>
      <span><PriorityBadge priority={task.priority} /></span>
      <span className="hidden text-xs text-slate-600 md:block">{task.due}</span>
      <button className="inline-flex min-h-9 w-fit items-center gap-2 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600" type="button" onClick={onCycle} title="Cycle this preview task to the next status">
        <span className={`size-2 rounded-full ${statusColor(task.status)}`} aria-hidden="true" />{task.status}<ChevronDown size={13} aria-hidden="true" />
      </button>
    </article>
  );
}

function TaskBoardCard({ task, onCycle }: { task: Task; onCycle: () => void }) {
  return (
    <article className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
      <h3 className="text-xs font-semibold leading-5 text-navy">{task.title}</h3>
      <p className="mt-1 text-[10px] text-slate-500">{task.project}</p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <PriorityBadge priority={task.priority} />
        <button className="grid size-8 place-items-center rounded-md text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600" type="button" aria-label={`Move ${task.title} to next status`} title="Move to next status" onClick={onCycle}><ArrowRight size={14} aria-hidden="true" /></button>
      </div>
    </article>
  );
}

function StatCard({ label, value, note, icon, trend, onClick }: { label: string; value: string; note: string; icon: ReactNode; trend?: string; onClick?: () => void }) {
  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="grid size-8 place-items-center rounded-lg bg-blue-50 text-blue-800">{icon}</span>
        {trend && <span className="text-xs font-medium text-blue-800">{trend}</span>}
      </div>
      <p className="mt-4 text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold tracking-tight text-navy">{value}</p>
      <p className="mt-1 text-[11px] text-slate-500">{note}</p>
    </>
  );
  return onClick ? (
    <button className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-blue-200 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600" type="button" onClick={onClick}>{content}</button>
  ) : (
    <div className="rounded-xl border border-slate-200 bg-white p-4">{content}</div>
  );
}

function Surface({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-slate-200 bg-white ${className}`}>{children}</section>;
}

function SectionHeading({ eyebrow, title, action, onAction }: { eyebrow: string; title: string; action?: string; onAction?: () => void }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">{eyebrow}</p>
        <h2 className="mt-1 font-display text-base font-semibold text-navy">{title}</h2>
      </div>
      {action && onAction && <button className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-blue-800 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600" type="button" onClick={onAction}>{action}<ArrowRight size={13} aria-hidden="true" /></button>}
    </div>
  );
}

function PageIntro({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return (
    <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-800">{eyebrow}</p>
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-navy sm:text-3xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{description}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </section>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return <div><p className="text-[10px] font-medium text-slate-500">{label}</p><p className="mt-1 text-xs font-semibold text-navy">{value}</p></div>;
}

function JournalMeta({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-slate-50 px-3 py-2.5"><p className="text-[10px] font-medium text-slate-500">{label}</p><p className="mt-1 text-xs font-semibold text-navy">{value}</p></div>;
}

function ReflectionPrompt({ title, text }: { title: string; text: string }) {
  return <div><h3 className="text-xs font-semibold text-slate-700">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-600">{text}</p></div>;
}

function UpcomingTask({ title, due, priority }: { title: string; due: string; priority: Task["priority"] }) {
  return <div className="flex items-start gap-3"><span className="mt-0.5 text-blue-800"><Circle size={16} aria-hidden="true" /></span><div className="min-w-0 flex-1"><p className="text-xs font-medium text-navy">{title}</p><p className="mt-1 text-[10px] text-slate-500">{due}</p></div><PriorityBadge priority={priority} /></div>;
}

function PriorityBadge({ priority }: { priority: Task["priority"] }) {
  const colors = priority === "High" ? "bg-rose-50 text-rose-800" : priority === "Medium" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600";
  return <span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-medium ${colors}`}>{priority}</span>;
}

function AttendanceMetric({ label, value, icon }: { label: string; value: string; icon: ReactNode }) {
  return <div className="rounded-lg bg-slate-50 p-3"><div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-500"><span aria-hidden="true">{icon}</span>{label}</div><p className="mt-2 text-sm font-semibold tabular-nums text-navy">{value}</p></div>;
}

function Legend({ color, label }: { color: string; label: string }) {
  return <span className="inline-flex items-center gap-1.5"><span className={`size-2 rounded-full ${color}`} aria-hidden="true" />{label}</span>;
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="py-8 text-center"><span className="mx-auto grid size-10 place-items-center rounded-lg bg-slate-100 text-slate-500"><Search size={17} aria-hidden="true" /></span><h3 className="mt-3 text-sm font-semibold text-navy">{title}</h3><p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-slate-500">{description}</p></div>;
}

function statusColor(status: TaskStatus): string {
  if (status === "Done") return "bg-teal-700";
  if (status === "Review") return "bg-blue-700";
  if (status === "In progress") return "bg-blue-700";
  return "bg-slate-400";
}

function durationMinutes(start: string, end: string): number {
  const [startHour, startMinute] = start.split(":").map(Number);
  const [endHour, endMinute] = end.split(":").map(Number);
  const startTotal = startHour * 60 + startMinute;
  const endTotal = endHour * 60 + endMinute;
  return endTotal >= startTotal ? endTotal - startTotal : 24 * 60 - startTotal + endTotal;
}

function formatDuration(start: string, end: string): string {
  const minutes = durationMinutes(start, end);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return hours ? `${hours}h ${remainingMinutes ? `${remainingMinutes}m` : ""}`.trim() : `${remainingMinutes}m`;
}

function formatTotalDuration(minutes: number): string {
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

function formatTime(value: string): string {
  const [hour, minute] = value.split(":").map(Number);
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${String(minute).padStart(2, "0")} ${suffix}`;
}
