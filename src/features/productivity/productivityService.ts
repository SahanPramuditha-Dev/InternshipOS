import type { Firestore, QueryDocumentSnapshot, Timestamp as FirestoreTimestamp } from "firebase/firestore";

export type ActivityCategory = "development" | "meeting" | "learning" | "testing" | "unplanned";
export type TaskPriority = "low" | "medium" | "high";
export type TaskStatus = "todo" | "inProgress" | "review" | "done" | "cancelled";
export type TaskSource = "supervisor" | "teamMember" | "self" | "other";
export type AttendanceDayType = "work" | "leave" | "holiday" | "absence" | "nonWorkingDay";

export interface DailyLog {
  businessDate: string;
  timezone: string;
  priorities: string;
  accomplishments: string;
  learning: string;
  challenges: string;
  solutions: string;
  reflection: string;
  tomorrowFocus: string;
  status: "draft" | "published";
  revision: number;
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
  completedAt: FirestoreTimestamp | null;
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
}

export interface AttendanceDay {
  businessDate: string;
  timezone: string;
  dayType: AttendanceDayType;
  leaveType: string;
  note: string;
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
  if (
    data.businessDate !== businessDate
    || typeof data.timezone !== "string"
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
    priorities: data.priorities,
    accomplishments: data.accomplishments,
    learning: data.learning,
    challenges: data.challenges,
    solutions: data.solutions,
    reflection: data.reflection,
    tomorrowFocus: data.tomorrowFocus,
    status: data.status,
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

export async function saveDailyLog(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: DailyLog
): Promise<void> {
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
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (snapshot.exists()) {
      const current = snapshot.data();
      if (!isPositiveInteger(current.revision)) {
        throw new Error("The daily journal revision is invalid. Refresh before editing.");
      }
      if (current.revision !== input.revision) {
        throw new Error("This daily journal changed elsewhere. Reload it before saving.");
      }
      transaction.update(reference, {
        ...logFields(input),
        revision: current.revision + 1,
        updatedAt: sdk.serverTimestamp()
      });
      return;
    }
    if (input.revision !== 0) {
      throw new Error("This daily journal no longer exists. Reload before saving.");
    }
    transaction.set(reference, {
      ...logFields(input),
      revision: 1,
      schemaVersion: 1,
      deletedAt: null,
      createdAt: sdk.serverTimestamp(),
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
    ...input,
    searchTitle: normalizeSearchTitle(input.title),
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
    ...input,
    searchTitle: normalizeSearchTitle(input.title),
    status: "todo",
    evidenceLinks: [],
    notes: "",
    parentTaskId: null,
    blockerIds: [],
    revision: 1,
    schemaVersion: 1,
    completedAt: null,
    deletedAt: null,
    createdAt: sdk.serverTimestamp(),
    updatedAt: sdk.serverTimestamp()
  });
  return reference.id;
}

export async function updateTaskStatus(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  taskId: string,
  status: TaskStatus
): Promise<void> {
  if (!isTaskStatus(status)) throw new Error("Choose a valid task status.");
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "tasks", taskId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists()) throw new Error("This task no longer exists.");
    const data = snapshot.data();
    if (!isPositiveInteger(data.revision)) throw new Error("The task revision is invalid. Refresh before editing.");
    transaction.update(reference, {
      status,
      revision: data.revision + 1,
      completedAt: status === "done" ? sdk.serverTimestamp() : null,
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
    sdk.limit(31)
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
  input: Pick<AttendanceDay, "businessDate" | "timezone" | "dayType" | "leaveType" | "note"> & { reason: string }
): Promise<void> {
  validateDateOnly(input.businessDate);
  if (!isAttendanceDayType(input.dayType) || !isValidTimezone(input.timezone) || input.note.length > 1000 || input.leaveType.length > 80) {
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
      if (current.activeSessionId !== null) throw new Error("End the active work session before changing this day.");
      const nextValues = {
        timezone: input.timezone,
        dayType: input.dayType,
        leaveType: input.leaveType.trim(),
        note: input.note.trim()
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
          note: current.note
        },
        after: { ...nextValues, revision },
        createdAt: timestamp
      });
      return;
    }
    transaction.set(reference, {
      businessDate: input.businessDate,
      timezone: input.timezone,
      dayType: input.dayType,
      leaveType: input.leaveType.trim(),
      note: input.note.trim(),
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

function logFields(input: DailyLog) {
  return {
    businessDate: input.businessDate,
    timezone: input.timezone,
    priorities: input.priorities.trim(),
    accomplishments: input.accomplishments.trim(),
    learning: input.learning.trim(),
    challenges: input.challenges.trim(),
    solutions: input.solutions.trim(),
    reflection: input.reflection.trim(),
    tomorrowFocus: input.tomorrowFocus.trim(),
    status: input.status
  };
}

function validateDailyLog(input: DailyLog): void {
  validateDateOnly(input.businessDate);
  if (!isValidTimezone(input.timezone) || !["draft", "published"].includes(input.status)) {
    throw new Error("Check the daily journal settings and try again.");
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

function parseTask(document: QueryDocumentSnapshot): Task {
  const data = document.data();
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
    || !Array.isArray(data.blockerIds)
    || !data.blockerIds.every((id: unknown) => typeof id === "string")
    || (data.completedAt !== null && !isTimestamp(data.completedAt))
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
    blockerIds: data.blockerIds,
    completedAt: data.completedAt,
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
    breaks: []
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

function isDateOnly(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function isString(value: unknown, maximum: number): value is string {
  return typeof value === "string" && value.length <= maximum;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

function isActivityCategory(value: unknown): value is ActivityCategory {
  return value === "development" || value === "meeting" || value === "learning" || value === "testing" || value === "unplanned";
}

function isTaskPriority(value: unknown): value is TaskPriority {
  return value === "low" || value === "medium" || value === "high";
}

function isTaskStatus(value: unknown): value is TaskStatus {
  return value === "todo" || value === "inProgress" || value === "review" || value === "done" || value === "cancelled";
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
