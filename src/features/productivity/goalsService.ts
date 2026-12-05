import type { Firestore, QueryDocumentSnapshot } from "firebase/firestore";
import type { StorageReference } from "firebase/storage";
import { getFirebaseClient } from "../../lib/firebase/client";

export interface GoalCheckIn {
  id: string;
  date: string;
  accomplishments: string;
  challenges: string;
  remainingWork: string;
  nextActions: string;
  confidence: number;
  evidenceIds: string[];
  createdAt: number;
}

export interface GoalCheckInPage {
  items: GoalCheckIn[];
  nextCursor: QueryDocumentSnapshot | null;
}

export type GoalEvidenceType =
  | "task" | "journal" | "skill" | "project" | "certificate" | "deliverable" | "feedback" | "document" | "link";

export interface GoalEvidence {
  id: string;
  sourceType: GoalEvidenceType;
  sourceId: string;
  title: string;
  date: string;
  description: string;
  resourceUrl: string;
  storagePath: string;
  fileName: string;
}

export interface GoalEvidencePage {
  items: GoalEvidence[];
  nextCursor: QueryDocumentSnapshot | null;
}

export interface GoalActivity {
  id: string;
  type: "created" | "updated" | "status" | "milestone" | "checkIn" | "evidence";
  description: string;
  occurredAt: number;
}

const pageSize = 25;

export async function listGoalCheckIns(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  goalId: string,
  cursor: QueryDocumentSnapshot | null
): Promise<GoalCheckInPage> {
  const sdk = await import("firebase/firestore");
  const constraints = [
    sdk.orderBy("date", "desc"),
    sdk.orderBy("createdAt", "desc"),
    ...(cursor ? [sdk.startAfter(cursor)] : []),
    sdk.limit(pageSize + 1)
  ];
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "goals", goalId, "checkIns"),
    ...constraints
  ));
  const hasMore = result.docs.length > pageSize;
  const docs = result.docs.slice(0, pageSize);
  return {
    items: docs.map((document) => parseCheckIn(document.id, document.data())),
    nextCursor: hasMore ? docs[docs.length - 1] ?? null : null
  };
}

export async function createGoalCheckIn(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  goalId: string,
  input: Omit<GoalCheckIn, "id" | "createdAt">
): Promise<void> {
  validateCheckIn(input);
  const sdk = await import("firebase/firestore");
  const goalRef = sdk.doc(firestore, "users", uid, "internships", internshipId, "goals", goalId);
  const checkInRef = sdk.doc(sdk.collection(goalRef, "checkIns"));
  const activityRef = sdk.doc(sdk.collection(goalRef, "activity"));
  await sdk.runTransaction(firestore, async (transaction) => {
    const goal = await transaction.get(goalRef);
    if (!goal.exists()) throw new Error("This goal no longer exists.");
    const evidenceRefs = input.evidenceIds.map((id) => sdk.doc(goalRef, "evidence", id));
    const evidence = await Promise.all(evidenceRefs.map((reference) => transaction.get(reference)));
    if (evidence.some((item) => !item.exists())) {
      throw new Error("Choose supporting evidence already linked to this goal.");
    }
    transaction.set(checkInRef, {
      ...input,
      evidenceIds: [...new Set(input.evidenceIds)],
      schemaVersion: 1,
      createdAt: sdk.serverTimestamp()
    });
    transaction.set(activityRef, {
      type: "checkIn",
      description: `Progress check-in recorded for ${input.date}.`,
      schemaVersion: 1,
      createdAt: sdk.serverTimestamp()
    });
  });
}

export async function listGoalEvidence(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  goalId: string,
  cursor: QueryDocumentSnapshot | null
): Promise<GoalEvidencePage> {
  const sdk = await import("firebase/firestore");
  const constraints = [
    sdk.orderBy("date", "desc"),
    ...(cursor ? [sdk.startAfter(cursor)] : []),
    sdk.limit(pageSize + 1)
  ];
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "goals", goalId, "evidence"),
    ...constraints
  ));
  const hasMore = result.docs.length > pageSize;
  const docs = result.docs.slice(0, pageSize);
  return {
    items: docs.map((document) => parseGoalEvidence(document.id, document.data())),
    nextCursor: hasMore ? docs[docs.length - 1] ?? null : null
  };
}

