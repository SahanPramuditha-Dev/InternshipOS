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
  reviews: ExportedRecord[];
  dailyLogs: ExportedRecord[];
  activities: ExportedRecord[];
  tasks: ExportedRecord[];
  skills: ExportedRecord[];
  goals: ExportedRecord[];
  weeklyReviews: ExportedRecord[];
  dailyFocus: ExportedRecord[];
  events: ExportedRecord[];
  feedback: ExportedRecord[];
  attendanceDays: ExportedAttendanceDay[];
}

interface ExportedRecord {
  id: string;
  data: Record<string, unknown>;
  revisions?: Array<{ id: string; data: Record<string, unknown> }>;
}

interface ExportedAttendanceDay extends ExportedRecord {
  sessions: Array<ExportedRecord & { breaks: ExportedRecord[] }>;
}

export interface AccountExport {
  schemaVersion: 8;
  exportedAt: string;
  profile: Record<string, unknown>;
  internships: ExportedInternship[];
  notifications: Array<{ id: string; data: Record<string, unknown> }>;
  notificationPreferences: Record<string, unknown> | null;
  legalAcceptances: Array<Omit<LegalAcceptance, "acceptedAt"> & { acceptedAt: string }>;
}

export async function exportAccountData(firestore: Firestore, uid: string): Promise<AccountExport> {
  const firestoreSdk = await import("firebase/firestore");
  const profileSnapshot = await firestoreSdk.getDoc(firestoreSdk.doc(firestore, "users", uid));
  if (!profileSnapshot.exists()) {
    throw new Error("Your profile could not be exported because it was not found.");
  }

  const internshipCollection = firestoreSdk.collection(firestore, "users", uid, "internships");
  const internshipSnapshots = await getAllDocuments(internshipCollection);
  const internships = await Promise.all(internshipSnapshots.map(async (internshipSnapshot) => {
    const internshipPath = ["users", uid, "internships", internshipSnapshot.id] as const;
    const internshipRef = firestoreSdk.doc(firestore, ...internshipPath);
    const [revisions, objectives, responsibilities, contacts, milestones, scheduleExceptions, reviews, dailyLogs, activities, tasks, skills, goals, weeklyReviews, dailyFocus, events, feedback, attendanceSnapshots] = await Promise.all([
      getRecordCollection(firestore, [...internshipPath, "revisions"]),
      getRecordCollection(firestore, [...internshipPath, "objectives"]),
      getRecordCollection(firestore, [...internshipPath, "responsibilities"]),
      getRecordCollection(firestore, [...internshipPath, "contacts"]),
      getRecordCollection(firestore, [...internshipPath, "milestones"]),
      getRecordCollection(firestore, [...internshipPath, "scheduleExceptions"]),
      getRecordCollection(firestore, [...internshipPath, "reviews"]),
      getRecordCollection(firestore, [...internshipPath, "dailyLogs"], true),
      getRecordCollection(firestore, [...internshipPath, "activities"], true),
      getRecordCollection(firestore, [...internshipPath, "tasks"]),
      getRecordCollection(firestore, [...internshipPath, "skills"]),
      getRecordCollection(firestore, [...internshipPath, "goals"]),
      getRecordCollection(firestore, [...internshipPath, "weeklyReviews"]),
      getRecordCollection(firestore, [...internshipPath, "dailyFocus"]),
      getRecordCollection(firestore, [...internshipPath, "events"]),
      getRecordCollection(firestore, [...internshipPath, "feedback"]),
      getAllDocuments(firestoreSdk.collection(internshipRef, "attendanceDays"))
    ]);
    const attendanceDays = await Promise.all(attendanceSnapshots.map(async (day) => {
      const sessionSnapshots = await getAllDocuments(firestoreSdk.collection(internshipRef, "attendanceDays", day.id, "sessions"));
      const sessions = await Promise.all(sessionSnapshots.map(async (session) => ({
        id: session.id,
        data: session.data(),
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
      reviews,
      dailyLogs,
      activities,
      tasks,
      skills,
      goals,
      weeklyReviews,
      dailyFocus,
      events,
      feedback,
      attendanceDays
    };
  }));
  const notificationCollection = firestoreSdk.collection(firestore, "users", uid, "notifications");
  const notificationSnapshots = await getAllDocuments(notificationCollection);
  const preferencesSnapshot = await firestoreSdk.getDoc(
    firestoreSdk.doc(firestore, "users", uid, "notificationPreferences", "current")
  );

  const legalAcceptances = (await listLegalAcceptances(firestore, uid)).map(({ acceptedAt, ...record }) => ({
    ...record,
    acceptedAt: acceptedAt.toDate().toISOString()
  }));
  return {
    schemaVersion: 8,
    exportedAt: new Date().toISOString(),
    profile: profileSnapshot.data(),
    internships,
    notifications: notificationSnapshots.map((notification) => ({
      id: notification.id,
      data: notification.data()
    })),
    notificationPreferences: preferencesSnapshot.exists() ? preferencesSnapshot.data() : null,
    legalAcceptances
  };
}

async function getRecordCollection(
  firestore: Firestore,
  path: string[],
  includeRevisions = false
): Promise<ExportedRecord[]> {
  const firestoreSdk = await import("firebase/firestore");
  const snapshots = await getAllDocuments(firestoreSdk.collection(firestore, path.join("/")));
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
