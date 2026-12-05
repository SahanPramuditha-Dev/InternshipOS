import type { Firestore, QueryDocumentSnapshot } from "firebase/firestore";

export type ObjectiveStatus = "notStarted" | "inProgress" | "completed" | "onHold";
export type ObjectivePriority = "low" | "medium" | "high";
export type ResponsibilityStatus = "active" | "completed" | "paused";

export interface InternshipObjective {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: ObjectivePriority;
  startDate: string;
  targetDate: string;
  status: ObjectiveStatus;
  progress: number;
  relatedSkillIds: string[];
  relatedGoalIds: string[];
  relatedTaskIds: string[];
  relatedJournalDates: string[];
  revision: number;
}

export interface InternshipResponsibility {
  id: string;
  title: string;
  description: string;
  category: string;
  expectedOutcome: string;
  actualAccomplishment: string;
  startDate: string;
  status: ResponsibilityStatus;
  relatedTaskIds: string[];
  relatedAchievementIds: string[];
  revision: number;
}

export interface InternshipContact {
  id: string;
  name: string;
  position: string;
  department: string;
  email: string;
  phone: string;
  notes: string;
  revision: number;
}

export interface InternshipMilestone {
  id: string;
  title: string;
  date: string;
  type: "milestone" | "project" | "review";
  notes: string;
  goalId: string | null;
  revision: number;
}

export interface ScheduleException {
  id: string;
  date: string;
  type: "holiday" | "leave" | "nonWorkingDay" | "specialWorkingDay";
  note: string;
  leaveType?: "annual" | "sick" | "emergency" | "university" | "unplanned";
  approvalStatus?: "requested" | "approved" | "unapproved";
  halfDay?: boolean;
  revision: number;
}

export interface LeaveRequest {
  id: string;
  startDate: string;
  endDate: string;
  leaveType: "annual" | "sick" | "emergency" | "university" | "unplanned";
  halfDay: boolean;
  status: "requested" | "approved" | "unapproved";
  note: string;
  revision: number;
}

export interface OvertimeRequest {
  id: string;
  date: string;
  minutes: number;
  reason: string;
  source: "voluntary" | "supervisorRequested";
  approvalStatus: "requested" | "approved" | "unapproved";
  compensationStatus: "pending" | "approved" | "paid" | "none";
  revision: number;
}

export interface InternshipReview {
  id: string;
  date: string;
  type: "checkIn" | "midpoint" | "final" | "other";
  from: string;
  comment: string;
  nextSteps: string;
  relatedGoalIds: string[];
  revision: number;
}

export type WorkspaceCollection = "objectives" | "responsibilities" | "contacts" | "milestones" | "scheduleExceptions" | "reviews" | "leaveRequests" | "overtimeRequests";
export type WorkspaceRecord = InternshipObjective | InternshipResponsibility | InternshipContact | InternshipMilestone | ScheduleException | InternshipReview | LeaveRequest | OvertimeRequest;

export interface WorkspaceRecordPage<T> {
  items: T[];
  nextCursor: QueryDocumentSnapshot | null;
}

export async function saveLeaveRequest(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  request: Omit<LeaveRequest, "id" | "revision"> & Partial<Pick<LeaveRequest, "id" | "revision">>
): Promise<void> {
  if (!isDate(request.startDate) || !isDate(request.endDate) || request.endDate < request.startDate
    || !["annual", "sick", "emergency", "university", "unplanned"].includes(request.leaveType)
    || !["requested", "approved", "unapproved"].includes(request.status)
    || typeof request.note !== "string" || request.note.length > 1000) {
    throw new Error("Check the leave dates, type, status and note.");
  }
  await saveInternshipWorkspaceRecord(firestore, uid, internshipId, "leaveRequests", {
    ...request,
    id: request.id ?? "",
    revision: request.revision ?? 0
  } as LeaveRequest);
}

export async function saveOvertimeRequest(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  request: Omit<OvertimeRequest, "id" | "revision"> & Partial<Pick<OvertimeRequest, "id" | "revision">>
): Promise<void> {
  if (!isDate(request.date) || !Number.isInteger(request.minutes) || request.minutes < 1
    || request.minutes > 1440 || request.reason.trim().length < 3 || request.reason.length > 1000
    || !["voluntary", "supervisorRequested"].includes(request.source)
    || !["requested", "approved", "unapproved"].includes(request.approvalStatus)
    || !["pending", "approved", "paid", "none"].includes(request.compensationStatus)) {
    throw new Error("Check the overtime date, duration, reason and status.");
  }
  await saveInternshipWorkspaceRecord(firestore, uid, internshipId, "overtimeRequests", {
    ...request,
    id: request.id ?? "",
    revision: request.revision ?? 0
  } as OvertimeRequest);
}