export async function createGoalEvidence(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  goalId: string,
  input: Omit<GoalEvidence, "id" | "storagePath" | "fileName">,
  attachment?: File
): Promise<void> {
  validateEvidence(input, attachment);
  const sdk = await import("firebase/firestore");
  await validateSource(sdk, firestore, uid, internshipId, input);
  const goalRef = sdk.doc(firestore, "users", uid, "internships", internshipId, "goals", goalId);
  const evidenceRef = sdk.doc(sdk.collection(goalRef, "evidence"));
  const activityRef = sdk.doc(sdk.collection(goalRef, "activity"));
  let uploadedFile: StorageReference | null = null;
  let storagePath = "";
  if (attachment) {
    const client = await getFirebaseClient();
    if (!client) throw new Error("Your session is no longer available.");
    const [storage, storageSdk] = await Promise.all([client.getStorage(), import("firebase/storage")]);
    const extension = extensionByType[attachment.type];
    storagePath = `users/${uid}/internships/${internshipId}/goalEvidence/${goalId}/${evidenceRef.id}.${extension}`;
    uploadedFile = storageSdk.ref(storage, storagePath);
    await storageSdk.uploadBytes(uploadedFile, attachment, { contentType: attachment.type });
  }
  try {
    await sdk.runTransaction(firestore, async (transaction) => {
      const goal = await transaction.get(goalRef);
      if (!goal.exists()) throw new Error("This goal no longer exists.");
      transaction.set(evidenceRef, {
        ...input,
        sourceId: input.sourceId.trim(),
        title: input.title.trim(),
        description: input.description.trim(),
        resourceUrl: input.resourceUrl.trim(),
        storagePath,
        fileName: attachment?.name ?? "",
        schemaVersion: 1,
        createdAt: sdk.serverTimestamp()
      });
      transaction.set(activityRef, {
        type: "evidence",
        description: `Evidence linked: ${input.title.trim()}.`,
        schemaVersion: 1,
        createdAt: sdk.serverTimestamp()
      });
    });
  } catch (reason) {
    if (uploadedFile) {
      try {
        const storageSdk = await import("firebase/storage");
        await storageSdk.deleteObject(uploadedFile);
      } catch (cleanupError) {
        throw new AggregateError(
          [reason, cleanupError],
          "The evidence could not be linked and its uploaded file could not be cleaned up."
        );
      }
    }
    throw reason;
  }
}

export async function downloadGoalEvidence(storagePath: string): Promise<Blob> {
  if (!storagePath.startsWith("users/") || storagePath.length > 512) {
    throw new Error("This evidence attachment has an invalid storage path.");
  }
  const client = await getFirebaseClient();
  if (!client) throw new Error("Your session is no longer available.");
  const [storage, storageSdk] = await Promise.all([client.getStorage(), import("firebase/storage")]);
  return storageSdk.getBlob(storageSdk.ref(storage, storagePath));
}

export async function listGoalActivity(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  goalId: string,
  cursor: QueryDocumentSnapshot | null
): Promise<{ items: GoalActivity[]; nextCursor: QueryDocumentSnapshot | null }> {
  const sdk = await import("firebase/firestore");
  const constraints = [
    sdk.orderBy("createdAt", "desc"),
    ...(cursor ? [sdk.startAfter(cursor)] : []),
    sdk.limit(pageSize + 1)
  ];
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "goals", goalId, "activity"),
    ...constraints
  ));
  const hasMore = result.docs.length > pageSize;
  const docs = result.docs.slice(0, pageSize);
  return {
    items: docs.map((document) => {
      const data = document.data();
      if (!isGoalActivityType(data.type) || typeof data.description !== "string"
        || data.description.length > 500 || !isTimestamp(data.createdAt) || data.schemaVersion !== 1) {
        throw new Error("A goal activity record has invalid data and could not be displayed.");
      }
      return { id: document.id, type: data.type, description: data.description, occurredAt: data.createdAt.toMillis() };
    }),
    nextCursor: hasMore ? docs[docs.length - 1] ?? null : null
  };
}

export async function logGoalActivity(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  goalId: string,
  type: GoalActivity["type"],
  description: string
): Promise<void> {
  if (!isGoalActivityType(type) || !description.trim() || description.length > 500) {
    throw new Error("Check the goal activity details.");
  }
  const sdk = await import("firebase/firestore");
  const goalRef = sdk.doc(firestore, "users", uid, "internships", internshipId, "goals", goalId);
  const activityRef = sdk.doc(sdk.collection(goalRef, "activity"));
  await sdk.runTransaction(firestore, async (transaction) => {
    if (!(await transaction.get(goalRef)).exists()) throw new Error("This goal no longer exists.");
    transaction.set(activityRef, {
      type,
      description: description.trim(),
      schemaVersion: 1,
      createdAt: sdk.serverTimestamp()
    });
  });
}

const extensionByType: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "text/plain": "txt",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx"
};

function validateCheckIn(input: Omit<GoalCheckIn, "id" | "createdAt">): void {
  if (!isDate(input.date)
    || ![input.accomplishments, input.challenges, input.remainingWork, input.nextActions]
      .every((value) => typeof value === "string" && value.length <= 3000)
    || ![input.accomplishments, input.challenges, input.remainingWork, input.nextActions].some((value) => value.trim())
    || !Number.isInteger(input.confidence) || input.confidence < 1 || input.confidence > 5
    || !isStringList(input.evidenceIds, 20, 128)) {
    throw new Error("Add a date, at least one progress note, and a confidence level from 1 to 5.");
  }
}

