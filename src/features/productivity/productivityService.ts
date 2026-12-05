import type { DocumentSnapshot, Firestore, QueryDocumentSnapshot, Timestamp as FirestoreTimestamp } from "firebase/firestore";

export type ActivityCategory = "development" | "meeting" | "learning" | "testing" | "unplanned";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type TaskStatus = "todo" | "inProgress" | "blocked" | "review" | "done" | "cancelled";
export type TaskSource = "supervisor" | "teamMember" | "self" | "other";
export type AttendanceDayType = "work" | "leave" | "holiday" | "absence" | "nonWorkingDay";

export interface TaskSubtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface DailyLog {
  businessDate: string;
  timezone: string;
  title: string;
  summary: string;
  body: string;
  priorities: string;
  accomplishments: string;
  learning: string;
  challenges: string;
  solutions: string;
  reflection: string;
  achievements: string;
  tomorrowFocus: string;
  tags: string[];
  relatedTaskIds: string[];
  relatedSkillIds: string[];
  relatedGoalIds: string[];
  relatedEventIds: string[];
  status: "draft" | "published";
  recordedAt?: string | null;
  submittedAt?: string | null;
  isLate?: boolean;
  editCount?: number;
  revision: number;
}

export interface DailyLogHistoryPage {
  items: DailyLog[];
  nextCursor: string | null;
}

export async function updateTaskPriority(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  taskId: string,
  priority: TaskPriority
): Promise<void> {
  if (!isTaskPriority(priority)) throw new Error("Choose a valid task priority.");
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "tasks", taskId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) throw new Error("This task no longer exists.");
    const data = snapshot.data();
    if (!isPositiveInteger(data.revision)) throw new Error("The task revision is invalid. Refresh before editing.");
    if (data.priority === priority) return;
    transaction.update(reference, {
      priority,
      revision: data.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export interface Activity {
  id: string;
  workDate: string;
  timezone: string;
  searchTitle: string;
  title: string;
  category: ActivityCategory;
  description: string;
  startAt: FirestoreTimestamp;
  endAt: FirestoreTimestamp;
  taskId: string | null;
  unplanned: boolean;
  revision: number;
}

export interface ActivityInput {
  workDate: string;
  timezone: string;
  title: string;
  category: ActivityCategory;
  description: string;
  startAt: Date;
  endAt: Date;
  taskId: string | null;
  unplanned: boolean;
}

export interface Task {
  id: string;
  searchTitle: string;
  title: string;
  description: string;
  category: string;
  priority: TaskPriority;
  startDate: string;
  dueDate: string | null;
  status: TaskStatus;
  source: TaskSource;
  assigner: string;
  instructions: string;
  expectedOutcome: string;
  evidenceLinks: string[];
  notes: string;
  estimatedMinutes: number | null;
  parentTaskId: string | null;
  blockerIds: string[];
  tags: string[];
  subtasks: TaskSubtask[];
  goalIds: string[];
  skillIds: string[];
  projectId: string | null;
  responsibilityId: string | null;
  archivedAt: FirestoreTimestamp | null;
  completedAt: FirestoreTimestamp | null;
  actualCompletedDate?: string | null;
  actualDurationMinutes?: number | null;
  deadlineHistory?: Array<{ previousDueDate: string | null; dueDate: string | null; changedAt: unknown; reason: string }>;
  createdAt: FirestoreTimestamp | null;
  updatedAt: FirestoreTimestamp | null;
  revision: number;
}

export interface TaskInput {
  title: string;
  description: string;
  category: string;
  priority: TaskPriority;
  startDate: string;
  dueDate: string | null;
  source: TaskSource;
  assigner: string;
  instructions: string;
  expectedOutcome: string;
  estimatedMinutes: number | null;
  actualCompletedDate?: string | null;
  actualDurationMinutes?: number | null;
  rescheduleReason?: string;
  tags?: string[];
  subtasks?: TaskSubtask[];
  blockerIds?: string[];
  evidenceLinks?: string[];
  notes?: string;
  goalIds?: string[];
  skillIds?: string[];
  projectId?: string | null;
  responsibilityId?: string | null;
}

export interface TaskPage {
  items: Task[];
  nextCursor: QueryDocumentSnapshot | null;
}

export interface TaskUpdate {
  id: string;
  text: string;
  progressPercent: number;
  createdAt: FirestoreTimestamp;
}

export interface TaskSummary {
  total: number;
  completed: number;
  inProgress: number;
  overdue: number;
}

export interface GoalTaskProgress {
  total: number;
  completed: number;
}

export interface AttendanceDay {
  businessDate: string;
  timezone: string;
  dayType: AttendanceDayType;
  leaveType: string;
  note: string;
  overtimeStatus?: "none" | "voluntary" | "supervisorRequested" | "approved" | "unapproved" | "compensated";
  overtimeMinutes?: number;
  leaveStatus?: "none" | "requested" | "approved" | "unapproved";
  compensationStatus?: "none" | "pending" | "approved" | "paid";
  activeSessionId: string | null;
  revision: number;
}

export interface AttendanceSession {
  id: string;
  checkInAt: FirestoreTimestamp;
  checkOutAt: FirestoreTimestamp | null;
  activeBreakId: string | null;
  breaksCount: number;
  breaks: AttendanceBreak[];
  correctionReason?: string;
  correctedAt?: FirestoreTimestamp | null;
}

export interface AttendanceBreak {
  id: string;
  startAt: FirestoreTimestamp;
  endAt: FirestoreTimestamp | null;
}

const pageSize = 100;

export async function getDailyLog(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  businessDate: string
): Promise<DailyLog | null> {
  const sdk = await import("firebase/firestore");
  const snapshot = await sdk.getDoc(sdk.doc(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "dailyLogs",
    businessDate
  ));
  if (!snapshot.exists() || snapshot.data().deletedAt) return null;
  return parseDailyLog(businessDate, snapshot.data());
}

function parseDailyLog(businessDate: string, data: Record<string, unknown>): DailyLog {
  const optionalStrings = ["title", "summary", "body", "achievements"] as const;
  const optionalLists = ["tags", "relatedTaskIds", "relatedSkillIds", "relatedGoalIds", "relatedEventIds"] as const;
  if (
    data.businessDate !== businessDate
    || typeof data.timezone !== "string"
    || optionalStrings.some((key) => data[key] !== undefined && !isString(data[key], key === "body" ? 20000 : key === "title" ? 160 : key === "summary" ? 2000 : 5000))
    || optionalLists.some((key) => data[key] !== undefined && !isStringList(data[key], key === "tags" ? 20 : 50, key === "tags" ? 40 : 128))
    || !isString(data.priorities, 3000)
    || !isString(data.accomplishments, 5000)
    || !isString(data.learning, 5000)
    || !isString(data.challenges, 5000)
    || !isString(data.solutions, 5000)
    || !isString(data.reflection, 10000)
    || !isString(data.tomorrowFocus, 3000)
    || (data.status !== "draft" && data.status !== "published")
    || !isPositiveInteger(data.revision)
    || data.schemaVersion !== 1
  ) {
    throw new Error("This daily journal record has invalid data and could not be displayed.");
  }
  return {
    businessDate,
    timezone: data.timezone,
    title: optionalString(data.title),
    summary: optionalString(data.summary),
    body: optionalString(data.body),
    priorities: data.priorities,
    accomplishments: data.accomplishments,
    learning: data.learning,
    challenges: data.challenges,
    solutions: data.solutions,
    reflection: data.reflection,
    achievements: optionalString(data.achievements),
    tomorrowFocus: data.tomorrowFocus,
    tags: optionalStringList(data.tags),
    relatedTaskIds: optionalStringList(data.relatedTaskIds),
    relatedSkillIds: optionalStringList(data.relatedSkillIds),
    relatedGoalIds: optionalStringList(data.relatedGoalIds),
    relatedEventIds: optionalStringList(data.relatedEventIds),
    status: data.status,
    recordedAt: isTimestamp(data.recordedAt) ? data.recordedAt.toDate().toISOString() : null,
    submittedAt: isTimestamp(data.submittedAt) ? data.submittedAt.toDate().toISOString() : null,
    isLate: data.isLate === true,
    editCount: Number.isInteger(Number(data.editCount)) ? Number(data.editCount) : 0,
    revision: data.revision
  };
}

export async function listDailyLogs(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  startDate: string,
  endDate: string
): Promise<DailyLog[]> {
  validateDateRange(startDate, endDate);
  const sdk = await import("firebase/firestore");
  const reference = sdk.collection(firestore, "users", uid, "internships", internshipId, "dailyLogs");
  const result = await sdk.getDocs(sdk.query(
    reference,
    sdk.where("businessDate", ">=", startDate),
    sdk.where("businessDate", "<=", endDate),
    sdk.orderBy("businessDate", "asc"),
    sdk.limit(31)
  ));
  return result.docs
    .filter((document) => !document.data().deletedAt)
    .map((document) => parseDailyLog(document.id, document.data()));
}

export async function listDailyLogHistoryPage(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  startDate: string,
  endDate: string,
  cursor: string | null,
  limit = 31
): Promise<DailyLogHistoryPage> {
  validateDateRange(startDate, endDate);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new Error("The journal history page size must be between 1 and 100 records.");
  }
  const sdk = await import("firebase/firestore");
  const reference = sdk.collection(firestore, "users", uid, "internships", internshipId, "dailyLogs");
  const constraints = [
    sdk.where("businessDate", ">=", startDate),
    sdk.where("businessDate", "<=", endDate),
    sdk.orderBy("businessDate", "desc"),
    ...(cursor ? [sdk.startAfter(cursor)] : []),
    sdk.limit(limit)
  ];
  const result = await sdk.getDocs(sdk.query(reference, ...constraints));
  const lastDocument = result.docs[result.docs.length - 1];
  return {
    items: result.docs
      .filter((document) => !document.data().deletedAt)
      .map((document) => parseDailyLog(document.id, document.data())),
    nextCursor: result.docs.length === limit && lastDocument ? lastDocument.id : null
  };
}

export async function saveDailyLog(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: DailyLog
): Promise<number> {
  validateDailyLog(input);
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "dailyLogs",
    input.businessDate
  );
  return sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (snapshot.exists()) {
      const current = snapshot.data();
      if (current.deletedAt != null) {
        throw new Error("This journal entry was removed. Restore it before editing.");
      }
      if (!isPositiveInteger(current.revision)) {
        throw new Error("The daily journal revision is invalid. Refresh before editing.");
      }
      if (current.revision !== input.revision) {
        throw new Error("This daily journal changed elsewhere. Reload it before saving.");
      }
      const fields = logFields(input);
      if (Object.entries(fields).every(([key, value]) => JSON.stringify(current[key]) === JSON.stringify(value))) {
        return current.revision;
      }
      transaction.update(reference, {
        ...fields,
        isLate: isLateJournalDate(input.businessDate, input.timezone),
        editCount: Number.isInteger(current.editCount) ? current.editCount + 1 : 1,
        ...(input.status === "published" ? { submittedAt: sdk.serverTimestamp() } : {}),
        revision: current.revision + 1,
        updatedAt: sdk.serverTimestamp()
      });
      return current.revision + 1;
    }
    if (input.revision !== 0) {
      throw new Error("This daily journal no longer exists. Reload before saving.");
    }
    transaction.set(reference, {
      ...logFields(input),
      recordedAt: sdk.serverTimestamp(),
      submittedAt: input.status === "published" ? sdk.serverTimestamp() : null,
      isLate: isLateJournalDate(input.businessDate, input.timezone),
      editCount: 0,
      revision: 1,
      schemaVersion: 1,
      deletedAt: null,
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    });
    return 1;
  });
}

