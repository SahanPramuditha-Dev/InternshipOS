import type {
  CollectionReference,
  DocumentData,
  Firestore,
  Query,
  QueryDocumentSnapshot,
  QuerySnapshot
} from "firebase/firestore";
import type { Functions } from "firebase/functions";
import { listLegalAcceptances, type LegalAcceptance } from "../legal/legalConsent";

interface ExportedInternship {
  id: string;
  data: Record<string, unknown>;
  revisions: Array<{ id: string; data: Record<string, unknown> }>;
  objectives: ExportedRecord[];
  responsibilities: ExportedRecord[];
  contacts: ExportedRecord[];
  milestones: ExportedRecord[];
  scheduleExceptions: ExportedRecord[];
  scheduleSnapshots: ExportedRecord[];
  leaveRequests: ExportedRecord[];
  overtimeRequests: ExportedRecord[];
  reviews: ExportedRecord[];
  dailyLogs: ExportedRecord[];
  activities: ExportedRecord[];
  tasks: ExportedRecord[];
  skills: ExportedRecord[];
  learningActivities: ExportedRecord[];
  learningPaths: ExportedRecord[];
  goals: ExportedRecord[];
  weeklyReviews: ExportedRecord[];
  dailyFocus: ExportedRecord[];
  events: ExportedRecord[];
  feedback: ExportedRecord[];
  calendarEvents: ExportedRecord[];
  knowledgeNotes: ExportedRecord[];
  achievements: ExportedRecord[];
  attendanceDays: ExportedAttendanceDay[];
}

interface ExportedRecord {
  id: string;
  data: Record<string, unknown>;
  revisions?: Array<{ id: string; data: Record<string, unknown> }>;
  assessments?: ExportedRecord[];
  evidence?: ExportedRecord[];
  checkIns?: ExportedRecord[];
  activity?: ExportedRecord[];
  milestones?: ExportedRecord[];
  updates?: ExportedRecord[];
}

interface ExportedAttendanceDay extends ExportedRecord {
  sessions: Array<ExportedRecord & { breaks: ExportedRecord[] }>;
}

export interface AccountExport {
  schemaVersion: 11;
  exportedAt: string;
  exportedSections: AccountExportSection[];
  profile: Record<string, unknown> | null;
  internships: ExportedInternship[];
  notifications: Array<{ id: string; data: Record<string, unknown> }>;
  notificationPreferences: Record<string, unknown> | null;
  legalAcceptances: Array<Omit<LegalAcceptance, "acceptedAt"> & { acceptedAt: string }>;
}

export const accountExportSections = [
  { id: "profile", label: "Profile" },
  { id: "internships", label: "Internship details and history" },
  { id: "journal", label: "Journal and activities" },
  { id: "tasks", label: "Tasks and updates" },
  { id: "attendance", label: "Attendance and breaks" },
  { id: "skillsLearning", label: "Skills and learning" },
  { id: "goals", label: "Goals and weekly reviews" },
  { id: "workspace", label: "Workspace records" },
  { id: "notifications", label: "Notifications" },
  { id: "settings", label: "Notification settings and legal acceptances" }
] as const;

export type AccountExportSection = typeof accountExportSections[number]["id"];

export const defaultAccountExportSections: AccountExportSection[] =
  accountExportSections.map((section) => section.id);

const internshipExportSections: AccountExportSection[] = [
  "internships", "journal", "tasks", "attendance", "skillsLearning", "goals", "workspace"
];

