import type { Firestore, QueryDocumentSnapshot } from "firebase/firestore";
import type { Internship } from "../internship/internshipService";
import {
  listDashboardEvents,
  listDashboardGoals,
  type DashboardEvent,
  type DashboardGoal
} from "./dashboardService";
import {
  listAttendanceDays,
  listTaskDeadlines,
  type AttendanceDay,
  type Task
} from "./productivityService";
import {
  listInternshipWorkspaceCalendarRecords,
  type InternshipMilestone,
  type InternshipReview,
  type ScheduleException
} from "../workspace/internshipWorkspaceService";
import { listLearningActivitiesInRange, type LearningActivity } from "./skillsLearningService";

export type CalendarEventCategory =
  | "meeting"
  | "personal"
  | "learning"
  | "review"
  | "interview"
  | "university"
  | "other";

export interface CalendarEventInput {
  title: string;
  description: string;
  category: CalendarEventCategory;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  timezone: string;
  location: string;
  meetingUrl: string;
}

export interface CalendarEvent extends CalendarEventInput {
  id: string;
  revision: number;
}

export interface CalendarSourceData {
  tasks: Task[];
  attendanceDays: AttendanceDay[];
  dashboardEvents: DashboardEvent[];
  goals: DashboardGoal[];
  milestones: InternshipMilestone[];
  scheduleExceptions: ScheduleException[];
  reviews: InternshipReview[];
  learningActivities: LearningActivity[];
  userEvents: CalendarEvent[];
}

export interface CalendarItem {
  id: string;
  sourceId: string;
  sourceType: string;
  title: string;
  date: string;
  endDate: string;
  startTime: string;
  endTime: string;
  category: string;
  description: string;
  status: string;
  priority: string;
  link: string;
  allDay: boolean;
  userEvent: CalendarEvent | null;
}

export async function listCalendarSourceData(
  firestore: Firestore,
  uid: string,
  internship: Internship,
  startDate: string,
  endDate: string
): Promise<CalendarSourceData> {
  validateDateRange(startDate, endDate);
  const [tasks, attendanceDays, dashboardEvents, goals, milestones, scheduleExceptions, reviews, learningActivities, userEvents] = await Promise.all([
    listTaskDeadlines(firestore, uid, internship.id, startDate, endDate),
    listAttendanceDays(firestore, uid, internship.id, startDate, endDate),
    listDashboardEvents(firestore, uid, internship.id, startDate, endDate),
    listDashboardGoals(firestore, uid, internship.id),
    listInternshipWorkspaceCalendarRecords<InternshipMilestone>(firestore, uid, internship.id, "milestones", startDate, endDate),
    listInternshipWorkspaceCalendarRecords<ScheduleException>(firestore, uid, internship.id, "scheduleExceptions", startDate, endDate),
    listInternshipWorkspaceCalendarRecords<InternshipReview>(firestore, uid, internship.id, "reviews", startDate, endDate),
    listLearningActivitiesInRange(firestore, uid, internship.id, startDate, endDate),
    listCalendarEvents(firestore, uid, internship.id, startDate, endDate)
  ]);
  return { tasks, attendanceDays, dashboardEvents, goals, milestones, scheduleExceptions, reviews, learningActivities, userEvents };
}