export async function listInternshipWorkspaceRecords<T extends WorkspaceRecord>(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  collectionName: WorkspaceCollection,
  cursor: QueryDocumentSnapshot | null = null,
  pageSize = 50
): Promise<WorkspaceRecordPage<T>> {
  const sdk = await import("firebase/firestore");
  const collection = sdk.collection(firestore, "users", uid, "internships", internshipId, collectionName);
  const constraints = cursor
    ? [sdk.orderBy("createdAt", "desc"), sdk.startAfter(cursor), sdk.limit(pageSize)]
    : [sdk.orderBy("createdAt", "desc"), sdk.limit(pageSize)];
  const result = await sdk.getDocs(sdk.query(collection, ...constraints));
  return {
    items: result.docs.map((document) => parseWorkspaceRecord<T>(document, collectionName)),
    nextCursor: result.docs.length === pageSize ? result.docs[result.docs.length - 1] ?? null : null
  };
}

export async function listInternshipWorkspaceCalendarRecords<T extends InternshipMilestone | ScheduleException | InternshipReview>(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  collectionName: "milestones" | "scheduleExceptions" | "reviews",
  startDate: string,
  endDate: string
): Promise<T[]> {
  if (!isDate(startDate) || !isDate(endDate) || startDate > endDate) {
    throw new Error("Choose a valid calendar date range.");
  }
  const sdk = await import("firebase/firestore");
  const reference = sdk.collection(firestore, "users", uid, "internships", internshipId, collectionName);
  const result = await sdk.getDocs(sdk.query(
    reference,
    sdk.where("date", ">=", startDate),
    sdk.where("date", "<=", endDate),
    sdk.orderBy("date", "asc"),
    sdk.limit(200)
  ));
  return result.docs.map((document) => parseWorkspaceRecord<T>(document, collectionName));
}