function validateEvidence(
  input: Omit<GoalEvidence, "id" | "storagePath" | "fileName">,
  attachment?: File
): void {
  if (!isGoalEvidenceType(input.sourceType)
    || typeof input.sourceId !== "string" || input.sourceId.length > 128
    || !input.title.trim() || input.title.length > 160 || !isDate(input.date)
    || input.description.length > 2000 || input.resourceUrl.length > 2048
    || (input.resourceUrl && !isHttpsUrl(input.resourceUrl))
    || (["task", "journal", "skill", "project", "deliverable", "feedback"].includes(input.sourceType)
      && !input.sourceId.trim())
    || ((input.sourceType === "certificate" || input.sourceType === "document" || input.sourceType === "link")
      && !input.sourceId.trim() && !input.resourceUrl.trim() && !attachment)
    || (attachment && (!extensionByType[attachment.type] || attachment.size > 10 * 1024 * 1024 || attachment.name.length > 255))) {
    throw new Error("Check the evidence title, date, HTTPS link, original record, or attachment.");
  }
}

async function validateSource(
  sdk: typeof import("firebase/firestore"),
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: Omit<GoalEvidence, "id" | "storagePath" | "fileName">
): Promise<void> {
  const collections: Partial<Record<GoalEvidenceType, string>> = {
    task: "tasks",
    journal: "dailyLogs",
    skill: "skills",
    project: "projects",
    deliverable: "deliverables",
    feedback: "feedback"
  };
  const collectionName = collections[input.sourceType];
  if (!collectionName) return;
  const source = await sdk.getDoc(sdk.doc(
    firestore, "users", uid, "internships", internshipId, collectionName, input.sourceId.trim()
  ));
  if (!source.exists()) throw new Error("That source record was not found in this internship.");
  const data = source.data();
  if ((input.sourceType === "task" && data.deletedAt != null)
    || (input.sourceType === "journal" && data.deletedAt != null)
    || (input.sourceType === "skill" && data.archived === true)
    || ((input.sourceType === "project" || input.sourceType === "deliverable")
      && (data.deletedAt != null || data.archived === true))) {
    throw new Error("That source record is archived or deleted and cannot be linked.");
  }
}

function parseCheckIn(id: string, data: Record<string, unknown>): GoalCheckIn {
  if (!isDate(data.date)
    || typeof data.accomplishments !== "string" || data.accomplishments.length > 3000
    || typeof data.challenges !== "string" || data.challenges.length > 3000
    || typeof data.remainingWork !== "string" || data.remainingWork.length > 3000
    || typeof data.nextActions !== "string" || data.nextActions.length > 3000
    || !Number.isInteger(data.confidence) || Number(data.confidence) < 1 || Number(data.confidence) > 5
    || !isStringList(data.evidenceIds, 20, 128)
    || !isTimestamp(data.createdAt) || data.schemaVersion !== 1) {
    throw new Error("A goal check-in has invalid data and could not be displayed.");
  }
  return {
    id,
    date: data.date,
    accomplishments: data.accomplishments,
    challenges: data.challenges,
    remainingWork: data.remainingWork,
    nextActions: data.nextActions,
    confidence: Number(data.confidence),
    evidenceIds: data.evidenceIds,
    createdAt: data.createdAt.toMillis()
  };
}

function parseGoalEvidence(id: string, data: Record<string, unknown>): GoalEvidence {
  if (!isGoalEvidenceType(data.sourceType)
    || typeof data.sourceId !== "string" || data.sourceId.length > 128
    || typeof data.title !== "string" || !data.title.trim() || data.title.length > 160
    || !isDate(data.date) || typeof data.description !== "string" || data.description.length > 2000
    || typeof data.resourceUrl !== "string" || (data.resourceUrl && !isHttpsUrl(data.resourceUrl))
    || typeof data.storagePath !== "string" || data.storagePath.length > 512
    || typeof data.fileName !== "string" || data.fileName.length > 255
    || Boolean(data.storagePath) !== Boolean(data.fileName)
    || data.schemaVersion !== 1) {
    throw new Error("Goal evidence has invalid data and could not be displayed.");
  }
  return {
    id,
    sourceType: data.sourceType,
    sourceId: data.sourceId,
    title: data.title,
    date: data.date,
    description: data.description,
    resourceUrl: data.resourceUrl,
    storagePath: data.storagePath,
    fileName: data.fileName
  };
}

function isGoalEvidenceType(value: unknown): value is GoalEvidenceType {
  return value === "task" || value === "journal" || value === "skill" || value === "project"
    || value === "certificate" || value === "deliverable" || value === "feedback"
    || value === "document" || value === "link";
}

function isGoalActivityType(value: unknown): value is GoalActivity["type"] {
  return value === "created" || value === "updated" || value === "status"
    || value === "milestone" || value === "checkIn" || value === "evidence";
}

function isStringList(value: unknown, max: number, maxLength: number): value is string[] {
  return Array.isArray(value)
    && value.length <= max
    && value.every((item) => typeof item === "string" && item.length <= maxLength);
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function isTimestamp(value: unknown): value is { toMillis(): number } {
  return Boolean(value && typeof value === "object" && "toMillis" in value
    && typeof (value as { toMillis?: unknown }).toMillis === "function");
}