export async function deleteDailyLog(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  businessDate: string,
  expectedRevision: number
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "dailyLogs", businessDate);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) throw new Error("This journal entry no longer exists.");
    const current = snapshot.data();
    if (current.deletedAt != null) throw new Error("This journal entry has already been removed.");
    if (!isPositiveInteger(current.revision) || current.revision !== expectedRevision) {
      throw new Error("This journal entry changed elsewhere. Reload before removing it.");
    }
    transaction.update(reference, {
      deletedAt: sdk.serverTimestamp(),
      revision: current.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function restoreDailyLog(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  businessDate: string
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "dailyLogs", businessDate);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) throw new Error("This journal entry no longer exists.");
    const current = snapshot.data();
    if (current.deletedAt == null) return;
    if (!isPositiveInteger(current.revision)) throw new Error("The daily journal revision is invalid. Refresh before restoring it.");
    transaction.update(reference, {
      deletedAt: null,
      revision: current.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function listActivities(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  startDate: string,
  endDate: string,
  maxRecords = pageSize
): Promise<Activity[]> {
  validateDateRange(startDate, endDate);
  if (!Number.isInteger(maxRecords) || maxRecords < 1 || maxRecords > 200) {
    throw new Error("The activity query limit must be between 1 and 200 records.");
  }
  const sdk = await import("firebase/firestore");
  const reference = sdk.collection(firestore, "users", uid, "internships", internshipId, "activities");
  const result = await sdk.getDocs(sdk.query(
    reference,
    sdk.where("workDate", ">=", startDate),
    sdk.where("workDate", "<=", endDate),
    sdk.orderBy("workDate", "asc"),
    sdk.orderBy("startAt", "asc"),
    sdk.limit(maxRecords)
  ));
  return result.docs.filter((document) => !document.data().deletedAt).map(parseActivity);
}

export async function listDeletedActivities(
  firestore: Firestore,
  uid: string,
  internshipId: string
): Promise<Activity[]> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.collection(firestore, "users", uid, "internships", internshipId, "activities");
  const result = await sdk.getDocs(sdk.query(
    reference,
    sdk.where("deletedAt", "!=", null),
    sdk.orderBy("deletedAt", "desc"),
    sdk.limit(pageSize)
  ));
  return result.docs.map(parseActivity);
}

export async function createActivity(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: ActivityInput
): Promise<string> {
  validateActivity(input);
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(sdk.collection(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "activities"
  ));
  await sdk.setDoc(reference, {
    title: input.title.trim(),
    description: input.description.trim(),
    searchTitle: normalizeSearchTitle(input.title),
    workDate: input.workDate,
    timezone: input.timezone,
    category: input.category,
    taskId: input.taskId,
    unplanned: input.unplanned,
    startAt: sdk.Timestamp.fromDate(input.startAt),
    endAt: sdk.Timestamp.fromDate(input.endAt),
    revision: 1,
    schemaVersion: 1,
    meeting: null,
    deletedAt: null,
    createdAt: sdk.serverTimestamp(),
    updatedAt: sdk.serverTimestamp()
  });
  return reference.id;
}

export async function updateActivity(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  activityId: string,
  input: ActivityInput,
  expectedRevision: number
): Promise<void> {
  validateActivity(input);
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "activities", activityId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) throw new Error("This activity no longer exists.");
    const current = snapshot.data();
    if (current.deletedAt != null) throw new Error("This activity has already been removed.");
    if (!isPositiveInteger(current.revision) || current.revision !== expectedRevision) {
      throw new Error("This activity changed elsewhere. Refresh before saving your edits.");
    }
    transaction.update(reference, {
      title: input.title.trim(),
      description: input.description.trim(),
      searchTitle: normalizeSearchTitle(input.title),
      workDate: input.workDate,
      timezone: input.timezone,
      category: input.category,
      taskId: input.taskId,
      unplanned: input.unplanned,
      startAt: sdk.Timestamp.fromDate(input.startAt),
      endAt: sdk.Timestamp.fromDate(input.endAt),
      revision: current.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function deleteActivity(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  activityId: string
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "activities", activityId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) return;
    const data = snapshot.data();
    if (!isPositiveInteger(data.revision)) throw new Error("The activity revision is invalid. Refresh before removing it.");
    transaction.update(reference, {
      deletedAt: sdk.serverTimestamp(),
      revision: data.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function restoreActivity(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  activityId: string
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "activities", activityId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) throw new Error("This activity no longer exists.");
    const data = snapshot.data();
    if (data.deletedAt == null) return;
    if (!isPositiveInteger(data.revision)) throw new Error("The activity revision is invalid. Refresh before restoring it.");
    transaction.update(reference, {
      deletedAt: null,
      revision: data.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function listTasks(
  firestore: Firestore,
  uid: string,
  internshipId: string
): Promise<Task[]> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.collection(firestore, "users", uid, "internships", internshipId, "tasks");
  const result = await sdk.getDocs(sdk.query(
    reference,
    sdk.orderBy("dueDate", "asc"),
    sdk.limit(pageSize)
  ));
  return result.docs.filter((document) => !document.data().deletedAt).map(parseTask);
}

export async function listTaskDeadlines(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  startDate: string,
  endDate: string
): Promise<Task[]> {
  validateDateRange(startDate, endDate);
  const sdk = await import("firebase/firestore");
  const reference = sdk.collection(firestore, "users", uid, "internships", internshipId, "tasks");
  const result = await sdk.getDocs(sdk.query(
    reference,
    sdk.where("dueDate", ">=", startDate),
    sdk.where("dueDate", "<=", endDate),
    sdk.orderBy("dueDate", "asc"),
    sdk.limit(200)
  ));
  return result.docs.filter((document) => !document.data().deletedAt && document.data().archivedAt == null).map(parseTask);
}

export async function listTaskPage(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  cursor: QueryDocumentSnapshot | null
): Promise<TaskPage> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.collection(firestore, "users", uid, "internships", internshipId, "tasks");
  const result = await sdk.getDocs(sdk.query(
    reference,
    sdk.orderBy("dueDate", "asc"),
    ...(cursor ? [sdk.startAfter(cursor)] : []),
    sdk.limit(pageSize)
  ));
  return {
    items: result.docs.filter((document) => !document.data().deletedAt).map(parseTask),
    nextCursor: result.docs.length === pageSize ? result.docs[result.docs.length - 1] : null
  };
}

export async function listTasksForGoal(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  goalId: string
): Promise<Task[]> {
  if (!goalId || goalId.length > 128) throw new Error("Choose a valid goal.");
  const sdk = await import("firebase/firestore");
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "tasks"),
    sdk.where("goalIds", "array-contains", goalId),
    sdk.limit(50)
  ));
  return result.docs.filter((document) => !document.data().deletedAt).map(parseTask);
}

export async function getTaskById(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  taskId: string
): Promise<Task | null> {
  if (!taskId || taskId.length > 128) return null;
  const sdk = await import("firebase/firestore");
  const snapshot = await sdk.getDoc(sdk.doc(
    firestore, "users", uid, "internships", internshipId, "tasks", taskId
  ));
  return snapshot.exists() && !snapshot.data().deletedAt ? parseTask(snapshot) : null;
}

export async function getTaskSummary(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  today: string
): Promise<TaskSummary> {
  validateDateOnly(today);
  const sdk = await import("firebase/firestore");
  const reference = sdk.collection(firestore, "users", uid, "internships", internshipId, "tasks");
  const notDeleted = sdk.where("deletedAt", "==", null);
  const count = async (...filters: ReturnType<typeof sdk.where>[]) => {
    const result = await sdk.getCountFromServer(sdk.query(reference, ...filters));
    return result.data().count;
  };
  const total = await count(notDeleted);
  const completed = await count(notDeleted, sdk.where("status", "==", "done"));
  const inProgress = await count(notDeleted, sdk.where("status", "==", "inProgress"));
  const overdue = await count(
    notDeleted,
    sdk.where("status", "in", ["todo", "inProgress", "blocked", "review"]),
    sdk.where("dueDate", "<", today)
  );
  return { total, completed, inProgress, overdue };
}

export async function createTask(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: TaskInput
): Promise<string> {
  validateTask(input);
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(sdk.collection(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "tasks"
  ));
  await sdk.setDoc(reference, {
    title: input.title.trim(),
    description: input.description.trim(),
    category: input.category.trim(),
    priority: input.priority,
    startDate: input.startDate,
    dueDate: input.dueDate,
    source: input.source,
    assigner: input.assigner.trim(),
    instructions: input.instructions.trim(),
    expectedOutcome: input.expectedOutcome.trim(),
    estimatedMinutes: input.estimatedMinutes,
    searchTitle: normalizeSearchTitle(input.title),
    status: "todo",
    parentTaskId: null,
    blockerIds: input.blockerIds ?? [],
    tags: input.tags ?? [],
    subtasks: input.subtasks ?? [],
    goalIds: input.goalIds ?? [],
    skillIds: input.skillIds ?? [],
    projectId: input.projectId ?? null,
    responsibilityId: input.responsibilityId ?? null,
    evidenceLinks: input.evidenceLinks ?? [],
    notes: input.notes ?? "",
    archivedAt: null,
    actualCompletedDate: input.actualCompletedDate ?? null,
    actualDurationMinutes: input.actualDurationMinutes ?? null,
    deadlineHistory: [],
    revision: 1,
    schemaVersion: 1,
    completedAt: null,
    deletedAt: null,
    createdAt: sdk.serverTimestamp(),
    updatedAt: sdk.serverTimestamp()
  });
  return reference.id;
}

export async function updateTask(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  taskId: string,
  input: TaskInput
): Promise<void> {
  validateTask(input);
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "tasks", taskId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) throw new Error("This task no longer exists.");
    const data = snapshot.data();
    if (!isPositiveInteger(data.revision)) throw new Error("The task revision is invalid. Refresh before editing.");
    if (data.dueDate !== input.dueDate
      && (!input.rescheduleReason?.trim() || input.rescheduleReason.trim().length > 500)) {
      throw new Error("Add a short reason when changing a task deadline.");
    }
    const blockerIds = input.blockerIds ?? [];
    if (blockerIds.includes(taskId)) throw new Error("A task cannot depend on itself.");
    const blockerSnapshots = await Promise.all(blockerIds.map((id) =>
      transaction.get(sdk.doc(firestore, "users", uid, "internships", internshipId, "tasks", id))
    ));
    if (blockerSnapshots.some((blocker) => !blocker.exists())) {
      throw new Error("One of the selected prerequisite tasks no longer exists.");
    }
    transaction.update(reference, {
      title: input.title.trim(),
      description: input.description.trim(),
      category: input.category.trim(),
      priority: input.priority,
      startDate: input.startDate,
      dueDate: input.dueDate,
      source: input.source,
      assigner: input.assigner.trim(),
      instructions: input.instructions.trim(),
      expectedOutcome: input.expectedOutcome.trim(),
      estimatedMinutes: input.estimatedMinutes,
      actualCompletedDate: input.actualCompletedDate ?? data.actualCompletedDate ?? null,
      actualDurationMinutes: input.actualDurationMinutes ?? data.actualDurationMinutes ?? null,
      deadlineHistory: data.dueDate !== input.dueDate
        ? [...(Array.isArray(data.deadlineHistory) ? data.deadlineHistory : []), {
          previousDueDate: data.dueDate ?? null,
          dueDate: input.dueDate,
          changedAt: sdk.serverTimestamp(),
          reason: input.rescheduleReason?.trim() ?? ""
        }]
        : (Array.isArray(data.deadlineHistory) ? data.deadlineHistory : []),
      blockerIds,
      tags: input.tags ?? [],
      subtasks: input.subtasks ?? [],
      goalIds: input.goalIds ?? [],
      skillIds: input.skillIds ?? [],
      evidenceLinks: input.evidenceLinks ?? [],
      notes: input.notes ?? "",
      searchTitle: normalizeSearchTitle(input.title),
      revision: data.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function updateTaskStatus(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  taskId: string,
  status: TaskStatus,
  actualCompletedDate?: string
): Promise<void> {
  if (!isTaskStatus(status)) throw new Error("Choose a valid task status.");
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "tasks", taskId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) throw new Error("This task no longer exists.");
    const data = snapshot.data();
    if (!isPositiveInteger(data.revision)) throw new Error("The task revision is invalid. Refresh before editing.");
    if (data.status === status) return;
    if (status === "inProgress" || status === "review" || status === "done") {
      const blockerIds = Array.isArray(data.blockerIds)
        ? data.blockerIds.filter((id: unknown): id is string => typeof id === "string")
        : [];
      const blockers = await Promise.all(blockerIds.map((id: string) =>
        transaction.get(sdk.doc(firestore, "users", uid, "internships", internshipId, "tasks", id))
      ));
      if (blockers.some((blocker) => !blocker.exists() || blocker.data().status !== "done")) {
        throw new Error("Complete this task’s prerequisite tasks before changing its status.");
      }
    }
    transaction.update(reference, {
      status,
      revision: data.revision + 1,
      completedAt: status === "done" ? sdk.serverTimestamp() : null,
      actualCompletedDate: status === "done"
        ? (actualCompletedDate && isDateOnly(actualCompletedDate) ? actualCompletedDate : null)
        : null,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function carryForwardTask(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  taskId: string,
  newDueDate: string,
  reason: string
): Promise<void> {
  validateDateOnly(newDueDate);
  if (!reason.trim() || reason.trim().length > 500) {
    throw new Error("Add a short reason when carrying a task forward.");
  }
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "tasks", taskId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists() || snapshot.data().deletedAt != null) {
      throw new Error("This task is no longer available.");
    }
    const data = snapshot.data();
    if (!isPositiveInteger(data.revision)) throw new Error("The task revision is invalid.");
    const deadlineHistory = Array.isArray(data.deadlineHistory) ? data.deadlineHistory : [];
    transaction.update(reference, {
      dueDate: newDueDate,
      deadlineHistory: [...deadlineHistory, {
        previousDueDate: data.dueDate ?? null,
        dueDate: newDueDate,
        changedAt: sdk.serverTimestamp(),
        reason: reason.trim(),
        action: "carryForward"
      }],
      revision: data.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function setTaskArchived(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  taskId: string,
  archived: boolean
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "tasks", taskId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) throw new Error("This task no longer exists.");
    const data = snapshot.data();
    if (!isPositiveInteger(data.revision)) throw new Error("The task revision is invalid. Refresh before editing.");
    if (Boolean(data.archivedAt) === archived) return;
    transaction.update(reference, {
      archivedAt: archived ? sdk.serverTimestamp() : null,
      revision: data.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function deleteTask(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  taskId: string
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "tasks", taskId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) throw new Error("This task no longer exists.");
    const data = snapshot.data();
    if (!isPositiveInteger(data.revision)) throw new Error("The task revision is invalid. Refresh before editing.");
    transaction.update(reference, {
      deletedAt: sdk.serverTimestamp(),
      revision: data.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function listTaskUpdates(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  taskId: string
): Promise<TaskUpdate[]> {
  const sdk = await import("firebase/firestore");
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "tasks", taskId, "updates"),
    sdk.orderBy("createdAt", "desc"),
    sdk.limit(50)
  ));
  return result.docs.map((snapshot) => {
    const data = snapshot.data();
    if (typeof data.text !== "string"
      || !Number.isInteger(data.progressPercent)
      || data.progressPercent < 0
      || data.progressPercent > 100
      || !isTimestamp(data.createdAt)) {
      throw new Error("A task progress update has invalid data.");
    }
    return { id: snapshot.id, text: data.text, progressPercent: data.progressPercent, createdAt: data.createdAt };
  });
}

export async function createTaskUpdate(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  taskId: string,
  text: string,
  progressPercent: number
): Promise<void> {
  if (!text.trim() || text.length > 3000
    || !Number.isInteger(progressPercent) || progressPercent < 0 || progressPercent > 100) {
    throw new Error("Enter a short progress update and a valid progress percentage.");
  }
  const sdk = await import("firebase/firestore");
  const taskRef = sdk.doc(firestore, "users", uid, "internships", internshipId, "tasks", taskId);
  const updateRef = sdk.doc(sdk.collection(taskRef, "updates"));
  await sdk.runTransaction(firestore, async (transaction) => {
    const task = await transaction.get(taskRef);
    if (!task.exists() || task.data().deletedAt != null) {
      throw new Error("This task is no longer available.");
    }
    transaction.set(updateRef, {
      text: text.trim(),
      progressPercent,
      createdAt: sdk.serverTimestamp()
    });
  });
}

export async function restoreTask(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  taskId: string
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "tasks", taskId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) throw new Error("This task no longer exists.");
    const data = snapshot.data();
    if (data.deletedAt == null) return;
    if (!isPositiveInteger(data.revision)) throw new Error("The task revision is invalid. Refresh before restoring it.");
    transaction.update(reference, {
      deletedAt: null,
      revision: data.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function listAttendanceDays(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  startDate: string,
  endDate: string
): Promise<AttendanceDay[]> {
  validateDateRange(startDate, endDate);
  const sdk = await import("firebase/firestore");
  const reference = sdk.collection(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "attendanceDays"
  );
  const result = await sdk.getDocs(sdk.query(
    reference,
    sdk.where(sdk.documentId(), ">=", startDate),
    sdk.where(sdk.documentId(), "<=", endDate),
    sdk.orderBy(sdk.documentId(), "asc"),
    sdk.limit(62)
  ));
  return result.docs.map(parseAttendanceDay);
}

export async function listAttendanceSessions(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  businessDate: string
): Promise<AttendanceSession[]> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.collection(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "attendanceDays",
    businessDate,
    "sessions"
  );
  const result = await sdk.getDocs(sdk.query(
    reference,
    sdk.orderBy("checkInAt", "desc"),
    sdk.limit(10)
  ));
  const parsedSessions = result.docs.map(parseAttendanceSession);
  return Promise.all(parsedSessions.map(async (session) => {
    const breaks = await sdk.getDocs(sdk.query(
      sdk.collection(sdk.doc(reference, session.id), "breaks"),
      sdk.orderBy("startAt", "asc"),
      sdk.limit(20)
    ));
    return { ...session, breaks: breaks.docs.map(parseAttendanceBreak) };
  }));
}

export async function getAttendanceSession(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  businessDate: string,
  sessionId: string
): Promise<AttendanceSession | null> {
  const sdk = await import("firebase/firestore");
  const sessionRef = sdk.doc(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "attendanceDays",
    businessDate,
    "sessions",
    sessionId
  );
  const snapshot = await sdk.getDoc(sessionRef);
  if (!snapshot.exists()) return null;
  const session = parseAttendanceSession(snapshot);
  const breaks = await sdk.getDocs(sdk.query(
    sdk.collection(sessionRef, "breaks"),
    sdk.orderBy("startAt", "asc"),
    sdk.limit(20)
  ));
  return { ...session, breaks: breaks.docs.map(parseAttendanceBreak) };
}

export async function getLatestAttendanceSession(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  businessDate: string
): Promise<AttendanceSession | null> {
  const sdk = await import("firebase/firestore");
  const snapshot = await sdk.getDocs(sdk.query(
    sdk.collection(
      firestore,
      "users",
      uid,
      "internships",
      internshipId,
      "attendanceDays",
      businessDate,
      "sessions"
    ),
    sdk.orderBy("checkInAt", "desc"),
    sdk.limit(1)
  ));
  const sessionId = snapshot.docs[0]?.id;
  return sessionId ? getAttendanceSession(firestore, uid, internshipId, businessDate, sessionId) : null;
}

export async function recordAttendanceDay(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: Pick<AttendanceDay, "businessDate" | "timezone" | "dayType" | "leaveType" | "note"> & {
    reason: string;
    expectedRevision?: number;
    overtimeStatus?: AttendanceDay["overtimeStatus"];
    overtimeMinutes?: number;
    leaveStatus?: AttendanceDay["leaveStatus"];
    compensationStatus?: AttendanceDay["compensationStatus"];
  }
): Promise<void> {
  validateDateOnly(input.businessDate);
  const overtimeStatus = input.overtimeStatus ?? "none";
  const overtimeMinutes = input.overtimeMinutes ?? 0;
  const leaveStatus = input.leaveStatus ?? "none";
  const compensationStatus = input.compensationStatus ?? "none";
  if (
    !isAttendanceDayType(input.dayType)
    || !isValidTimezone(input.timezone)
    || input.note.length > 1000
    || input.leaveType.length > 80
    || (input.expectedRevision !== undefined && (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 0))
    || !["none", "voluntary", "supervisorRequested", "approved", "unapproved", "compensated"].includes(overtimeStatus)
    || !Number.isInteger(overtimeMinutes)
    || overtimeMinutes < 0
    || overtimeMinutes > 1440
    || !["none", "requested", "approved", "unapproved"].includes(leaveStatus)
    || !["none", "pending", "approved", "paid"].includes(compensationStatus)
  ) {
    throw new Error("Check the attendance day details and try again.");
  }
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "attendanceDays",
    input.businessDate
  );
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (snapshot.exists()) {
      const current = snapshot.data();
      if (!isPositiveInteger(current.revision)) throw new Error("The attendance record is invalid. Refresh before editing.");
      if (input.expectedRevision !== undefined && current.revision !== input.expectedRevision) {
        throw new Error("This attendance record changed elsewhere. Refresh before saving your correction.");
      }
      if (current.activeSessionId !== null) throw new Error("End the active work session before changing this day.");
      const nextValues = {
        timezone: input.timezone,
        dayType: input.dayType,
        leaveType: input.leaveType.trim(),
        note: input.note.trim(),
        overtimeStatus,
        overtimeMinutes,
        leaveStatus,
        compensationStatus
      };
      const changed = Object.entries(nextValues).some(([field, value]) => current[field] !== value);
      if (!changed) return;
      const reason = input.reason.trim();
      if (!reason || reason.length > 500) throw new Error("Add a short reason for this attendance correction.");
      const revision = current.revision + 1;
      const timestamp = sdk.serverTimestamp();
      transaction.update(reference, {
        ...nextValues,
        revision,
        updatedAt: timestamp
      });
      transaction.set(sdk.doc(
        firestore,
        "users",
        uid,
        "internships",
        internshipId,
        "attendanceDays",
        input.businessDate,
        "revisions",
        String(revision)
      ), {
        revision,
        actorUid: uid,
        reason,
        before: {
          timezone: current.timezone,
          dayType: current.dayType,
          leaveType: current.leaveType,
          note: current.note,
          overtimeStatus: current.overtimeStatus ?? "none",
          overtimeMinutes: current.overtimeMinutes ?? 0,
          leaveStatus: current.leaveStatus ?? "none",
          compensationStatus: current.compensationStatus ?? "none"
        },
        after: { ...nextValues, revision },
        createdAt: timestamp
      });
      return;
    }
    if (input.expectedRevision !== undefined && input.expectedRevision !== 0) {
      throw new Error("This attendance record changed elsewhere. Refresh before saving your correction.");
    }
    transaction.set(reference, {
      businessDate: input.businessDate,
      timezone: input.timezone,
      dayType: input.dayType,
      leaveType: input.leaveType.trim(),
      note: input.note.trim(),
      overtimeStatus,
      overtimeMinutes,
      leaveStatus,
      compensationStatus,
      activeSessionId: null,
      revision: 1,
      schemaVersion: 1,
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function startAttendanceSession(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  businessDate: string,
  timezone: string
): Promise<void> {
  validateDateOnly(businessDate);
  const sdk = await import("firebase/firestore");
  const dayRef = sdk.doc(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "attendanceDays",
    businessDate
  );
  const sessionRef = sdk.doc(sdk.collection(dayRef, "sessions"));
  await sdk.runTransaction(firestore, async (transaction) => {
    const daySnapshot = await transaction.get(dayRef);
    const currentDay = daySnapshot.exists() ? daySnapshot.data() : null;
    if (currentDay?.activeSessionId) throw new Error("You already have an active work session today.");
    const timestamp = sdk.serverTimestamp();
    transaction.set(sessionRef, {
      checkInAt: timestamp,
      checkOutAt: null,
      activeBreakId: null,
      breaksCount: 0,
      createdAt: timestamp,
      updatedAt: timestamp
    });
    if (currentDay) {
      if (!isPositiveInteger(currentDay.revision)) throw new Error("The attendance record is invalid. Refresh and retry.");
      transaction.update(dayRef, {
        activeSessionId: sessionRef.id,
        revision: currentDay.revision + 1,
        updatedAt: timestamp
      });
    } else {
      transaction.set(dayRef, {
        businessDate,
        timezone,
        dayType: "work",
        leaveType: "",
        note: "",
        activeSessionId: sessionRef.id,
        revision: 1,
        schemaVersion: 1,
        createdAt: timestamp,
        updatedAt: timestamp
      });
    }
  });
}

export async function endAttendanceSession(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  businessDate: string,
  sessionId: string
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const dayRef = sdk.doc(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "attendanceDays",
    businessDate
  );
  const sessionRef = sdk.doc(dayRef, "sessions", sessionId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const [daySnapshot, sessionSnapshot] = await Promise.all([
      transaction.get(dayRef),
      transaction.get(sessionRef)
    ]);
    if (!daySnapshot.exists() || !sessionSnapshot.exists()) {
      throw new Error("The active work session could not be found.");
    }
    const day = daySnapshot.data();
    const session = sessionSnapshot.data();
    if (day.activeSessionId !== sessionId || session.checkOutAt !== null) {
      throw new Error("This work session has already ended or changed elsewhere.");
    }
    if (session.activeBreakId !== null) {
      throw new Error("End your active break before checking out.");
    }
    if (!isPositiveInteger(day.revision)) throw new Error("The attendance record is invalid. Refresh and retry.");
    const timestamp = sdk.serverTimestamp();
    transaction.update(sessionRef, {
      checkOutAt: timestamp,
      updatedAt: timestamp
    });
    transaction.update(dayRef, {
      activeSessionId: null,
      revision: day.revision + 1,
      updatedAt: timestamp
    });
  });
}

export async function startAttendanceBreak(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  businessDate: string,
  sessionId: string
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const sessionRef = sdk.doc(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "attendanceDays",
    businessDate,
    "sessions",
    sessionId
  );
  const breaksRef = sdk.collection(sessionRef, "breaks");
  const breakRef = sdk.doc(breaksRef);
  await sdk.runTransaction(firestore, async (transaction) => {
    const sessionSnapshot = await transaction.get(sessionRef);
    if (!sessionSnapshot.exists()) throw new Error("The active work session could not be found.");
    const session = sessionSnapshot.data();
    if (session.checkOutAt !== null || session.activeBreakId !== null) {
      throw new Error("This work session cannot start another break.");
    }
    if (!Number.isInteger(session.breaksCount) || session.breaksCount < 0 || session.breaksCount >= 20) {
      throw new Error("This work session has reached the 20-break limit.");
    }
    const timestamp = sdk.serverTimestamp();
    transaction.set(breakRef, {
      startAt: timestamp,
      endAt: null,
      createdAt: timestamp,
      updatedAt: timestamp
    });
    transaction.update(sessionRef, {
      activeBreakId: breakRef.id,
      breaksCount: session.breaksCount + 1,
      updatedAt: timestamp
    });
  });
}

export async function endAttendanceBreak(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  businessDate: string,
  sessionId: string,
  breakId: string
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const sessionRef = sdk.doc(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "attendanceDays",
    businessDate,
    "sessions",
    sessionId
  );
  const breakRef = sdk.doc(sessionRef, "breaks", breakId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const [sessionSnapshot, breakSnapshot] = await Promise.all([
      transaction.get(sessionRef),
      transaction.get(breakRef)
    ]);
    if (!sessionSnapshot.exists() || !breakSnapshot.exists()) throw new Error("The active break could not be found.");
    const session = sessionSnapshot.data();
    const breakData = breakSnapshot.data();
    if (session.activeBreakId !== breakId || breakData.endAt !== null) {
      throw new Error("This break has already ended or changed elsewhere.");
    }
    const timestamp = sdk.serverTimestamp();
    transaction.update(breakRef, {
      endAt: timestamp,
      updatedAt: timestamp
    });
    transaction.update(sessionRef, {
      activeBreakId: null,
      updatedAt: timestamp
    });
  });
}

export async function createManualAttendanceSession(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  businessDate: string,
  timezone: string,
  checkInTime: string,
  checkOutTime: string,
  reason: string
): Promise<void> {
  validateDateOnly(businessDate);
  if (!isValidTimezone(timezone) || !reason.trim() || reason.trim().length > 500) {
    throw new Error("Add a short reason and valid timezone for this missing attendance session.");
  }
  const { checkIn, checkOut } = attendanceSessionInstants(
    businessDate,
    checkInTime,
    checkOutTime,
    timezone
  );
  const sdk = await import("firebase/firestore");
  const dayRef = sdk.doc(firestore, "users", uid, "internships", internshipId, "attendanceDays", businessDate);
  const sessionRef = sdk.doc(sdk.collection(dayRef, "sessions"));
  const existingSessions = await sdk.getDocs(sdk.query(
    sdk.collection(dayRef, "sessions"),
    sdk.orderBy("checkInAt", "asc")
  ));
  const overlaps = existingSessions.docs.some((snapshot) => {
    const data = snapshot.data();
    if (!isTimestamp(data.checkInAt)) return false;
    const existingCheckIn = data.checkInAt.toMillis();
    const existingCheckOut = isTimestamp(data.checkOutAt) ? data.checkOutAt.toMillis() : Number.POSITIVE_INFINITY;
    const checkInMillis = checkIn.getTime();
    const checkOutMillis = checkOut?.getTime() ?? Number.POSITIVE_INFINITY;
    return checkInMillis < existingCheckOut && checkOutMillis > existingCheckIn;
  });
  if (overlaps) throw new Error("This manual session overlaps an existing attendance session.");
  await sdk.runTransaction(firestore, async (transaction) => {
    const daySnapshot = await transaction.get(dayRef);
    if (daySnapshot.exists() && daySnapshot.data().activeSessionId !== null) {
      throw new Error("End the active work session before adding a missing session.");
    }
    const timestamp = sdk.serverTimestamp();
    const checkInAt = sdk.Timestamp.fromDate(checkIn);
    const checkOutAt = checkOut ? sdk.Timestamp.fromDate(checkOut) : null;
    transaction.set(sessionRef, {
      checkInAt,
      checkOutAt,
      activeBreakId: null,
      breaksCount: 0,
      originalCheckInAt: null,
      originalCheckOutAt: null,
      correctionReason: reason.trim(),
      correctedAt: timestamp,
      manualEntry: true,
      createdAt: timestamp,
      updatedAt: timestamp
    });
    if (daySnapshot.exists()) {
      const day = daySnapshot.data();
      if (!isPositiveInteger(day.revision)) throw new Error("The attendance record is invalid.");
      transaction.update(dayRef, {
        activeSessionId: null,
        timezone,
        revision: day.revision + 1,
        updatedAt: timestamp
      });
    } else {
      transaction.set(dayRef, {
        businessDate,
        timezone,
        dayType: "work",
        leaveType: "",
        note: "",
        activeSessionId: null,
        revision: 1,
        schemaVersion: 1,
        createdAt: timestamp,
        updatedAt: timestamp
      });
    }
  });
}

export async function correctAttendanceSession(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  businessDate: string,
  sessionId: string,
  timezone: string,
  checkInTime: string,
  checkOutTime: string,
  reason: string
): Promise<void> {
  validateDateOnly(businessDate);
  if (!isValidTimezone(timezone) || !reason.trim() || reason.trim().length > 500) {
    throw new Error("Add a short reason and a valid timezone for this attendance correction.");
  }
  const { checkIn, checkOut } = attendanceSessionInstants(
    businessDate,
    checkInTime,
    checkOutTime,
    timezone
  );
  const sdk = await import("firebase/firestore");
  const dayRef = sdk.doc(firestore, "users", uid, "internships", internshipId, "attendanceDays", businessDate);
  const sessionRef = sdk.doc(dayRef, "sessions", sessionId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const [daySnapshot, sessionSnapshot] = await Promise.all([
      transaction.get(dayRef),
      transaction.get(sessionRef)
    ]);
    if (!daySnapshot.exists() || !sessionSnapshot.exists()) {
      throw new Error("The attendance session could not be found.");
    }
    const day = daySnapshot.data();
    const session = sessionSnapshot.data();
    if (session.activeBreakId !== null) {
      throw new Error("End the active break before correcting this session.");
    }
    if (!isPositiveInteger(day.revision)) throw new Error("The attendance record is invalid. Refresh and retry.");
    const originalCheckInAt = session.checkInAt;
    const originalCheckOutAt = session.checkOutAt ?? null;
    const correctedCheckInAt = sdk.Timestamp.fromDate(checkIn);
    const correctedCheckOutAt = checkOut ? sdk.Timestamp.fromDate(checkOut) : null;
    transaction.update(sessionRef, {
      checkInAt: correctedCheckInAt,
      checkOutAt: correctedCheckOutAt,
      originalCheckInAt: originalCheckInAt,
      originalCheckOutAt: originalCheckOutAt,
      correctionReason: reason.trim(),
      correctedAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    });
    transaction.set(sdk.doc(sessionRef, "corrections", String(day.revision + 1)), {
      revision: day.revision + 1,
      actorUid: uid,
      reason: reason.trim(),
      before: { checkInAt: originalCheckInAt, checkOutAt: originalCheckOutAt },
      after: { checkInAt: correctedCheckInAt, checkOutAt: correctedCheckOutAt },
      createdAt: sdk.serverTimestamp()
    });
    transaction.update(dayRef, {
      revision: day.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

function logFields(input: DailyLog) {
  return {
    businessDate: input.businessDate,
    timezone: input.timezone,
    title: input.title.trim(),
    summary: input.summary.trim(),
    body: input.body,
    priorities: input.priorities.trim(),
    accomplishments: input.accomplishments.trim(),
    learning: input.learning.trim(),
    challenges: input.challenges.trim(),
    solutions: input.solutions.trim(),
    reflection: input.reflection.trim(),
    achievements: input.achievements.trim(),
    tomorrowFocus: input.tomorrowFocus.trim(),
    tags: [...new Set(input.tags.map((tag) => tag.trim()).filter(Boolean))],
    relatedTaskIds: [...new Set(input.relatedTaskIds)],
    relatedSkillIds: [...new Set(input.relatedSkillIds)],
    relatedGoalIds: [...new Set(input.relatedGoalIds)],
    relatedEventIds: [...new Set(input.relatedEventIds)],
    status: input.status
  };
}

function validateDailyLog(input: DailyLog): void {
  validateDateOnly(input.businessDate);
  if (!isValidTimezone(input.timezone) || !["draft", "published"].includes(input.status)) {
    throw new Error("Check the daily journal settings and try again.");
  }
  for (const [value, maximum] of [
    [input.title, 160],
    [input.summary, 2000],
    [input.body, 20000],
    [input.achievements, 5000]
  ] as const) {
    if (value.length > maximum) throw new Error("One or more journal fields exceed the allowed length.");
  }
  for (const [value, maximum] of [
    [input.priorities, 3000],
    [input.accomplishments, 5000],
    [input.learning, 5000],
    [input.challenges, 5000],
    [input.solutions, 5000],
    [input.reflection, 10000],
    [input.tomorrowFocus, 3000]
  ] as const) {
    if (value.trim().length > maximum) throw new Error("One or more journal fields exceed the allowed length.");
  }
  if (
    !isStringList(input.tags, 20, 40)
    || !isStringList(input.relatedTaskIds, 50, 128)
    || !isStringList(input.relatedSkillIds, 50, 128)
    || !isStringList(input.relatedGoalIds, 50, 128)
    || !isStringList(input.relatedEventIds, 50, 128)
  ) {
    throw new Error("Check journal tags and linked records before saving.");
  }
}

function validateActivity(input: ActivityInput): void {
  validateDateOnly(input.workDate);
  if (!input.title.trim() || input.title.trim().length > 160 || !isValidTimezone(input.timezone)) {
    throw new Error("Enter an activity title of 1–160 characters and a valid timezone.");
  }
  if (input.description.length > 3000 || !isActivityCategory(input.category)) {
    throw new Error("Check the activity details and try again.");
  }
  if (!Number.isFinite(input.startAt.getTime()) || !Number.isFinite(input.endAt.getTime()) || input.endAt <= input.startAt) {
    throw new Error("Activity end time must be after its start time.");
  }
}

function validateTask(input: TaskInput): void {
  const title = input.title.trim();
  const tags = input.tags ?? [];
  const subtasks = input.subtasks ?? [];
  const blockerIds = input.blockerIds ?? [];
  const evidenceLinks = input.evidenceLinks ?? [];
  const goalIds = input.goalIds ?? [];
  const skillIds = input.skillIds ?? [];
  validateDateOnly(input.startDate);
  if (input.dueDate) validateDateOnly(input.dueDate);
  if (!title || title.length > 160 || input.description.length > 5000 || input.category.length > 80) {
    throw new Error("Check the task title, description, and category.");
  }
  if (input.dueDate && input.dueDate < input.startDate) {
    throw new Error("The due date cannot be before the start date.");
  }
  if (!isTaskPriority(input.priority) || !isTaskSource(input.source)) {
    throw new Error("Choose a valid task priority and source.");
  }
  if (input.assigner.length > 160 || input.instructions.length > 5000 || input.expectedOutcome.length > 3000) {
    throw new Error("One or more task fields exceed the allowed length.");
  }
  if (input.estimatedMinutes !== null && (!Number.isInteger(input.estimatedMinutes) || input.estimatedMinutes < 0 || input.estimatedMinutes > 100000)) {
    throw new Error("Estimated time must be a whole number between 0 and 100000 minutes.");
  }
  if (!isStringList(tags, 20, 40)) throw new Error("Use up to 20 tags, each no longer than 40 characters.");
  if (subtasks.length > 50 || subtasks.some((subtask) =>
    !subtask.id || subtask.id.length > 128 || !subtask.title.trim() || subtask.title.length > 160
    || typeof subtask.completed !== "boolean"
  )) {
    throw new Error("Check the subtask titles and try again.");
  }
  if (blockerIds.length > 20 || new Set(blockerIds).size !== blockerIds.length
    || blockerIds.some((id) => !id || id.length > 128)) {
    throw new Error("Choose up to 20 unique prerequisite tasks.");
  }
  if (!isStringList(evidenceLinks, 20, 2000) || (input.notes ?? "").length > 5000) {
    throw new Error("Check the evidence links and notes.");
  }
  if (!isStringList(goalIds, 20, 128) || !isStringList(skillIds, 20, 128)) {
    throw new Error("Choose up to 20 related goals and skills.");
  }
}

function validateDateRange(startDate: string, endDate: string): void {
  validateDateOnly(startDate);
  validateDateOnly(endDate);
  if (endDate < startDate) throw new Error("The selected date range is invalid.");
}

function validateDateOnly(value: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Enter a valid calendar date.");
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error("Enter a valid calendar date.");
  }
}

function parseActivity(document: QueryDocumentSnapshot): Activity {
  const data = document.data();
  if (
    !isDateOnly(data.workDate)
    || typeof data.timezone !== "string"
    || !isString(data.searchTitle, 160)
    || !isString(data.title, 160)
    || !isActivityCategory(data.category)
    || !isString(data.description, 3000)
    || !isTimestamp(data.startAt)
    || !isTimestamp(data.endAt)
    || data.endAt.toMillis() <= data.startAt.toMillis()
    || (data.taskId !== null && typeof data.taskId !== "string")
    || typeof data.unplanned !== "boolean"
    || !isPositiveInteger(data.revision)
    || data.schemaVersion !== 1
  ) {
    throw new Error("An activity record has invalid data and could not be displayed.");
  }
  return {
    id: document.id,
    workDate: data.workDate,
    timezone: data.timezone,
    searchTitle: data.searchTitle,
    title: data.title,
    category: data.category,
    description: data.description,
    startAt: data.startAt,
    endAt: data.endAt,
    taskId: data.taskId,
    unplanned: data.unplanned,
    revision: data.revision
  };
}

function parseTask(document: DocumentSnapshot): Task {
  const data = document.data() ?? {};
  const tags = data.tags ?? [];
  const subtasks = data.subtasks ?? [];
  const blockerIds = data.blockerIds ?? [];
  const goalIds = data.goalIds ?? [];
  const skillIds = data.skillIds ?? [];
  const projectId = typeof data.projectId === "string" ? data.projectId : null;
  const responsibilityId = typeof data.responsibilityId === "string" ? data.responsibilityId : null;
  if (
    !isString(data.searchTitle, 160)
    || !isString(data.title, 160)
    || !isString(data.description, 5000)
    || !isString(data.category, 80)
    || !isTaskPriority(data.priority)
    || !isDateOnly(data.startDate)
    || (data.dueDate !== null && !isDateOnly(data.dueDate))
    || !isTaskStatus(data.status)
    || !isTaskSource(data.source)
    || !isString(data.assigner, 160)
    || !isString(data.instructions, 5000)
    || !isString(data.expectedOutcome, 3000)
    || !Array.isArray(data.evidenceLinks)
    || !data.evidenceLinks.every((link: unknown) => typeof link === "string")
    || !isString(data.notes, 5000)
    || (data.estimatedMinutes !== null && !Number.isInteger(data.estimatedMinutes))
    || (data.parentTaskId !== null && typeof data.parentTaskId !== "string")
    || !Array.isArray(blockerIds)
    || !blockerIds.every((id: unknown) => typeof id === "string")
    || !Array.isArray(tags)
    || !tags.every((tag: unknown) => typeof tag === "string")
    || !Array.isArray(subtasks)
    || !subtasks.every(isTaskSubtask)
    || !isStringList(goalIds, 20, 128)
    || !isStringList(skillIds, 20, 128)
    || (data.archivedAt != null && !isTimestamp(data.archivedAt))
    || (data.completedAt !== null && !isTimestamp(data.completedAt))
    || (data.actualCompletedDate !== undefined && data.actualCompletedDate !== null && !isDateOnly(data.actualCompletedDate))
    || (data.actualDurationMinutes !== undefined && data.actualDurationMinutes !== null
      && (!Number.isInteger(data.actualDurationMinutes) || data.actualDurationMinutes < 0))
    || (data.deadlineHistory !== undefined && !Array.isArray(data.deadlineHistory))
    || (data.createdAt != null && !isTimestamp(data.createdAt))
    || (data.updatedAt != null && !isTimestamp(data.updatedAt))
    || !isPositiveInteger(data.revision)
    || data.schemaVersion !== 1
  ) {
    throw new Error("A task record has invalid data and could not be displayed.");
  }
  return {
    id: document.id,
    searchTitle: data.searchTitle,
    title: data.title,
    description: data.description,
    category: data.category,
    priority: data.priority,
    startDate: data.startDate,
    dueDate: data.dueDate,
    status: data.status,
    source: data.source,
    assigner: data.assigner,
    instructions: data.instructions,
    expectedOutcome: data.expectedOutcome,
    evidenceLinks: data.evidenceLinks,
    notes: data.notes,
    estimatedMinutes: data.estimatedMinutes,
    parentTaskId: data.parentTaskId,
    blockerIds,
    tags,
    subtasks,
    goalIds,
    skillIds,
    projectId,
    responsibilityId,
    archivedAt: data.archivedAt ?? null,
    completedAt: data.completedAt,
    actualCompletedDate: typeof data.actualCompletedDate === "string" ? data.actualCompletedDate : null,
    actualDurationMinutes: Number.isInteger(data.actualDurationMinutes) ? data.actualDurationMinutes : null,
    deadlineHistory: Array.isArray(data.deadlineHistory) ? data.deadlineHistory as Task["deadlineHistory"] : [],
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
    revision: data.revision
  };
}

function parseAttendanceDay(document: QueryDocumentSnapshot): AttendanceDay {
  const data = document.data();
  if (
    !isDateOnly(document.id)
    || data.businessDate !== document.id
    || typeof data.timezone !== "string"
    || !isAttendanceDayType(data.dayType)
    || typeof data.leaveType !== "string"
    || typeof data.note !== "string"
    || (data.activeSessionId !== null && typeof data.activeSessionId !== "string")
    || !isPositiveInteger(data.revision)
    || data.schemaVersion !== 1
  ) {
    throw new Error("An attendance record has invalid data and could not be displayed.");
  }
  return {
    businessDate: document.id,
    timezone: data.timezone,
    dayType: data.dayType,
    leaveType: data.leaveType,
    note: data.note,
    overtimeStatus: data.overtimeStatus,
    overtimeMinutes: data.overtimeMinutes,
    leaveStatus: data.leaveStatus,
    compensationStatus: data.compensationStatus,
    activeSessionId: data.activeSessionId,
    revision: data.revision
  };
}

function parseAttendanceSession(document: QueryDocumentSnapshot): AttendanceSession {
  const data = document.data();
  if (
    !isTimestamp(data.checkInAt)
    || (data.checkOutAt !== null && !isTimestamp(data.checkOutAt))
    || (data.checkOutAt && data.checkOutAt.toMillis() < data.checkInAt.toMillis())
    || (data.activeBreakId !== null && typeof data.activeBreakId !== "string")
    || !Number.isInteger(data.breaksCount)
    || data.breaksCount < 0
    || data.breaksCount > 20
  ) {
    throw new Error("An attendance session has invalid data and could not be displayed.");
  }
  return {
    id: document.id,
    checkInAt: data.checkInAt,
    checkOutAt: data.checkOutAt,
    activeBreakId: data.activeBreakId,
    breaksCount: data.breaksCount,
    breaks: [],
    correctionReason: typeof data.correctionReason === "string" ? data.correctionReason : undefined,
    correctedAt: isTimestamp(data.correctedAt) ? data.correctedAt : null
  };
}

function parseAttendanceBreak(document: QueryDocumentSnapshot): AttendanceBreak {
  const data = document.data();
  if (
    !isTimestamp(data.startAt)
    || (data.endAt !== null && !isTimestamp(data.endAt))
    || (data.endAt && data.endAt.toMillis() <= data.startAt.toMillis())
  ) {
    throw new Error("An attendance break has invalid data and could not be displayed.");
  }
  return {
    id: document.id,
    startAt: data.startAt,
    endAt: data.endAt
  };
}
function isTimestamp(value: unknown): value is FirestoreTimestamp {
  return typeof value === "object" && value !== null && "toMillis" in value && typeof value.toMillis === "function";
}

function isLateJournalDate(businessDate: string, timezone: string): boolean {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());
    const values = new Map(parts.map((part) => [part.type, part.value]));
    const today = `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
    return isDateOnly(businessDate) && businessDate < today;
  } catch {
    return false;
  }
}

function shiftDateOnly(date: string, amount: number): string {
  const parsed = new Date(`${date}T00:00:00.000Z`);
  parsed.setUTCDate(parsed.getUTCDate() + amount);
  return parsed.toISOString().slice(0, 10);
}

function isDateOnly(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function isString(value: unknown, maximum: number): value is string {
  return typeof value === "string" && value.length <= maximum;
}

function isStringList(value: unknown, maximumItems: number, maximumLength: number): value is string[] {
  return Array.isArray(value)
    && value.length <= maximumItems
    && value.every((item) => typeof item === "string" && item.length <= maximumLength);
}

function optionalString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function optionalStringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

function isActivityCategory(value: unknown): value is ActivityCategory {
  return value === "development" || value === "meeting" || value === "learning" || value === "testing" || value === "unplanned";
}

function isTaskPriority(value: unknown): value is TaskPriority {
  return value === "low" || value === "medium" || value === "high" || value === "urgent";
}

function isTaskStatus(value: unknown): value is TaskStatus {
  return value === "todo" || value === "inProgress" || value === "blocked"
    || value === "review" || value === "done" || value === "cancelled";
}

function isTaskSubtask(value: unknown): value is TaskSubtask {
  if (!value || typeof value !== "object") return false;
  const subtask = value as Record<string, unknown>;
  return typeof subtask.id === "string" && subtask.id.length <= 128
    && typeof subtask.title === "string" && subtask.title.length > 0 && subtask.title.length <= 160
    && typeof subtask.completed === "boolean";
}

function isTaskSource(value: unknown): value is TaskSource {
  return value === "supervisor" || value === "teamMember" || value === "self" || value === "other";
}

function isAttendanceDayType(value: unknown): value is AttendanceDayType {
  return value === "work" || value === "leave" || value === "holiday" || value === "absence" || value === "nonWorkingDay";
}

function normalizeSearchTitle(title: string): string {
  return title.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

export function attendanceSessionInstants(
  businessDate: string,
  checkInTime: string,
  checkOutTime: string,
  timezone: string
): { checkIn: Date; checkOut: Date | null } {
  const checkIn = localDateTimeToInstant(businessDate, checkInTime, timezone);
  let checkOut = checkOutTime
    ? localDateTimeToInstant(businessDate, checkOutTime, timezone)
    : null;
  if (checkOut && checkOut.getTime() <= checkIn.getTime()) {
    checkOut = localDateTimeToInstant(shiftDateOnly(businessDate, 1), checkOutTime, timezone);
  }
  return { checkIn, checkOut };
}

export function localDateTimeToInstant(date: string, time: string, timezone: string): Date {
  validateDateOnly(date);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !isValidTimezone(timezone)) {
    throw new Error("Enter a valid local time and timezone.");
  }
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const wallTime = Date.UTC(year, month - 1, day, hour, minute);
  const offsets = new Set<number>();
  for (let hours = -36; hours <= 36; hours += 12) {
    offsets.add(getTimezoneOffset(wallTime + hours * 60 * 60 * 1000, timezone));
  }
  const candidates = [...offsets]
    .map((offset) => wallTime - offset)
    .filter((candidate) => formatZonedDateTime(candidate, timezone) === `${date}T${time}`);
  if (candidates.length === 0) {
    throw new Error("That local time does not exist because of a daylight-saving change. Choose another time.");
  }
  if (candidates.length > 1) {
    throw new Error("That local time occurs twice because of a daylight-saving change. Choose an unambiguous time.");
  }
  return new Date(candidates[0]);
}

function isValidTimezone(timezone: string): boolean {
  if (!timezone || timezone.length > 100) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

function getTimezoneOffset(instant: number, timezone: string): number {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date(instant));
  const values = new Map(parts.map((part) => [part.type, part.value]));
  const localAsUtc = Date.UTC(
    Number(values.get("year")),
    Number(values.get("month")) - 1,
    Number(values.get("day")),
    Number(values.get("hour")),
    Number(values.get("minute"))
  );
  return localAsUtc - Math.floor(instant / 60_000) * 60_000;
}

function formatZonedDateTime(instant: number, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date(instant));
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}-${values.get("month")}-${values.get("day")}T${values.get("hour")}:${values.get("minute")}`;
}