export async function saveInternshipWorkspaceRecord(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  collectionName: WorkspaceCollection,
  record: WorkspaceRecord
): Promise<void> {
  validateWorkspaceRecord(collectionName, record);
  const sdk = await import("firebase/firestore");
  const collection = sdk.collection(firestore, "users", uid, "internships", internshipId, collectionName);
  const reference = record.id ? sdk.doc(collection, record.id) : sdk.doc(collection);
  await sdk.runTransaction(firestore, async (transaction) => {
    if (record.id) {
      const current = await transaction.get(reference);
      if (!current.exists() || current.data().revision !== record.revision) {
        throw new Error("This internship record changed elsewhere. Reload it before saving.");
      }
      transaction.update(reference, {
        ...workspaceFields(record),
        revision: record.revision + 1,
        updatedAt: sdk.serverTimestamp()
      });
      return;
    }
    transaction.set(reference, {
      ...workspaceFields(record),
      revision: 1,
      schemaVersion: 1,
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function deleteInternshipWorkspaceRecord(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  collectionName: WorkspaceCollection,
  recordId: string
): Promise<void> {
  const sdk = await import("firebase/firestore");
  await sdk.deleteDoc(sdk.doc(firestore, "users", uid, "internships", internshipId, collectionName, recordId));
}

function parseWorkspaceRecord<T extends WorkspaceRecord>(
  document: QueryDocumentSnapshot,
  collectionName: WorkspaceCollection
): T {
  const data = document.data();
  const base = { id: document.id, revision: data.revision };
  let valid = Number.isInteger(data.revision) && data.revision >= 1;
  if (collectionName === "objectives") {
    valid &&= typeof data.title === "string" && typeof data.description === "string"
      && typeof data.category === "string" && isPriority(data.priority)
      && isDate(data.startDate) && isDate(data.targetDate) && isObjectiveStatus(data.status)
      && Number.isInteger(data.progress) && data.progress >= 0 && data.progress <= 100
      && isStringList(data.relatedSkillIds, 20) && isStringList(data.relatedGoalIds, 20)
      && isStringList(data.relatedTaskIds, 20) && isDateList(data.relatedJournalDates, 20);
  } else if (collectionName === "responsibilities") {
    valid &&= typeof data.title === "string" && typeof data.description === "string"
      && typeof data.category === "string" && typeof data.expectedOutcome === "string"
      && (data.actualAccomplishment === undefined || typeof data.actualAccomplishment === "string")
      && isDate(data.startDate) && isResponsibilityStatus(data.status)
      && isStringList(data.relatedTaskIds, 20)
      && (data.relatedAchievementIds === undefined || isStringList(data.relatedAchievementIds, 20));
  } else if (collectionName === "contacts") {
    valid &&= typeof data.name === "string" && typeof data.position === "string"
      && typeof data.department === "string" && typeof data.email === "string"
      && typeof data.phone === "string" && typeof data.notes === "string";
  } else if (collectionName === "milestones") {
    valid &&= typeof data.title === "string" && isDate(data.date)
      && isMilestoneType(data.type) && typeof data.notes === "string"
      && (data.goalId === null || typeof data.goalId === "string");
  } else if (collectionName === "scheduleExceptions") {
    valid &&= isDate(data.date) && isScheduleExceptionType(data.type)
      && typeof data.note === "string" && data.note.length <= 1000
      && (!("leaveType" in data) || ["annual", "sick", "emergency", "university", "unplanned"].includes(String(data.leaveType)))
      && (!("approvalStatus" in data) || ["requested", "approved", "unapproved"].includes(String(data.approvalStatus)))
      && (!("halfDay" in data) || typeof data.halfDay === "boolean");
  } else if (collectionName === "leaveRequests") {
    valid &&= isDate(data.startDate) && isDate(data.endDate) && data.endDate >= data.startDate
      && ["annual", "sick", "emergency", "university", "unplanned"].includes(String(data.leaveType))
      && typeof data.halfDay === "boolean"
      && ["requested", "approved", "unapproved"].includes(String(data.status))
      && typeof data.note === "string" && data.note.length <= 1000;
  } else if (collectionName === "overtimeRequests") {
    valid &&= isDate(data.date) && Number.isInteger(data.minutes)
      && Number(data.minutes) >= 1 && Number(data.minutes) <= 1440
      && typeof data.reason === "string" && data.reason.trim().length >= 3 && data.reason.length <= 1000
      && ["voluntary", "supervisorRequested"].includes(String(data.source))
      && ["requested", "approved", "unapproved"].includes(String(data.approvalStatus))
      && ["pending", "approved", "paid", "none"].includes(String(data.compensationStatus));
  } else {
    valid &&= isDate(data.date) && isReviewType(data.type)
      && typeof data.from === "string" && data.from.length <= 120
      && typeof data.comment === "string" && data.comment.length <= 3000
      && typeof data.nextSteps === "string" && data.nextSteps.length <= 2000
      && isStringList(data.relatedGoalIds, 20);
  }
  if (!valid) throw new Error("An internship workspace record has invalid data and could not be displayed.");
  const { createdAt: _createdAt, updatedAt: _updatedAt, schemaVersion: _schemaVersion, ...fields } = data;
  if (collectionName === "responsibilities") {
    return {
      ...fields,
      actualAccomplishment: typeof data.actualAccomplishment === "string" ? data.actualAccomplishment : "",
      relatedAchievementIds: Array.isArray(data.relatedAchievementIds) ? data.relatedAchievementIds : [],
      ...base
    } as T;
  }
  if (collectionName === "scheduleExceptions" || collectionName === "reviews") {
    return { ...fields, ...base } as T;
  }
  return { ...fields, ...base } as T;
}

function validateWorkspaceRecord(collectionName: WorkspaceCollection, record: WorkspaceRecord): void {
  const valid = collectionName === "objectives"
    ? isObjective(record)
    : collectionName === "responsibilities"
      ? isResponsibility(record)
      : collectionName === "contacts"
        ? isAdditionalContact(record)
        : collectionName === "milestones"
          ? isMilestone(record)
          : collectionName === "scheduleExceptions"
            ? isScheduleException(record)
            : collectionName === "leaveRequests"
              ? isLeaveRequest(record)
              : collectionName === "overtimeRequests"
                ? isOvertimeRequest(record)
                : isReview(record);
  if (!valid) throw new Error(`Check the fields for this internship ${collectionName.slice(0, -1)}.`);
  for (const [key, value] of Object.entries(record)) {
    const limit = key === "description" || key === "notes" ? 2000
      : key === "note" || key === "reason" ? 1000
        : key === "expectedOutcome" ? 1000
        : key === "actualAccomplishment" || key === "comment" ? 3000
        : key === "nextSteps" ? 2000
        : key === "category" ? 80
          : key === "email" ? 254
            : key === "phone" ? 40
              : key === "position" || key === "department" ? 120
                : 160;
    if (typeof value === "string" && value.length > limit) {
      throw new Error(`The ${key} field is longer than allowed.`);
    }
  }
}

function workspaceFields(record: WorkspaceRecord): Record<string, unknown> {
  const { id: _id, revision: _revision, ...fields } = record;
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [
    key,
    typeof value === "string" ? value.trim() : value
  ]));
}

function isObjective(record: WorkspaceRecord): record is InternshipObjective {
  return "progress" in record
    && Boolean(record.title.trim())
    && isDate(record.startDate)
    && isDate(record.targetDate)
    && record.targetDate >= record.startDate
    && isObjectiveStatus(record.status)
    && Number.isInteger(record.progress)
    && record.progress >= 0
    && record.progress <= 100
    && (record.status !== "completed" || record.progress === 100)
    && isStringList(record.relatedSkillIds, 20)
    && isStringList(record.relatedGoalIds, 20)
    && isStringList(record.relatedTaskIds, 20)
    && isDateList(record.relatedJournalDates, 20);
}

function isResponsibility(record: WorkspaceRecord): record is InternshipResponsibility {
  return "expectedOutcome" in record
    && "actualAccomplishment" in record
    && "relatedAchievementIds" in record
    && Boolean(record.title.trim())
    && isDate(record.startDate)
    && isResponsibilityStatus(record.status)
    && isStringList(record.relatedTaskIds, 20)
    && isStringList(record.relatedAchievementIds, 20);
}

function isAdditionalContact(record: WorkspaceRecord): record is InternshipContact {
  return "position" in record && "notes" in record
    && Boolean(record.name.trim())
    && record.name.length <= 120
    && record.position.length <= 120
    && record.department.length <= 120
    && record.email.length <= 254
    && (!record.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.email))
    && record.phone.length <= 40
    && record.notes.length <= 1000;
}

function isMilestone(record: WorkspaceRecord): record is InternshipMilestone {
  return "goalId" in record
    && Boolean(record.title.trim())
    && isDate(record.date)
    && isMilestoneType(record.type)
    && (record.goalId === null || typeof record.goalId === "string");
}

function isScheduleException(record: WorkspaceRecord): record is ScheduleException {
  return "date" in record && "note" in record && typeof record.note === "string"
    && isDate(record.date)
    && isScheduleExceptionType(record.type)
    && record.note.length <= 1000
    && (record.leaveType === undefined || ["annual", "sick", "emergency", "university", "unplanned"].includes(record.leaveType))
    && (record.approvalStatus === undefined || ["requested", "approved", "unapproved"].includes(record.approvalStatus))
    && (record.halfDay === undefined || typeof record.halfDay === "boolean");
}

function isReview(record: WorkspaceRecord): record is InternshipReview {
  return "comment" in record && "from" in record && "nextSteps" in record && "relatedGoalIds" in record
    && isDate(record.date)
    && isReviewType(record.type)
    && record.from.length <= 120
    && record.comment.length <= 3000
    && record.nextSteps.length <= 2000
    && isStringList(record.relatedGoalIds, 20);
}

function isLeaveRequest(record: WorkspaceRecord): record is LeaveRequest {
  return "startDate" in record && "endDate" in record && isDate(record.startDate)
    && isDate(record.endDate) && record.endDate >= record.startDate
    && ["annual", "sick", "emergency", "university", "unplanned"].includes(record.leaveType)
    && typeof record.halfDay === "boolean"
    && ["requested", "approved", "unapproved"].includes(record.status)
    && typeof record.note === "string" && record.note.length <= 1000;
}

function isOvertimeRequest(record: WorkspaceRecord): record is OvertimeRequest {
  return "minutes" in record && isDate(record.date)
    && Number.isInteger(record.minutes) && record.minutes >= 1 && record.minutes <= 1440
    && typeof record.reason === "string" && record.reason.trim().length >= 3 && record.reason.length <= 1000
    && ["voluntary", "supervisorRequested"].includes(record.source)
    && ["requested", "approved", "unapproved"].includes(record.approvalStatus)
    && ["pending", "approved", "paid", "none"].includes(record.compensationStatus);
}

function isStringList(value: unknown, limit: number): value is string[] {
  return Array.isArray(value) && value.length <= limit && value.every((item) => typeof item === "string" && item.length <= 160);
}

function isDateList(value: unknown, limit: number): value is string[] {
  return isStringList(value, limit) && value.every(isDate);
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function isPriority(value: unknown): value is ObjectivePriority {
  return value === "low" || value === "medium" || value === "high";
}

function isObjectiveStatus(value: unknown): value is ObjectiveStatus {
  return value === "notStarted" || value === "inProgress" || value === "completed" || value === "onHold";
}

function isResponsibilityStatus(value: unknown): value is ResponsibilityStatus {
  return value === "active" || value === "completed" || value === "paused";
}

function isMilestoneType(value: unknown): value is InternshipMilestone["type"] {
  return value === "milestone" || value === "project" || value === "review";
}

function isScheduleExceptionType(value: unknown): value is ScheduleException["type"] {
  return value === "holiday" || value === "leave" || value === "nonWorkingDay" || value === "specialWorkingDay";
}

function isReviewType(value: unknown): value is InternshipReview["type"] {
  return value === "checkIn" || value === "midpoint" || value === "final" || value === "other";
}