export async function exportAccountData(
  firestore: Firestore,
  uid: string,
  requestedSections: readonly AccountExportSection[] = defaultAccountExportSections
): Promise<AccountExport> {
  const sections = [...new Set(requestedSections)];
  if (!sections.length || sections.some((section) =>
    !accountExportSections.some((option) => option.id === section)
  )) {
    throw new Error("Choose at least one valid account export section.");
  }
  const included = new Set(sections);
  const hasSection = (section: AccountExportSection) => included.has(section);
  const firestoreSdk = await import("firebase/firestore");
  const profileSnapshot = hasSection("profile")
    ? await firestoreSdk.getDoc(firestoreSdk.doc(firestore, "users", uid))
    : null;
  if (profileSnapshot && !profileSnapshot.exists()) {
    throw new Error("Your profile could not be exported because it was not found.");
  }

  const hasInternshipData = internshipExportSections.some(hasSection);
  const internshipCollection = firestoreSdk.collection(firestore, "users", uid, "internships");
  const internshipSnapshots = hasInternshipData ? await getAllDocuments(internshipCollection) : [];
  const internships = await Promise.all(internshipSnapshots.map(async (internshipSnapshot) => {
    const internshipPath = ["users", uid, "internships", internshipSnapshot.id] as const;
    const internshipRef = firestoreSdk.doc(firestore, ...internshipPath);
    const records = (
      section: AccountExportSection,
      collectionName: string,
      includeRevisions = false,
      excludeDeleted = false
    ) => hasSection(section)
      ? getRecordCollection(firestore, [...internshipPath, collectionName], includeRevisions, excludeDeleted)
      : Promise.resolve<ExportedRecord[]>([]);
    const [
      revisions, objectives, responsibilities, contacts, milestones, scheduleExceptions,
      scheduleSnapshots, leaveRequests, overtimeRequests, reviews, dailyLogs, activities,
      tasks, skillRecords, learningActivities, learningPaths, goals, weeklyReviews, dailyFocus,
      events, feedback, calendarEvents, knowledgeNotes, achievements, attendanceSnapshots
    ] = await Promise.all([
      hasSection("internships") ? getRecordCollection(firestore, [...internshipPath, "revisions"]) : Promise.resolve([]),
      records("workspace", "objectives"),
      records("workspace", "responsibilities"),
      records("workspace", "contacts"),
      records("workspace", "milestones"),
      records("workspace", "scheduleExceptions"),
      records("workspace", "scheduleSnapshots"),
      records("workspace", "leaveRequests"),
      records("workspace", "overtimeRequests"),
      records("workspace", "reviews"),
      records("journal", "dailyLogs", true, true),
      records("journal", "activities", true, true),
      records("tasks", "tasks", false, true),
      records("skillsLearning", "skills"),
      records("skillsLearning", "learningActivities"),
      records("skillsLearning", "learningPaths"),
      records("goals", "goals"),
      records("goals", "weeklyReviews"),
      records("goals", "dailyFocus"),
      records("workspace", "events"),
      records("workspace", "feedback"),
      records("workspace", "calendarEvents"),
      records("workspace", "knowledgeNotes", true),
      records("workspace", "achievements", true),
      hasSection("attendance")
        ? getAllDocuments(firestoreSdk.collection(internshipRef, "attendanceDays"))
        : Promise.resolve([])
    ]);
    const skills = await Promise.all(skillRecords.map(async (skill) => ({
      ...skill,
      assessments: hasSection("skillsLearning")
        ? await getRecordCollection(firestore, [...internshipPath, "skills", skill.id, "assessments"])
        : [],
      evidence: hasSection("skillsLearning")
        ? await getRecordCollection(firestore, [...internshipPath, "skills", skill.id, "evidence"])
        : []
    })));
    const goalsWithDetails = await Promise.all(goals.map(async (goal) => {
      const goalPath = [...internshipPath, "goals", goal.id];
      const [milestones, checkIns, evidence, activity] = await Promise.all([
        getRecordCollection(firestore, [...goalPath, "milestones"]),
        getRecordCollection(firestore, [...goalPath, "checkIns"]),
        getRecordCollection(firestore, [...goalPath, "evidence"]),
        getRecordCollection(firestore, [...goalPath, "activity"])
      ]);
      return { ...goal, milestones, checkIns, evidence, activity };
    }));
    const tasksWithUpdates = await Promise.all(tasks.map(async (task) => ({
      ...task,
      updates: hasSection("tasks")
        ? await getRecordCollection(firestore, [...internshipPath, "tasks", task.id, "updates"])
        : []
    })));
    const attendanceDays = await Promise.all(attendanceSnapshots.map(async (day) => {
      const sessionSnapshots = await getAllDocuments(firestoreSdk.collection(internshipRef, "attendanceDays", day.id, "sessions"));
      const sessions = await Promise.all(sessionSnapshots.map(async (session) => ({
        id: session.id,
        data: session.data(),
        corrections: (await getAllDocuments(
          firestoreSdk.collection(internshipRef, "attendanceDays", day.id, "sessions", session.id, "corrections")
        )).map((item) => ({ id: item.id, data: item.data() })),
        breaks: (await getAllDocuments(
          firestoreSdk.collection(internshipRef, "attendanceDays", day.id, "sessions", session.id, "breaks")
        )).map((item) => ({ id: item.id, data: item.data() }))
      })));
      const dayRevisions = await getRecordCollection(
        firestore,
        [...internshipPath, "attendanceDays", day.id, "revisions"]
      );
      return {
        id: day.id,
        data: day.data(),
        revisions: dayRevisions,
        sessions
      };
    }));
    return {
      id: internshipSnapshot.id,
      data: internshipSnapshot.data(),
      revisions,
      objectives,
      responsibilities,
      contacts,
      milestones,
      scheduleExceptions,
      scheduleSnapshots,
      leaveRequests,
      overtimeRequests,
      reviews,
      dailyLogs,
      activities,
      tasks: tasksWithUpdates,
      skills,
      learningActivities,
      learningPaths,
      goals: goalsWithDetails,
      weeklyReviews,
      dailyFocus,
      events,
      feedback,
      calendarEvents,
      knowledgeNotes,
      achievements,
      attendanceDays
    };
  }));
  const notificationSnapshots = hasSection("notifications")
    ? await getAllDocuments(firestoreSdk.collection(firestore, "users", uid, "notifications"))
    : [];
  const preferencesSnapshot = hasSection("settings")
    ? await firestoreSdk.getDoc(firestoreSdk.doc(firestore, "users", uid, "notificationPreferences", "current"))
    : null;

  const legalAcceptances = hasSection("settings")
    ? (await listLegalAcceptances(firestore, uid)).map(({ acceptedAt, ...record }) => ({
      ...record,
      acceptedAt: acceptedAt.toDate().toISOString()
    }))
    : [];
  return {
    schemaVersion: 11,
    exportedAt: new Date().toISOString(),
    exportedSections: sections,
    profile: profileSnapshot?.data() ?? null,
    internships,
    notifications: notificationSnapshots.map((notification) => ({
      id: notification.id,
      data: notification.data()
    })),
    notificationPreferences: preferencesSnapshot?.exists() ? preferencesSnapshot.data() : null,
    legalAcceptances
  };
}

