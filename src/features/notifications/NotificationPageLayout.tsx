import { useState, type PropsWithChildren } from "react";
import { Link } from "react-router-dom";
import {
  Bell,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  LayoutDashboard,
  ListTodo,
  PanelLeftClose,
  PanelLeftOpen
} from "lucide-react";
import { ThemeControl } from "../../app/theme/ThemeControl";
import { NotificationBell } from "./NotificationBell";
import { useAuth } from "../auth/AuthProvider";
import { MobileBottomNavigation } from "../../app/MobileBottomNavigation";

const navigation = [
  { to: "/internships", label: "My Internship", Icon: BriefcaseBusiness },
  { to: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { to: "/journal", label: "Daily journal", Icon: BookOpen },
  { to: "/tasks", label: "Tasks", Icon: ListTodo },
  { to: "/attendance", label: "Attendance", Icon: CalendarDays },
  { to: "/notifications", label: "Notifications", Icon: Bell }
];

export function NotificationPageLayout({
  title,
  children
}: PropsWithChildren<{ title: string }>) {
  const { user } = useAuth();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const notificationPage = title === "Notification Center" || title === "Notification Preferences";
  const displayName = user?.displayName || user?.email || "Your account";
  return (
    <div className="app-shell min-h-screen bg-canvas text-ink">
      <a className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-navy focus:shadow-md" href="#notification-main">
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
              aria-controls="notification-sidebar"
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            >
              {sidebarCollapsed ? <PanelLeftOpen size={17} aria-hidden="true" /> : <PanelLeftClose size={17} aria-hidden="true" />}
            </button>
          </div>
          {!sidebarCollapsed && <p className="px-5 pt-5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Workspace</p>}
          <nav id="notification-sidebar" className="grid gap-1 p-3" aria-label="Primary navigation">
            {navigation.map(({ to, label, Icon }) => {
              const isCurrent = label === "Notifications" && notificationPage;
              return (
                <Link
                  key={to}
                  className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm ${isCurrent ? "bg-blue-50 font-semibold text-blue-800" : "font-medium text-slate-600 hover:bg-slate-50"} ${sidebarCollapsed ? "justify-center px-0" : ""}`}
                  to={to}
                  aria-label={label}
                  aria-current={isCurrent ? "page" : undefined}
                  title={sidebarCollapsed ? label : undefined}
                >
                  <Icon size={17} aria-hidden="true" />
                  {!sidebarCollapsed && <span>{label}</span>}
                </Link>
              );
            })}
          </nav>
          <div className={`mt-auto border-t border-slate-200 p-4 ${sidebarCollapsed ? "sr-only" : ""}`}>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Notification context</p>
            <p className="mt-1 truncate text-sm font-medium text-slate-700">Private to your account</p>
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="app-topbar sticky top-0 z-20 border-b border-slate-200 bg-white">
            <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-8 lg:px-8">
              <div className="flex min-w-0 items-center gap-2">
                <Link to="/internships" className="rounded-md text-slate-600 hover:text-navy lg:hidden" aria-label="Back to my internship">
                  <BriefcaseBusiness size={18} aria-hidden="true" />
                </Link>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-navy">{title}</p>
                  <p className="hidden text-[11px] text-slate-500 sm:block">Private notification workspace</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {user && <NotificationBell userId={user.uid} />}
                <ThemeControl />
                {user && (
                  <Link
                    className="flex min-h-10 items-center gap-2 rounded-lg px-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    to="/internships"
                    aria-label="My account and internship settings"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-blue-50 text-sm font-semibold text-blue-800" aria-hidden="true">
                      {displayName.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="hidden max-w-36 truncate text-sm font-medium text-slate-700 sm:inline">{displayName}</span>
                  </Link>
                )}
              </div>
            </div>
          </header>
          <main id="notification-main" className="app-main mx-auto w-full max-w-7xl flex-1 px-5 py-8 pb-24 sm:px-8 sm:py-12 lg:px-8 lg:pb-8">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-navy">{title}</h1>
            <nav className="mt-5 flex gap-6 border-b border-slate-200" aria-label="Notification pages">
              <Link
                className={`border-b-2 px-1 pb-3 text-sm font-semibold ${title === "Notification Center" ? "border-blue-700 text-blue-800" : "border-transparent text-slate-600 hover:text-navy"}`}
                to="/notifications"
                aria-current={title === "Notification Center" ? "page" : undefined}
              >
                Center
              </Link>
              <Link
                className={`border-b-2 px-1 pb-3 text-sm font-semibold ${title === "Notification Preferences" ? "border-blue-700 text-blue-800" : "border-transparent text-slate-600 hover:text-navy"}`}
                to="/settings/notifications"
                aria-current={title === "Notification Preferences" ? "page" : undefined}
              >
                Preferences
              </Link>
            </nav>
            {children}
          </main>
          <footer className="app-footer mx-auto w-full max-w-7xl border-t border-slate-200/80 px-5 py-5 text-[11px] text-slate-500 sm:px-8 lg:px-8">
            Private, account-scoped notifications
          </footer>
        </div>
      </div>
      <MobileBottomNavigation />
    </div>
  );
}
