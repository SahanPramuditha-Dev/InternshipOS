import {
  BarChart3,
  Bell,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  Clock3,
  GraduationCap,
  LayoutDashboard,
  ListTodo,
  Settings,
  Target,
  Trophy,
  UsersRound
} from "lucide-react";

export const appNavigation = [
  { to: "/internships", label: "My Internship", Icon: BriefcaseBusiness },
  { to: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { to: "/journal", label: "Daily journal", Icon: BookOpen },
  { to: "/tasks", label: "Tasks", Icon: ListTodo },
  { to: "/teams", label: "Team projects", Icon: UsersRound },
  { to: "/goals", label: "Goals & Milestones", Icon: Target },
  { to: "/calendar", label: "Calendar", Icon: CalendarDays },
  { to: "/skills", label: "Skills & Learning", Icon: GraduationCap },
  { to: "/attendance", label: "Attendance", Icon: Clock3 },
  { to: "/reports", label: "Reports", Icon: BarChart3 },
  { to: "/knowledge", label: "Knowledge Vault", Icon: BookOpen },
  { to: "/achievements", label: "Achievements", Icon: Trophy },
  { to: "/notifications", label: "Notifications", Icon: Bell },
  { to: "/settings", label: "Settings", Icon: Settings }
] as const;

export function isAppNavigationActive(pathname: string, to: string): boolean {
  if (to === "/internships") {
    return pathname === to || pathname.startsWith(`${to}/`);
  }
  if (to === "/notifications") {
    return pathname === to || pathname === "/settings/notifications";
  }
  if (to === "/settings") {
    return pathname === to || pathname === "/settings/privacy";
  }
  return pathname === to;
}