async function getRecordCollection(
  firestore: Firestore,
  path: string[],
  includeRevisions = false,
  excludeDeleted = false
): Promise<ExportedRecord[]> {
  const firestoreSdk = await import("firebase/firestore");
  const snapshots = (await getAllDocuments(firestoreSdk.collection(firestore, path.join("/"))))
    .filter((snapshot) => !excludeDeleted || snapshot.data().deletedAt == null);
  return Promise.all(snapshots.map(async (snapshot) => ({
    id: snapshot.id,
    data: snapshot.data(),
    ...(includeRevisions ? {
      revisions: await getRecordCollection(firestore, [...path, snapshot.id, "revisions"])
    } : {})
  })));
}

export function downloadAccountExport(data: AccountExport): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `internshipos-data-${data.exportedAt.slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function serializeAccountCsvExport(data: AccountExport): string {
  const rows: string[][] = [["Record type", "Internship ID", "Record ID", "Field", "Value"]];
  const append = (
    value: unknown,
    recordType: string,
    internshipId: string,
    recordId: string,
    field: string
  ): void => {
    if (Array.isArray(value)) {
      value.forEach((item, index) => append(item, recordType, internshipId, recordId, `${field}[${index}]`));
      return;
    }
    if (typeof value === "object" && value !== null) {
      const record = value as Record<string, unknown>;
      const nextRecordId = typeof record.id === "string" ? record.id : recordId;
      for (const [key, nestedValue] of Object.entries(record)) {
        if (key === "id") continue;
        append(nestedValue, recordType, internshipId, nextRecordId, field ? `${field}.${key}` : key);
      }
      return;
    }
    const text = typeof value === "string" ? value : String(value ?? "");
    rows.push([recordType, internshipId, recordId, field, text]);
  };

  if (data.profile) append(data.profile, "profile", "", "profile", "");
  for (const internship of data.internships) {
    append(internship.data, "internship", internship.id, internship.id, "data");
    for (const [key, value] of Object.entries(internship)) {
      if (key === "id" || key === "data") continue;
      append(value, key, internship.id, internship.id, key);
    }
  }
  for (const notification of data.notifications) {
    append(notification.data, "notification", "", notification.id, "data");
  }
  if (data.notificationPreferences) {
    append(data.notificationPreferences, "notificationPreferences", "", "current", "data");
  }
  for (const acceptance of data.legalAcceptances) {
    append(acceptance, "legalAcceptance", "", `${acceptance.documentId}-${acceptance.documentVersion}`, "data");
  }

  return rows.map((row) => row.map(escapeCsvValue).join(",")).join("\r\n");
}

export function downloadAccountCsvExport(data: AccountExport): void {
  const blob = new Blob([serializeAccountCsvExport(data)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `internshipos-data-${data.exportedAt.slice(0, 10)}.csv`;
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function escapeCsvValue(value: unknown): string {
  let text = String(value ?? "");
  if (/^\s*[=+@-]/.test(text) || /^[\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export function downloadInternshipCsvReport(data: AccountExport): void {
  const escapeCsv = (value: unknown) => {
    return escapeCsvValue(value);
  };
  const rows: string[][] = [
    ["Internship", "Company", "Status", "Start date", "End date", "Tasks", "Completed tasks", "Skills", "Goals", "Journal entries", "Attendance days"]
  ];
  data.internships.forEach((internship) => {
    const internshipData = internship.data;
    const tasks = internship.tasks ?? [];
    const completedTasks = tasks.filter((task) => task.data.status === "done").length;
    rows.push([
      String(internshipData.position ?? ""),
      String(internshipData.company ?? ""),
      String(internshipData.status ?? ""),
      String(internshipData.startDate ?? ""),
      String(internshipData.actualEndDate ?? internshipData.endDate ?? ""),
      String(tasks.length),
      String(completedTasks),
      String(internship.skills?.length ?? 0),
      String(internship.goals?.length ?? 0),
      String(internship.dailyLogs?.length ?? 0),
      String(internship.attendanceDays?.length ?? 0)
    ]);
  });
  const csv = rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `internshipos-summary-${data.exportedAt.slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function requestAccountDeletion(functions: Functions): Promise<void> {
  const functionsSdk = await import("firebase/functions");
  const deleteAccount = functionsSdk.httpsCallable<{ confirmation: string }, { deleted: boolean }>(
    functions,
    "deleteMyAccount"
  );
  const result = await deleteAccount({ confirmation: "DELETE" });
  if (result.data.deleted !== true) {
    throw new Error("The server did not confirm account deletion. Please try again.");
  }
}

export async function requestAccountDataReset(functions: Functions): Promise<void> {
  const functionsSdk = await import("firebase/functions");
  const reset = functionsSdk.httpsCallable<{ confirmation: string }, { reset: boolean }>(
    functions,
    "resetMyWorkspaceData"
  );
  const result = await reset({ confirmation: "RESET DATA" });
  if (result.data.reset !== true) {
    throw new Error("The server did not confirm the workspace reset. Please try again.");
  }
}

export async function requestInternshipDataDeletion(
  functions: Functions,
  internshipId: string
): Promise<void> {
  if (!internshipId.trim()) throw new Error("Choose an internship to delete.");
  const functionsSdk = await import("firebase/functions");
  const remove = functionsSdk.httpsCallable<
    { confirmation: string; internshipId: string },
    { deleted: boolean }
  >(functions, "deleteMyInternship");
  const result = await remove({ confirmation: "DELETE INTERNSHIP", internshipId });
  if (result.data.deleted !== true) {
    throw new Error("The server did not confirm internship deletion. Please try again.");
  }
}

export function accountActionError(reason: unknown, action: string): string {
  const code = typeof reason === "object" && reason !== null && "code" in reason
    ? String(reason.code)
    : "";
  if (code === "functions/not-found" || code === "functions/unavailable") {
    return `${action} is not available because its Firebase callable is not deployed. Deploy the required Functions v2 callable; Firebase deployment may require the Blaze plan.`;
  }
  if (code === "functions/internal") {
    return `${action} failed on the server. Check Cloud Functions logs and verify the current data state before retrying.`;
  }
  return reason instanceof Error ? reason.message : `${action} could not be completed. Please try again.`;
}

async function getAllDocuments(
  collectionReference: CollectionReference
): Promise<QueryDocumentSnapshot[]> {
  const firestoreSdk = await import("firebase/firestore");
  const pageSize = 200;
  const documents: QueryDocumentSnapshot[] = [];
  let cursor: QueryDocumentSnapshot | null = null;

  while (true) {
    const pageQuery: Query<DocumentData> = cursor
      ? firestoreSdk.query(
        collectionReference,
        firestoreSdk.orderBy(firestoreSdk.documentId()),
        firestoreSdk.startAfter(cursor),
        firestoreSdk.limit(pageSize)
      )
      : firestoreSdk.query(
        collectionReference,
        firestoreSdk.orderBy(firestoreSdk.documentId()),
        firestoreSdk.limit(pageSize)
      );
    const page: QuerySnapshot<DocumentData> = await firestoreSdk.getDocs(pageQuery);
    documents.push(...page.docs);
    if (page.docs.length < pageSize) return documents;
    cursor = page.docs[page.docs.length - 1] ?? null;
  }
}
