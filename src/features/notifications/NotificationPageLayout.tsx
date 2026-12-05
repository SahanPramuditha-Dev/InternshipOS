import { useEffect, useState, type PropsWithChildren } from "react";
import { Link, useLocation } from "react-router-dom";
import { BriefcaseBusiness, ChevronLeft, ChevronRight } from "lucide-react";
import { appNavigation, isAppNavigationActive } from "../../app/navigation";
import { ThemeControl } from "../../app/theme/ThemeControl";
import { NotificationBell } from "./NotificationBell";
import { useAuth } from "../auth/AuthProvider";
import { MobileBottomNavigation } from "../../app/MobileBottomNavigation";

type PageArea = "account" | "internship" | "notifications" | "reports";

export function NotificationPageLayout({
  title,
  children,
  contentWidth = "standard",
  hidePageTitle = false,
  area = "account",
  contextDetail
}: PropsWithChildren<{
  title: string;
  contentWidth?: "standard" | "narrow";
  hidePageTitle?: boolean;
  area?: PageArea;
  contextDetail?: string;
}>) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window !== "undefined" && window.localStorage.getItem("internshipos:sidebar-collapsed") === "true"
  );
  useEffect(() => {
    window.localStorage.setItem("internshipos:sidebar-collapsed", String(sidebarCollapsed));
  }, [sidebarCollapsed]);
  const notificationPage = area === "notifications";
  const context = {
    account: {
      label: "Account context",
      detail: "Private account data",
      header: "Private account workspace",
      footer: "Private, account-scoped settings"
    },
    internship: {
      label: "Internship context",
      detail: contextDetail || "Current internship",
      header: contextDetail || "Current internship workspace",
      footer: "Private, internship-scoped records"
    },
    notifications: {
      label: "Notification context",
      detail: "Private to your account",
      header: "Private notification workspace",
      footer: "Private, account-scoped notifications"
    },
    reports: {
      label: "Account context",
      detail: "Private account data",
      header: "Private account workspace",
      footer: "Private, account-scoped reports"
    }
  }[area];
  const notificationCenterPage = pathname === "/notifications";
  const displayName = user?.displayName || user?.email || "Your account";
  return (
    <div className="app-shell min-h-screen bg-canvas text-ink">
      <a className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-navy focus:shadow-md" href="#notification-main">
        Skip to content
      </a>
      <div className="flex min-h-screen">
        <aside className={`app-sidebar relative sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 lg:flex ${sidebarCollapsed ? "w-[72px]" : "w-64"}`}>
          <div className={`flex min-h-16 items-center border-b border-slate-200 ${sidebarCollapsed ? "justify-between gap-1 px-1" : "justify-between px-3"}`}>
            <Link to="/dashboard" className="flex min-w-0 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600" aria-label="InternshipOS home" title={sidebarCollapsed ? "InternshipOS" : undefined}>
              <img className="size-9 shrink-0 rounded-xl" src="/internshipos-mark.svg" alt="" aria-hidden="true" />
              {!sidebarCollapsed && <span className="truncate font-display text-sm font-bold tracking-tight">Internship<span className="font-medium text-slate-500">OS</span></span>}
            </Link>
            <button
              className={`grid shrink-0 place-items-center text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${sidebarCollapsed ? "sidebar-collapse-toggle relative size-7 rounded-md border border-slate-200 bg-white shadow-sm hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700" : "size-9 rounded-lg"}`}
              type="button"
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!sidebarCollapsed}
              aria-controls="notification-sidebar"
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            >
              {sidebarCollapsed ? <ChevronRight size={15} strokeWidth={2} aria-hidden="true" /> : <ChevronLeft size={15} strokeWidth={2} aria-hidden="true" />}
            </button>
          </div>
          {!sidebarCollapsed && <p className="px-5 pt-5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Workspace</p>}
          <nav id="notification-sidebar" className="app-sidebar__navigation grid gap-1 p-3" aria-label="Primary navigation">
            {appNavigation.map(({ to, label, Icon }) => {
              const isCurrent = isAppNavigationActive(pathname, to);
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
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{context.label}</p>
            <p className="mt-1 truncate text-sm font-medium text-slate-700">{context.detail}</p>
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
                  <p className="hidden text-[11px] text-slate-500 sm:block">{context.header}</p>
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
          <main id="notification-main" className={`app-main mx-auto w-full max-w-7xl flex-1 px-5 py-8 pb-24 sm:px-8 sm:py-12 lg:px-8 lg:pb-8 ${contentWidth === "narrow" ? "app-main--narrow" : ""}`}>
            {!hidePageTitle && <h1 className="page-title text-navy">{title}</h1>}
            {notificationPage && <nav className="mt-5 flex gap-6 border-b border-slate-200" aria-label="Notification pages">
              <Link
                className={`border-b-2 px-1 pb-3 text-sm font-semibold ${notificationCenterPage ? "border-blue-700 text-blue-800" : "border-transparent text-slate-600 hover:text-navy"}`}
                to="/notifications"
                aria-current={notificationCenterPage ? "page" : undefined}
              >
                Center
              </Link>
              <Link
                className={`border-b-2 px-1 pb-3 text-sm font-semibold ${notificationCenterPage ? "border-transparent text-slate-600 hover:text-navy" : "border-blue-700 text-blue-800"}`}
                to="/settings/notifications"
                aria-current={!notificationCenterPage ? "page" : undefined}
              >
                Preferences
              </Link>
            </nav>}
            {children}
          </main>
          <footer className="app-footer mx-auto w-full max-w-7xl border-t border-slate-200/80 px-5 py-5 text-[11px] text-slate-500 sm:px-8 lg:px-8">
            {context.footer}
          </footer>
        </div>
      </div>
      <MobileBottomNavigation />
    </div>
  );
}
