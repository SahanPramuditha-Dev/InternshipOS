export interface DashboardInsight {
  id: "overdue-tasks" | "journal-reflection" | "daily-focus" | "track-skill";
  title: string;
  description: string;
  actionLabel: string;
  href: string;
}

export function getDashboardInsights({
  overdueTaskCount,
  hasOpenTasks,
  hasOpenFocusedTask,
  activityMinutesToday,
  hasJournalEntryToday,
  skillCount,
  skillsAvailable
}: {
  overdueTaskCount: number;
  hasOpenTasks: boolean;
  hasOpenFocusedTask: boolean;
  activityMinutesToday: number;
  hasJournalEntryToday: boolean;
  skillCount: number;
  skillsAvailable: boolean;
}): DashboardInsight[] {
  const insights: DashboardInsight[] = [];

  if (overdueTaskCount > 0) {
    insights.push({
      id: "overdue-tasks",
      title: "Review overdue tasks",
      description: `${overdueTaskCount} open task${overdueTaskCount === 1 ? " is" : "s are"} past the due date. Update a date or choose a smaller next step.`,
      actionLabel: "Review tasks",
      href: "/tasks"
    });
  }

  if (activityMinutesToday > 0 && !hasJournalEntryToday) {
    insights.push({
      id: "journal-reflection",
      title: "Add a reflection for today",
      description: "Activity is recorded for today, but there isn't a saved journal entry yet.",
      actionLabel: "Open today's journal",
      href: "/journal"
    });
  }

  if (hasOpenTasks && !hasOpenFocusedTask) {
    insights.push({
      id: "daily-focus",
      title: "Choose a task for today's focus",
      description: "You have open work, but none of those tasks are in today's focus list.",
      actionLabel: "Browse tasks",
      href: "/tasks"
    });
  }

  if (skillsAvailable && skillCount === 0) {
    insights.push({
      id: "track-skill",
      title: "Track a skill you're practising",
      description: "Recording a skill makes it easier to connect learning activities to your growth.",
      actionLabel: "Open skills",
      href: "/skills"
    });
  }

  return insights;
}
