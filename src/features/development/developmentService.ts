import type { Firestore, QueryDocumentSnapshot } from "firebase/firestore";

export interface KnowledgeNote {
  id: string;
  title: string;
  body: string;
  tags: string[];
  sourceUrl: string;
  taskIds: string[];
  journalDates: string[];
  archived: boolean;
  revision: number;
}

export interface KnowledgeNoteInput {
  title: string;
  body: string;
  tags: string[];
  sourceUrl: string;
  taskIds: string[];
  journalDates: string[];
}

export interface Achievement {
  id: string;
  title: string;
  date: string;
  description: string;
  evidenceIds: string[];
  taskIds: string[];
  revision: number;
}

export interface AchievementInput {
  title: string;
  date: string;
  description: string;
  evidenceIds: string[];
  taskIds: string[];
}

export async function listKnowledgeNotes(
  firestore: Firestore,
  uid: string,
  internshipId: string
): Promise<KnowledgeNote[]> {
  const sdk = await import("firebase/firestore");
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "knowledgeNotes"),
    sdk.orderBy("updatedAt", "desc"),
    sdk.limit(100)
  ));
  return result.docs.map((snapshot) => parseKnowledgeNote(snapshot));
}

export async function saveKnowledgeNote(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: KnowledgeNoteInput,
  existing?: KnowledgeNote
): Promise<void> {
  validateKnowledgeInput(input);
  const sdk = await import("firebase/firestore");
  const reference = existing
    ? sdk.doc(firestore, "users", uid, "internships", internshipId, "knowledgeNotes", existing.id)
    : sdk.doc(sdk.collection(firestore, "users", uid, "internships", internshipId, "knowledgeNotes"));
  await sdk.runTransaction(firestore, async (transaction) => {
    if (existing) {
      const snapshot = await transaction.get(reference);
      if (!snapshot.exists() || snapshot.data().revision !== existing.revision) {
        throw new Error("This knowledge note changed elsewhere. Reload before saving.");
      }
    }
    const fields = {
      title: input.title.trim(),
      body: input.body.trim(),
      tags: [...new Set(input.tags.map((tag) => tag.trim()).filter(Boolean))],
      sourceUrl: input.sourceUrl.trim(),
      taskIds: [...new Set(input.taskIds)],
      journalDates: [...new Set(input.journalDates)],
      archived: existing?.archived ?? false,
      revision: existing ? existing.revision + 1 : 1,
      updatedAt: sdk.serverTimestamp()
    };
    if (existing) {
      transaction.set(sdk.doc(reference, "revisions", String(existing.revision + 1)), {
        revision: existing.revision + 1,
        before: existing,
        after: fields,
        createdAt: sdk.serverTimestamp()
      });
      transaction.update(reference, fields);
    }
    else transaction.set(reference, { ...fields, createdAt: sdk.serverTimestamp(), schemaVersion: 1 });
  });
}

export async function setKnowledgeNoteArchived(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  note: KnowledgeNote,
  archived: boolean
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "knowledgeNotes", note.id);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists() || snapshot.data().revision !== note.revision) {
      throw new Error("This knowledge note changed elsewhere. Reload before saving.");
    }
    transaction.update(reference, { archived, revision: note.revision + 1, updatedAt: sdk.serverTimestamp() });
  });
}

export async function listAchievements(
  firestore: Firestore,
  uid: string,
  internshipId: string
): Promise<Achievement[]> {
  const sdk = await import("firebase/firestore");
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "achievements"),
    sdk.orderBy("date", "desc"),
    sdk.limit(100)
  ));
  return result.docs.map((snapshot) => parseAchievement(snapshot));
}

export async function saveAchievement(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: AchievementInput,
  existing?: Achievement
): Promise<void> {
  if (!input.title.trim() || input.title.length > 160
    || !isDate(input.date) || input.description.length > 3000
    || input.evidenceIds.length > 20 || input.taskIds.length > 20) {
    throw new Error("Check the achievement title, date, evidence, and description.");
  }
  const sdk = await import("firebase/firestore");
  const reference = existing
    ? sdk.doc(firestore, "users", uid, "internships", internshipId, "achievements", existing.id)
    : sdk.doc(sdk.collection(firestore, "users", uid, "internships", internshipId, "achievements"));
  await sdk.runTransaction(firestore, async (transaction) => {
    if (existing) {
      const snapshot = await transaction.get(reference);
      if (!snapshot.exists() || snapshot.data().revision !== existing.revision) {
        throw new Error("This achievement changed elsewhere. Reload before saving.");
      }
    }
    const fields = {
      title: input.title.trim(),
      date: input.date,
      description: input.description.trim(),
      evidenceIds: [...new Set(input.evidenceIds)],
      taskIds: [...new Set(input.taskIds)],
      revision: existing ? existing.revision + 1 : 1,
      updatedAt: sdk.serverTimestamp()
    };
    if (existing) {
      transaction.set(sdk.doc(reference, "revisions", String(existing.revision + 1)), {
        revision: existing.revision + 1,
        before: existing,
        after: fields,
        createdAt: sdk.serverTimestamp()
      });
      transaction.update(reference, fields);
    }
    else transaction.set(reference, { ...fields, createdAt: sdk.serverTimestamp(), schemaVersion: 1 });
  });
}

function parseKnowledgeNote(snapshot: QueryDocumentSnapshot): KnowledgeNote {
  const data = snapshot.data();
  if (typeof data.title !== "string" || typeof data.body !== "string"
    || !Array.isArray(data.tags) || typeof data.sourceUrl !== "string"
    || !Array.isArray(data.taskIds) || !Array.isArray(data.journalDates)
    || typeof data.archived !== "boolean" || !Number.isInteger(data.revision)) {
    throw new Error("A knowledge note has invalid data.");
  }
  return {
    id: snapshot.id,
    title: data.title,
    body: data.body,
    tags: data.tags,
    sourceUrl: data.sourceUrl,
    taskIds: data.taskIds,
    journalDates: data.journalDates,
    archived: data.archived,
    revision: data.revision
  };
}

function parseAchievement(snapshot: QueryDocumentSnapshot): Achievement {
  const data = snapshot.data();
  if (typeof data.title !== "string" || !isDate(data.date)
    || typeof data.description !== "string" || !Array.isArray(data.evidenceIds)
    || !Array.isArray(data.taskIds) || !Number.isInteger(data.revision)) {
    throw new Error("An achievement has invalid data.");
  }
  return {
    id: snapshot.id,
    title: data.title,
    date: data.date,
    description: data.description,
    evidenceIds: data.evidenceIds,
    taskIds: data.taskIds,
    revision: data.revision
  };
}

function validateKnowledgeInput(input: KnowledgeNoteInput): void {
  if (!input.title.trim() || input.title.length > 160
    || input.body.length > 20000 || input.tags.length > 20
    || input.sourceUrl.length > 2048
    || input.taskIds.length > 20 || input.journalDates.length > 20) {
    throw new Error("Check the knowledge note title, body, tags, and references.");
  }
  if (input.sourceUrl && !/^https?:\/\//i.test(input.sourceUrl)) {
    throw new Error("Knowledge note URLs must start with http or https.");
  }
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}