export function buildCalendarItems(
  source: CalendarSourceData,
  internship: Internship,
  startDate: string,
  endDate: string
): CalendarItem[] {
  const items: CalendarItem[] = [];
  const attendanceByDate = new Map(source.attendanceDays.map((day) => [day.businessDate, day]));
  const exceptionsByDate = new Map(source.scheduleExceptions.map((exception) => [exception.date, exception]));
  const goalMilestoneKeys = new Set<string>();

  for (const task of source.tasks) {
    if (!task.dueDate) continue;
    items.push(item({
      id: `task:${task.id}`,
      sourceId: task.id,
      sourceType: "task",
      title: task.title,
      date: task.dueDate,
      category: "tasks",
      description: task.description,
      status: task.status,
      priority: task.priority,
      link: "/tasks"
    }));
  }

  for (const attendance of source.attendanceDays) {
    const category = attendance.dayType === "leave" ? "leave"
      : attendance.dayType === "holiday" ? "holidays" : "attendance";
    items.push(item({
      id: `attendance:${attendance.businessDate}`,
      sourceId: attendance.businessDate,
      sourceType: "attendance",
      title: attendance.note || attendance.dayType.replace(/([A-Z])/g, " $1"),
      date: attendance.businessDate,
      category,
      description: attendance.note,
      status: attendance.dayType,
      link: "/attendance"
    }));
  }

  for (const event of source.dashboardEvents) {
    const category = event.type === "meeting" ? "meetings"
      : event.type === "report" || event.type === "evaluation" ? "milestones" : "other";
    items.push(item({
      id: `dashboard-event:${event.id}`,
      sourceId: event.id,
      sourceType: "dashboard-event",
      title: event.title,
      date: event.date,
      category,
      description: "",
      status: event.type,
      link: "/dashboard"
    }));
  }

  for (const goal of source.goals) {
    if (goal.targetDate && goal.targetDate >= startDate && goal.targetDate <= endDate) {
      items.push(item({
        id: `goal:${goal.id}`,
        sourceId: goal.id,
        sourceType: "goal",
        title: goal.title,
        date: goal.targetDate,
        category: "goals",
        description: goal.description,
        status: goal.status,
        link: `/goals?goalId=${encodeURIComponent(goal.id)}`
      }));
    }
    goal.milestones.forEach((milestone, index) => {
      if (!milestone.targetDate || milestone.targetDate < startDate || milestone.targetDate > endDate) return;
      const key = `${goal.id}|${milestone.targetDate}|${normalizeTitle(milestone.title)}`;
      goalMilestoneKeys.add(key);
      items.push(item({
        id: `goal-milestone:${goal.id}:${index}`,
        sourceId: goal.id,
        sourceType: "goal-milestone",
        title: milestone.title,
        date: milestone.targetDate,
        category: "milestones",
        description: goal.title,
        status: milestone.completed ? "completed" : "upcoming",
        link: `/goals?goalId=${encodeURIComponent(goal.id)}`
      }));
    });
  }

  for (const milestone of source.milestones) {
    const duplicate = milestone.goalId
      ? goalMilestoneKeys.has(`${milestone.goalId}|${milestone.date}|${normalizeTitle(milestone.title)}`)
      : false;
    if (duplicate) continue;
    items.push(item({
      id: `internship-milestone:${milestone.id}`,
      sourceId: milestone.id,
      sourceType: "internship-milestone",
      title: milestone.title,
      date: milestone.date,
      category: "milestones",
      description: milestone.notes,
      status: milestone.type,
      link: "/internships"
    }));
  }

  for (const review of source.reviews) {
    items.push(item({
      id: `review:${review.id}`,
      sourceId: review.id,
      sourceType: "internship-review",
      title: `${review.type === "checkIn" ? "Check-in" : `${review.type} review`}${review.from ? ` · ${review.from}` : ""}`,
      date: review.date,
      category: "meetings",
      description: review.comment,
      status: review.type,
      link: "/internships"
    }));
  }

  for (const activity of source.learningActivities) {
    items.push(item({
      id: `learning-activity:${activity.id}`,
      sourceId: activity.id,
      sourceType: "learning-activity",
      title: activity.title,
      date: activity.activityDate,
      category: "learning",
      description: activity.practicalApplication || activity.keyTakeaways || activity.description,
      status: "completed",
      link: "/skills"
    }));
  }

  for (const exception of source.scheduleExceptions) {
    const recorded = attendanceByDate.get(exception.date);
    if (recorded && ((recorded.dayType === "leave" && exception.type === "leave")
      || (recorded.dayType === "holiday" && exception.type === "holiday")
      || (recorded.dayType === "nonWorkingDay" && exception.type === "nonWorkingDay"))) continue;
    const category = exception.type === "leave" ? "leave"
      : exception.type === "holiday" ? "holidays" : "attendance";
    items.push(item({
      id: `schedule-exception:${exception.id}`,
      sourceId: exception.id,
      sourceType: "schedule-exception",
      title: exception.note || exception.type.replace(/([A-Z])/g, " $1"),
      date: exception.date,
      category,
      description: exception.note,
      status: exception.type,
      startTime: exception.type === "specialWorkingDay" ? internship.startTime : "",
      endTime: exception.type === "specialWorkingDay" ? internship.endTime : "",
      link: "/internships"
    }));
  }

  const days = datesBetween(startDate, endDate);
  for (const date of days) {
    if (date < internship.startDate || date > internship.endDate) continue;
    const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
    const exception = exceptionsByDate.get(date);
    const recorded = attendanceByDate.get(date);
    const isScheduled = exception?.type === "specialWorkingDay"
      || (!exception && internship.scheduledWeekdays.includes(weekday));
    if (!isScheduled || ["holiday", "leave", "nonWorkingDay"].includes(exception?.type ?? "")
      || exception?.type === "specialWorkingDay"
      || (recorded && recorded.dayType !== "work")) continue;
    if (recorded) continue;
    items.push(item({
      id: `schedule:${date}`,
      sourceId: internship.id,
      sourceType: "internship-schedule",
      title: "Scheduled workday",
      date,
      category: "attendance",
      description: `${internship.startTime}–${internship.endTime} · ${internship.timezone}`,
      startTime: internship.startTime,
      endTime: internship.endTime,
      link: "/attendance"
    }));
  }

  for (const [date, title] of [[internship.startDate, "Internship starts"], [internship.endDate, "Internship ends"]] as const) {
    if (date >= startDate && date <= endDate) {
      items.push(item({
        id: `internship:${title}`,
        sourceId: internship.id,
        sourceType: "internship",
        title,
        date,
        category: "internship",
        description: internship.company,
        link: "/internships"
      }));
    }
  }

  for (const event of source.userEvents) {
    items.push(item({
      id: `calendar-event:${event.id}`,
      sourceId: event.id,
      sourceType: "calendar-event",
      title: event.title,
      date: event.startDate,
      endDate: event.endDate,
      startTime: event.allDay ? "" : event.startTime,
      endTime: event.allDay ? "" : event.endTime,
      category: calendarCategory(event.category),
      description: event.description,
      allDay: event.allDay,
      status: "upcoming",
      link: "",
      userEvent: event
    }));
  }

  return items.sort((left, right) => left.date.localeCompare(right.date)
    || left.startTime.localeCompare(right.startTime)
    || left.title.localeCompare(right.title));
}

export async function createCalendarEvent(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: CalendarEventInput
): Promise<void> {
  validateCalendarEvent(input);
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(sdk.collection(firestore, "users", uid, "internships", internshipId, "calendarEvents"));
  await sdk.setDoc(reference, {
    ...input,
    title: input.title.trim(),
    description: input.description.trim(),
    location: input.location.trim(),
    meetingUrl: input.meetingUrl.trim(),
    revision: 1,
    schemaVersion: 1,
    createdAt: sdk.serverTimestamp(),
    updatedAt: sdk.serverTimestamp()
  });
}

export async function updateCalendarEvent(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  event: CalendarEvent
): Promise<void> {
  validateCalendarEvent(event);
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "calendarEvents", event.id);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists() || snapshot.data().revision !== event.revision) {
      throw new Error("This event changed elsewhere. Reload it before saving.");
    }
    const { id: _id, revision: _revision, ...fields } = event;
    transaction.update(reference, {
      ...fields,
      title: event.title.trim(),
      description: event.description.trim(),
      location: event.location.trim(),
      meetingUrl: event.meetingUrl.trim(),
      revision: event.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function deleteCalendarEvent(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  eventId: string
): Promise<void> {
  const sdk = await import("firebase/firestore");
  await sdk.deleteDoc(sdk.doc(firestore, "users", uid, "internships", internshipId, "calendarEvents", eventId));
}

async function listCalendarEvents(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  startDate: string,
  endDate: string
): Promise<CalendarEvent[]> {
  const sdk = await import("firebase/firestore");
  const collection = sdk.collection(firestore, "users", uid, "internships", internshipId, "calendarEvents");
  const result = await sdk.getDocs(sdk.query(
    collection,
    sdk.where("startDate", ">=", startDate),
    sdk.where("startDate", "<=", endDate),
    sdk.orderBy("startDate", "asc"),
    sdk.limit(200)
  ));
  return result.docs.map(parseCalendarEvent);
}

function parseCalendarEvent(document: QueryDocumentSnapshot): CalendarEvent {
  const data = document.data();
  if (typeof data.title !== "string" || typeof data.description !== "string"
    || !isCategory(data.category) || typeof data.startDate !== "string"
    || typeof data.endDate !== "string" || typeof data.startTime !== "string"
    || typeof data.endTime !== "string" || typeof data.allDay !== "boolean"
    || typeof data.timezone !== "string" || typeof data.location !== "string"
    || typeof data.meetingUrl !== "string") {
    throw new Error("A calendar event has invalid fields and could not be displayed.");
  }
  const input: CalendarEventInput = {
    title: data.title,
    description: data.description,
    category: data.category,
    startDate: data.startDate,
    endDate: data.endDate,
    startTime: data.startTime,
    endTime: data.endTime,
    allDay: data.allDay,
    timezone: data.timezone,
    location: data.location,
    meetingUrl: data.meetingUrl
  };
  if (!isPositiveInteger(data.revision)) throw new Error("A calendar event has an invalid revision.");
  validateCalendarEvent(input);
  return { ...input, id: document.id, revision: data.revision };
}

function validateCalendarEvent(input: CalendarEventInput): void {
  if (!input.title.trim() || input.title.length > 160 || input.description.length > 3000
    || !isCategory(input.category) || !isDate(input.startDate) || !isDate(input.endDate)
    || input.startDate > input.endDate || typeof input.allDay !== "boolean"
    || input.timezone.length > 100 || !isTimezone(input.timezone)
    || input.location.length > 300 || input.meetingUrl.length > 2048
    || (input.meetingUrl !== "" && !isHttpsUrl(input.meetingUrl))) {
    throw new Error("Check the event details, dates, timezone, and location.");
  }
  if (input.allDay) {
    if (input.startTime !== "" || input.endTime !== "") throw new Error("All-day events should not include a time.");
  } else if (!isTime(input.startTime) || !isTime(input.endTime)
    || (input.startDate === input.endDate && input.startTime >= input.endTime)) {
    throw new Error("Choose a valid event start and end time.");
  }
}

function item(input: Partial<CalendarItem> & Pick<CalendarItem, "id" | "sourceId" | "sourceType" | "title" | "date" | "category">): CalendarItem {
  return {
    endDate: input.endDate ?? input.date,
    startTime: input.startTime ?? "",
    endTime: input.endTime ?? "",
    description: input.description ?? "",
    status: input.status ?? "",
    priority: input.priority ?? "",
    link: input.link ?? "",
    allDay: input.allDay ?? !input.startTime,
    userEvent: input.userEvent ?? null,
    ...input
  };
}

function calendarCategory(category: CalendarEventCategory): string {
  return category === "meeting" || category === "review" || category === "interview" || category === "university"
    ? "meetings"
    : category === "personal" ? "personal"
      : category === "learning" ? "learning" : "other";
}

function datesBetween(start: string, end: string): string[] {
  const dates: string[] = [];
  const current = new Date(`${start}T00:00:00.000Z`);
  const final = new Date(`${end}T00:00:00.000Z`);
  while (current <= final) {
    dates.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return dates;
}

function validateDateRange(start: string, end: string): void {
  if (!isDate(start) || !isDate(end) || start > end) throw new Error("Choose a valid calendar date range.");
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function isTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function isCategory(value: unknown): value is CalendarEventCategory {
  return value === "meeting" || value === "personal" || value === "learning" || value === "review"
    || value === "interview" || value === "university" || value === "other";
}

function isPositiveInteger(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) > 0;
}

function normalizeTitle(value: string): string {
  return value.trim().toLocaleLowerCase();
}
