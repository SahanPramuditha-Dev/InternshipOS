import type { DocumentData, Firestore, QueryConstraint, QueryDocumentSnapshot, QuerySnapshot } from "firebase/firestore";
import type { StorageReference } from "firebase/storage";
import { getFirebaseClient } from "../../lib/firebase/client";
import type { DashboardSkill } from "./dashboardService";

export type ProficiencyLevel = 1 | 2 | 3 | 4 | 5;
export type LearningStatus = NonNullable<DashboardSkill["status"]>;

export interface SkillRecord extends DashboardSkill {
  category: string;
  description: string;
  status: LearningStatus;
  lastPractisedDate: string | null;
  archived: boolean;
  evidenceCount: number;
}

export interface SkillInput {
  name: string;
  category: string;
  description: string;
  startingLevel: number;
  currentLevel: number;
  targetLevel: number;
  status: LearningStatus;
  assessmentDate: string;
  assessmentReason: string;
}

export interface SkillPage {
  items: SkillRecord[];
  nextCursor: QueryDocumentSnapshot | null;
}

export interface SkillOverviewSummary {
  total: number;
  activelyLearning: number;
  withEvidence: number;
}

export interface SkillAssessmentPage {
  items: SkillAssessment[];
  nextCursor: QueryDocumentSnapshot | null;
}

export interface SkillAssessment {
  id: string;
  previousLevel: number;
  currentLevel: number;
  targetLevel: number;
  assessedDate: string;
  reason: string;
  confidence: number;
  evidenceIds: string[];
  createdAt: number;
}

export interface SkillAssessmentInput {
  currentLevel: number;
  targetLevel: number;
  assessedDate: string;
  reason: string;
  confidence: number;
  evidenceIds: string[];
}

export type LearningActivityType =
  | "course" | "tutorial" | "documentation" | "reading" | "workshop" | "training"
  | "exercise" | "research" | "mentoring" | "custom";

export interface LearningActivity {
  id: string;
  title: string;
  description: string;
  skillIds: string[];
  activityType: LearningActivityType;
  customType: string;
  activityDate: string;
  durationMinutes: number;
  resourceUrl: string;
  keyTakeaways: string;
  practicalApplication: string;
  linkedTaskIds: string[];
  linkedJournalDates: string[];
  revision: number;
  learningPathId: string;
}

export interface LearningActivityInput extends Omit<LearningActivity, "id" | "revision"> {}

export interface LearningActivityPage {
  items: LearningActivity[];
  nextCursor: QueryDocumentSnapshot | null;
}

export interface SkillEvidence {
  id: string;
  sourceType: "task" | "journal" | "project" | "goal" | "deliverable" | "feedback" | "certificate" | "link";
  sourceId: string;
  title: string;
  date: string;
  description: string;
  resourceUrl: string;
  storagePath?: string;
  fileName?: string;
}

export interface SkillEvidencePage {
  items: SkillEvidence[];
  nextCursor: QueryDocumentSnapshot | null;
}

export interface LearningMilestone {
  title: string;
  targetDate: string | null;
  status: "upcoming" | "inProgress" | "blocked" | "completed";
}

export interface LearningPath {
  id: string;
  title: string;
  description: string;
  targetDate: string | null;
  skillIds: string[];
  objectives: string[];
  resources: string[];
  milestones: LearningMilestone[];
  completionCriteria: string;
  status: "active" | "completed" | "paused" | "archived";
  revision: number;
}

export interface LearningPathInput extends Omit<LearningPath, "id" | "revision"> {}

const skillCollection = (firestore: Firestore, uid: string, internshipId: string) =>
  import("firebase/firestore").then(({ collection }) =>
    collection(firestore, "users", uid, "internships", internshipId, "skills"));

export async function listSkillsPage(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  cursor: QueryDocumentSnapshot | null,
  includeArchived = false
): Promise<SkillPage> {
  const sdk = await import("firebase/firestore");
  const constraints: QueryConstraint[] = [sdk.orderBy("name", "asc"), sdk.limit(50)];
  if (cursor) constraints.push(sdk.startAfter(cursor));
  const result: QuerySnapshot = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "skills"),
    ...constraints
  ));
  const items = result.docs.map(parseSkillRecord).filter((skill) => includeArchived || !skill.archived);
  return { items, nextCursor: result.docs.length === 50 ? result.docs[result.docs.length - 1]! : null };
}

export async function listAllSkills(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  includeArchived = false
): Promise<SkillRecord[]> {
  const skills: SkillRecord[] = [];
  let cursor: QueryDocumentSnapshot | null = null;
  do {
    const page = await listSkillsPage(firestore, uid, internshipId, cursor, includeArchived);
    skills.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return skills;
}

export async function getSkillOverviewSummary(
  firestore: Firestore,
  uid: string,
  internshipId: string
): Promise<SkillOverviewSummary> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.collection(firestore, "users", uid, "internships", internshipId, "skills");
  const active = sdk.where("archived", "==", false);
  const count = async (...filters: QueryConstraint[]) =>
    (await sdk.getCountFromServer(sdk.query(reference, ...filters))).data().count;
  const [total, activelyLearning, withEvidence] = await Promise.all([
    count(active),
    count(active, sdk.where("status", "in", ["learning", "practising"])),
    count(active, sdk.where("evidenceCount", ">", 0))
  ]);
  return { total, activelyLearning, withEvidence };
}

export async function getLearningActivityCount(
  firestore: Firestore,
  uid: string,
  internshipId: string
): Promise<number> {
  const sdk = await import("firebase/firestore");
  const result = await sdk.getCountFromServer(sdk.collection(
    firestore, "users", uid, "internships", internshipId, "learningActivities"
  ));
  return result.data().count;
}

export async function createSkill(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: SkillInput
): Promise<string> {
  validateSkillInput(input);
  const sdk = await import("firebase/firestore");
  const skillRef = sdk.doc(await skillCollection(firestore, uid, internshipId));
  const assessmentRef = sdk.doc(sdk.collection(skillRef, "assessments"));
  const batch = sdk.writeBatch(firestore);
  batch.set(skillRef, {
    name: input.name.trim(),
    category: input.category.trim(),
    description: input.description.trim(),
    startingLevel: input.startingLevel,
    currentLevel: input.currentLevel,
    targetLevel: input.targetLevel,
    lastAssessedDate: input.assessmentDate,
    lastPractisedDate: null,
    status: input.status,
    archived: false,
    evidenceCount: 0,
    revision: 1,
    schemaVersion: 1,
    createdAt: sdk.serverTimestamp(),
    updatedAt: sdk.serverTimestamp()
  });
  batch.set(assessmentRef, {
    previousLevel: input.startingLevel,
    currentLevel: input.currentLevel,
    targetLevel: input.targetLevel,
    assessedDate: input.assessmentDate,
    reason: input.assessmentReason.trim(),
    confidence: 3,
    evidenceIds: [],
    schemaVersion: 1,
    createdAt: sdk.serverTimestamp()
  });
  await batch.commit();
  return skillRef.id;
}

export async function updateSkill(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  skill: SkillRecord
): Promise<void> {
  validateSkillRecord(skill);
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "skills", skill.id);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists() || snapshot.data().revision !== skill.revision) {
      throw new Error("This skill changed elsewhere. Reload it before saving.");
    }
    transaction.update(reference, {
      ...skillFields(skill),
      revision: skill.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function setSkillArchived(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  skill: SkillRecord,
  archived: boolean
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "skills", skill.id);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists() || snapshot.data().revision !== skill.revision) {
      throw new Error("This skill changed elsewhere. Reload it before saving.");
    }
    transaction.update(reference, {
      archived,
      revision: skill.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function recordSkillAssessment(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  skill: SkillRecord,
  input: SkillAssessmentInput
): Promise<void> {
  validateAssessmentInput(input);
  const sdk = await import("firebase/firestore");
  const skillRef = sdk.doc(firestore, "users", uid, "internships", internshipId, "skills", skill.id);
  const assessmentRef = sdk.doc(sdk.collection(skillRef, "assessments"));
  const evidenceRefs = [...new Set(input.evidenceIds)].map((evidenceId) =>
    sdk.doc(skillRef, "evidence", evidenceId));
  await sdk.runTransaction(firestore, async (transaction) => {
    const [snapshot, evidenceSnapshots] = await Promise.all([
      transaction.get(skillRef),
      Promise.all(evidenceRefs.map((reference) => transaction.get(reference)))
    ]);
    if (!snapshot.exists()) throw new Error("This skill is no longer available.");
    if (evidenceSnapshots.some((evidence) => !evidence.exists())) {
      throw new Error("Choose supporting evidence already linked to this skill.");
    }
    const liveData = snapshot.data();
    if (!isPositiveInteger(liveData.revision)) {
      throw new Error("This skill revision is invalid. Reload before saving.");
    }
    const previousLevel = isLevel(liveData.currentLevel) ? liveData.currentLevel : skill.currentLevel;
    transaction.update(skillRef, {
      currentLevel: input.currentLevel,
      targetLevel: input.targetLevel,
      lastAssessedDate: input.assessedDate,
      revision: liveData.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
    transaction.set(assessmentRef, {
      previousLevel,
      currentLevel: input.currentLevel,
      targetLevel: input.targetLevel,
      assessedDate: input.assessedDate,
      reason: input.reason.trim(),
      confidence: input.confidence,
      evidenceIds: [...new Set(input.evidenceIds)],
      schemaVersion: 1,
      createdAt: sdk.serverTimestamp()
    });
  });
}

export async function listSkillAssessmentsPage(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  skillId: string,
  cursor: QueryDocumentSnapshot | null
): Promise<SkillAssessmentPage> {
  const sdk = await import("firebase/firestore");
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "skills", skillId, "assessments"),
    sdk.orderBy("assessedDate", "desc"),
    ...(cursor ? [sdk.startAfter(cursor)] : []),
    sdk.limit(25)
  ));
  return {
    items: result.docs.map((snapshot) => parseAssessment(snapshot.id, snapshot.data())),
    nextCursor: result.docs.length === 25 ? result.docs[result.docs.length - 1] ?? null : null
  };
}

export async function createLearningActivity(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: LearningActivityInput
): Promise<string> {
  validateLearningActivity(input);
  const sdk = await import("firebase/firestore");
  const activityRef = sdk.doc(sdk.collection(
    firestore, "users", uid, "internships", internshipId, "learningActivities"
  ));
  const skillRefs = input.skillIds.map((id) =>
    sdk.doc(firestore, "users", uid, "internships", internshipId, "skills", id));
  const taskRefs = input.linkedTaskIds.map((id) =>
    sdk.doc(firestore, "users", uid, "internships", internshipId, "tasks", id));
  const journalRefs = input.linkedJournalDates.map((date) =>
    sdk.doc(firestore, "users", uid, "internships", internshipId, "dailyLogs", date));
  const [taskSnapshots, journalSnapshots] = await Promise.all([
    Promise.all(taskRefs.map((reference) => sdk.getDoc(reference))),
    Promise.all(journalRefs.map((reference) => sdk.getDoc(reference)))
  ]);
  if (taskSnapshots.some((snapshot) => !snapshot.exists() || snapshot.data().deletedAt != null)) {
    throw new Error("Choose existing, active tasks for this learning activity.");
  }
  if (journalSnapshots.some((snapshot) => !snapshot.exists() || snapshot.data().deletedAt != null)) {
    throw new Error("Choose existing journal entries for this learning activity.");
  }
  const pathRef = input.learningPathId
    ? sdk.doc(firestore, "users", uid, "internships", internshipId, "learningPaths", input.learningPathId)
    : null;
  await sdk.runTransaction(firestore, async (transaction) => {
    const [skillSnapshots, pathSnapshot] = await Promise.all([
      Promise.all(skillRefs.map((reference) => transaction.get(reference))),
      pathRef ? transaction.get(pathRef) : Promise.resolve(null)
    ]);
    if (skillSnapshots.some((snapshot) => !snapshot.exists() || snapshot.data().archived === true)) {
      throw new Error("Choose existing, active skills for this learning activity.");
    }
    if (pathRef && !pathSnapshot?.exists()) throw new Error("Choose an existing learning path.");
    transaction.set(activityRef, {
      ...activityFields(input),
      revision: 1,
      schemaVersion: 1,
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    });
    skillSnapshots.forEach((snapshot, index) => {
      const data = snapshot.data()!;
      transaction.update(skillRefs[index]!, {
        lastPractisedDate: input.activityDate,
        revision: Number(data.revision) + 1,
        updatedAt: sdk.serverTimestamp()
      });
    });
  });
  return activityRef.id;
}

export async function updateLearningActivity(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  activity: LearningActivity
): Promise<void> {
  validateLearningActivity(activity);
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "learningActivities", activity.id);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists() || snapshot.data().revision !== activity.revision) {
      throw new Error("This learning activity changed elsewhere. Reload it before saving.");
    }
    transaction.update(reference, {
      ...activityFields(activity),
      revision: activity.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function deleteLearningActivity(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  activity: LearningActivity
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const activityRef = sdk.doc(firestore, "users", uid, "internships", internshipId, "learningActivities", activity.id);
  const currentSnapshot = await sdk.getDoc(activityRef);
  if (!currentSnapshot.exists()) throw new Error("This learning activity is no longer available.");
  const current = parseLearningActivityData(currentSnapshot.id, currentSnapshot.data());
  if (current.revision !== activity.revision) {
    throw new Error("This learning activity changed elsewhere. Reload it before deleting.");
  }

  const skillRefs = current.skillIds.map((skillId) =>
    sdk.doc(firestore, "users", uid, "internships", internshipId, "skills", skillId));
  const skillSnapshots = await Promise.all(skillRefs.map((reference) => sdk.getDoc(reference)));
  const revisions = new Map<string, number>();
  skillSnapshots.forEach((snapshot, index) => {
    if (!snapshot.exists()) return;
    const revision = snapshot.data().revision;
    if (!isPositiveInteger(revision)) throw new Error("A linked skill revision is invalid. Reload before deleting.");
    revisions.set(current.skillIds[index]!, revision);
  });

  const latestDates = await Promise.all(current.skillIds.map(async (skillId) => {
    const result = await sdk.getDocs(sdk.query(
      sdk.collection(firestore, "users", uid, "internships", internshipId, "learningActivities"),
      sdk.where("skillIds", "array-contains", skillId),
      sdk.orderBy("activityDate", "desc"),
      sdk.limit(2)
    ));
    const remaining = result.docs
      .filter((document) => document.id !== current.id)
      .map(parseLearningActivity)[0];
    return remaining?.activityDate ?? null;
  }));

  await sdk.runTransaction(firestore, async (transaction) => {
    const [activitySnapshot, skills] = await Promise.all([
      transaction.get(activityRef),
      Promise.all(skillRefs.map((reference) => transaction.get(reference)))
    ]);
    if (!activitySnapshot.exists() || activitySnapshot.data().revision !== current.revision) {
      throw new Error("This learning activity changed elsewhere. Reload it before deleting.");
    }
    skills.forEach((snapshot, index) => {
      const skillId = current.skillIds[index]!;
      const expectedRevision = revisions.get(skillId);
      if (expectedRevision === undefined ? snapshot.exists() : !snapshot.exists() || snapshot.data().revision !== expectedRevision) {
        throw new Error("A linked skill changed elsewhere. Reload before deleting this activity.");
      }
    });
    transaction.delete(activityRef);
    skills.forEach((snapshot, index) => {
      if (!snapshot.exists()) return;
      const skillId = current.skillIds[index]!;
      const currentLastPractised = snapshot.data().lastPractisedDate;
      let lastPractisedDate = latestDates[index] ?? null;
      if (currentLastPractised && currentLastPractised !== current.activityDate
        && (!lastPractisedDate || currentLastPractised > lastPractisedDate)) {
        lastPractisedDate = currentLastPractised;
      }
      transaction.update(skillRefs[index]!, {
        lastPractisedDate,
        revision: revisions.get(skillId)! + 1,
        updatedAt: sdk.serverTimestamp()
      });
    });
  });
}

export async function listLearningActivitiesPage(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  cursor: QueryDocumentSnapshot | null,
  range?: { start: string; end: string }
): Promise<LearningActivityPage> {
  if (range && (!isDate(range.start) || !isDate(range.end) || range.start > range.end)) {
    throw new Error("Choose a valid learning activity date range.");
  }
  const sdk = await import("firebase/firestore");
  const constraints: QueryConstraint[] = [];
  if (range) {
    constraints.push(sdk.where("activityDate", ">=", range.start));
    constraints.push(sdk.where("activityDate", "<=", range.end));
  }
  constraints.push(sdk.orderBy("activityDate", "desc"), sdk.limit(25));
  if (cursor) constraints.push(sdk.startAfter(cursor));
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "learningActivities"),
    ...constraints
  ));
  return {
    items: result.docs.map(parseLearningActivity),
    nextCursor: result.docs.length === 25 ? result.docs[result.docs.length - 1]! : null
  };
}

export async function listLearningActivitiesInRange(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  startDate: string,
  endDate: string
): Promise<LearningActivity[]> {
  if (!isDate(startDate) || !isDate(endDate) || startDate > endDate) {
    throw new Error("Choose a valid learning activity date range.");
  }
  const sdk = await import("firebase/firestore");
  const reference = sdk.collection(firestore, "users", uid, "internships", internshipId, "learningActivities");
  const activities: LearningActivity[] = [];
  let cursor: QueryDocumentSnapshot | null = null;
  while (true) {
    const result: QuerySnapshot = await sdk.getDocs(sdk.query(
      reference,
      sdk.where("activityDate", ">=", startDate),
      sdk.where("activityDate", "<=", endDate),
      sdk.orderBy("activityDate", "desc"),
      ...(cursor ? [sdk.startAfter(cursor)] : []),
      sdk.limit(100)
    ));
    activities.push(...result.docs.map(parseLearningActivity));
    if (result.docs.length < 100) return activities;
    cursor = result.docs[result.docs.length - 1] ?? null;
  }
}

export async function createSkillEvidence(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  skillId: string,
  evidence: Omit<SkillEvidence, "id">,
  attachment?: File
): Promise<void> {
  validateEvidence(evidence, attachment);
  const sdk = await import("firebase/firestore");
  await validateEvidenceSource(sdk, firestore, uid, internshipId, evidence);
  const parent = sdk.doc(firestore, "users", uid, "internships", internshipId, "skills", skillId);
  const reference = sdk.doc(sdk.collection(parent, "evidence"));
  let uploadedFile: StorageReference | null = null;
  let storagePath = "";
  if (attachment) {
    const client = await getFirebaseClient();
    if (!client) throw new Error("Your session is no longer available.");
    const [storage, storageSdk] = await Promise.all([client.getStorage(), import("firebase/storage")]);
    const extensionByType: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "application/pdf": "pdf",
      "text/plain": "txt",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx"
    };
    const objectName = `${reference.id}.${extensionByType[attachment.type]}`;
    storagePath = `users/${uid}/internships/${internshipId}/skillEvidence/${skillId}/${objectName}`;
    uploadedFile = storageSdk.ref(storage, storagePath);
    await storageSdk.uploadBytes(uploadedFile, attachment, { contentType: attachment.type });
  }
  try {
    await sdk.runTransaction(firestore, async (transaction) => {
      const skill = await transaction.get(parent);
      if (!skill.exists() || skill.data().archived === true) throw new Error("This skill is no longer available.");
      const data = skill.data();
      if (!isPositiveInteger(data.revision)) throw new Error("This skill revision is invalid. Reload before saving.");
      transaction.set(reference, {
        ...evidenceFields({
          ...evidence,
          storagePath,
          fileName: attachment?.name ?? ""
        }),
        schemaVersion: 1,
        createdAt: sdk.serverTimestamp()
      });
      transaction.update(parent, {
        evidenceCount: (Number.isInteger(data.evidenceCount) ? Number(data.evidenceCount) : 0) + 1,
        revision: data.revision + 1,
        updatedAt: sdk.serverTimestamp()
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

export async function deleteSkillEvidence(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  skillId: string,
  evidenceId: string
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const skillRef = sdk.doc(firestore, "users", uid, "internships", internshipId, "skills", skillId);
  const evidenceRef = sdk.doc(skillRef, "evidence", evidenceId);
  let storagePath = "";
  await sdk.runTransaction(firestore, async (transaction) => {
    const [skillSnapshot, evidenceSnapshot] = await Promise.all([
      transaction.get(skillRef),
      transaction.get(evidenceRef)
    ]);
    if (!skillSnapshot.exists() || !evidenceSnapshot.exists()) {
      throw new Error("This evidence record is no longer available.");
    }
    const evidence = parseEvidence(evidenceSnapshot.id, evidenceSnapshot.data());
    storagePath = evidence.storagePath ?? "";
    const skill = skillSnapshot.data();
    if (!isPositiveInteger(skill.revision)) throw new Error("This skill revision is invalid. Reload before removing evidence.");
    transaction.delete(evidenceRef);
    transaction.update(skillRef, {
      evidenceCount: Math.max(0, (Number.isInteger(skill.evidenceCount) ? Number(skill.evidenceCount) : 0) - 1),
      revision: skill.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });

  if (storagePath) {
    const client = await getFirebaseClient();
    if (!client) throw new Error("The evidence link was removed, but its private attachment could not be cleaned up because your session ended.");
    const [storage, storageSdk] = await Promise.all([client.getStorage(), import("firebase/storage")]);
    try {
      await storageSdk.deleteObject(storageSdk.ref(storage, storagePath));
    } catch (reason) {
      throw new AggregateError(
        [reason],
        "The evidence link was removed, but its private attachment could not be deleted. Retry cleanup or contact support."
      );
    }
  }
}

export async function listSkillEvidencePage(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  skillId: string,
  cursor: QueryDocumentSnapshot | null
): Promise<SkillEvidencePage> {
  const sdk = await import("firebase/firestore");
  const constraints: QueryConstraint[] = [
    sdk.orderBy("date", "desc"),
    sdk.limit(51)
  ];
  if (cursor) constraints.splice(1, 0, sdk.startAfter(cursor));
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "skills", skillId, "evidence"),
    ...constraints
  ));
  const hasMore = result.docs.length > 50;
  const pageDocs = result.docs.slice(0, 50);
  return {
    items: pageDocs.map((snapshot) => parseEvidence(snapshot.id, snapshot.data())),
    nextCursor: hasMore ? pageDocs[pageDocs.length - 1] ?? null : null
  };
}

export async function getSkillEvidenceBlob(storagePath: string): Promise<Blob> {
  if (!storagePath.startsWith("users/") || storagePath.length > 512) {
    throw new Error("This evidence attachment has an invalid storage path.");
  }
  const client = await getFirebaseClient();
  if (!client) throw new Error("Your session is no longer available.");
  const [storage, storageSdk] = await Promise.all([client.getStorage(), import("firebase/storage")]);
  return storageSdk.getBlob(storageSdk.ref(storage, storagePath));
}

export async function createLearningPath(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: LearningPathInput
): Promise<void> {
  validateLearningPath(input);
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(sdk.collection(
    firestore, "users", uid, "internships", internshipId, "learningPaths"
  ));
  const skillRefs = input.skillIds.map((id) =>
    sdk.doc(firestore, "users", uid, "internships", internshipId, "skills", id));
  await sdk.runTransaction(firestore, async (transaction) => {
    const skills = await Promise.all(skillRefs.map((skillRef) => transaction.get(skillRef)));
    if (skills.some((skill) => !skill.exists() || skill.data().archived === true)) {
      throw new Error("Learning paths can only include existing, active skills.");
    }
    transaction.set(reference, {
      ...learningPathFields(input),
      revision: 1,
      schemaVersion: 1,
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function listLearningPaths(
  firestore: Firestore,
  uid: string,
  internshipId: string
): Promise<LearningPath[]> {
  const sdk = await import("firebase/firestore");
  const paths: LearningPath[] = [];
  let cursor: QueryDocumentSnapshot | null = null;
  do {
    const result: QuerySnapshot = await sdk.getDocs(sdk.query(
      sdk.collection(firestore, "users", uid, "internships", internshipId, "learningPaths"),
      sdk.orderBy("updatedAt", "desc"),
      ...(cursor ? [sdk.startAfter(cursor)] : []),
      sdk.limit(50)
    ));
    paths.push(...result.docs.map((snapshot) => parseLearningPath(snapshot.id, snapshot.data())));
    cursor = result.docs.length === 50 ? result.docs[result.docs.length - 1]! : null;
  } while (cursor);
  return paths;
}

export async function updateLearningPath(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  path: LearningPath
): Promise<void> {
  validateLearningPath(path);
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "learningPaths", path.id);
  const skillRefs = path.skillIds.map((id) =>
    sdk.doc(firestore, "users", uid, "internships", internshipId, "skills", id));
  await sdk.runTransaction(firestore, async (transaction) => {
    const [snapshot, skills] = await Promise.all([
      transaction.get(reference),
      Promise.all(skillRefs.map((skillRef) => transaction.get(skillRef)))
    ]);
    if (!snapshot.exists() || snapshot.data().revision !== path.revision) {
      throw new Error("This learning path changed elsewhere. Reload it before saving.");
    }
    if (skills.some((skill) => !skill.exists() || skill.data().archived === true)) {
      throw new Error("Learning paths can only include existing, active skills.");
    }
    transaction.update(reference, {
      ...learningPathFields(path),
      revision: path.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

function parseSkillRecord(document: QueryDocumentSnapshot): SkillRecord {
  const data = document.data();
  if (
    typeof data.name !== "string" || !data.name.trim() || data.name.length > 100
    || !isLevel(data.startingLevel) || !isLevel(data.currentLevel) || !isLevel(data.targetLevel)
    || (data.lastAssessedDate !== null && !isDate(data.lastAssessedDate))
    || (data.category !== undefined && (typeof data.category !== "string" || !data.category.trim() || data.category.length > 80))
    || (data.description !== undefined && (typeof data.description !== "string" || data.description.length > 1000))
    || (data.status !== undefined && !isLearningStatus(data.status))
    || (data.lastPractisedDate !== undefined && data.lastPractisedDate !== null && !isDate(data.lastPractisedDate))
    || (data.archived !== undefined && typeof data.archived !== "boolean")
    || (data.evidenceCount !== undefined && (!Number.isInteger(data.evidenceCount) || data.evidenceCount < 0))
    || !isPositiveInteger(data.revision) || data.schemaVersion !== 1
  ) throw new Error("A skill record has invalid data and could not be displayed.");
  return {
    id: document.id,
    name: data.name,
    category: typeof data.category === "string" ? data.category : "Technical",
    description: typeof data.description === "string" ? data.description : "",
    startingLevel: data.startingLevel,
    currentLevel: data.currentLevel,
    targetLevel: data.targetLevel,
    lastAssessedDate: data.lastAssessedDate,
    status: isLearningStatus(data.status) ? data.status : data.currentLevel > 0 ? "learning" : "not_started",
    lastPractisedDate: typeof data.lastPractisedDate === "string" ? data.lastPractisedDate : null,
    archived: data.archived === true,
    evidenceCount: Number.isInteger(data.evidenceCount) ? data.evidenceCount : 0,
    revision: data.revision
  };
}

function parseAssessment(id: string, data: Record<string, unknown>): SkillAssessment {
  if (
    !isLevel(data.previousLevel) || !isLevel(data.currentLevel) || !isLevel(data.targetLevel)
    || !isDate(data.assessedDate) || typeof data.reason !== "string" || !data.reason.trim()
    || !Number.isInteger(data.confidence) || Number(data.confidence) < 1 || Number(data.confidence) > 5
    || !isStringList(data.evidenceIds, 20, 128)
    || !isTimestamp(data.createdAt) || data.schemaVersion !== 1
  ) throw new Error("A skill assessment has invalid data and could not be displayed.");
  return {
    id,
    previousLevel: data.previousLevel,
    currentLevel: data.currentLevel,
    targetLevel: data.targetLevel,
    assessedDate: data.assessedDate,
    reason: data.reason,
    confidence: Number(data.confidence),
    evidenceIds: data.evidenceIds,
    createdAt: data.createdAt.toMillis()
  };
}

function parseLearningActivity(document: QueryDocumentSnapshot): LearningActivity {
  return parseLearningActivityData(document.id, document.data());
}

function parseLearningActivityData(id: string, data: DocumentData): LearningActivity {
  const activity = {
    id,
    title: data.title,
    description: data.description,
    skillIds: data.skillIds,
    learningPathId: data.learningPathId,
    activityType: data.activityType,
    customType: data.customType,
    activityDate: data.activityDate,
    durationMinutes: data.durationMinutes,
    resourceUrl: data.resourceUrl,
    keyTakeaways: data.keyTakeaways,
    practicalApplication: data.practicalApplication,
    linkedTaskIds: data.linkedTaskIds,
    linkedJournalDates: data.linkedJournalDates,
    revision: data.revision
  };
  validateLearningActivity(activity);
  return activity as LearningActivity;
}

function parseEvidence(id: string, data: Record<string, unknown>): SkillEvidence {
  const evidence = {
    sourceType: data.sourceType,
    sourceId: data.sourceId,
    title: data.title,
    date: data.date,
    description: data.description,
    resourceUrl: data.resourceUrl,
    storagePath: data.storagePath,
    fileName: data.fileName
  };
  validateEvidence(evidence);
  if (data.schemaVersion !== 1) throw new Error("Skill evidence has an unsupported schema.");
  return { id, ...evidence } as SkillEvidence;
}

function parseLearningPath(id: string, data: Record<string, unknown>): LearningPath {
  if (
    typeof data.title !== "string" || typeof data.description !== "string"
    || (data.targetDate !== null && !isDate(data.targetDate))
    || !isStringList(data.skillIds, 8, 128)
    || !isStringList(data.objectives, 20, 300)
    || !isStringList(data.resources, 20, 500)
    || !Array.isArray(data.milestones) || !data.milestones.every(isMilestone)
    || typeof data.completionCriteria !== "string"
    || !isLearningPathStatus(data.status)
    || !isPositiveInteger(data.revision)
    || data.schemaVersion !== 1
  ) throw new Error("A learning path has invalid data and could not be displayed.");
  const path: LearningPath = {
    id,
    title: data.title,
    description: data.description,
    targetDate: data.targetDate,
    skillIds: data.skillIds,
    objectives: data.objectives,
    resources: data.resources,
    milestones: data.milestones,
    completionCriteria: data.completionCriteria,
    status: data.status,
    revision: data.revision
  };
  validateLearningPath(path);
  return path;
}

function validateSkillInput(input: SkillInput): void {
  if (
    !input.name.trim() || input.name.length > 100 || !input.category.trim() || input.category.length > 80
    || input.description.length > 1000 || !isLevel(input.startingLevel) || !isLevel(input.currentLevel)
    || !isLevel(input.targetLevel) || !isLearningStatus(input.status) || !isDate(input.assessmentDate)
    || input.assessmentReason.trim().length < 3 || input.assessmentReason.length > 1000
  ) throw new Error("Check the skill details and add a short reason for the initial self-assessment.");
}

function validateSkillRecord(skill: SkillRecord): void {
  if (
    !skill.name.trim() || skill.name.length > 100 || !skill.category.trim() || skill.category.length > 80
    || skill.description.length > 1000 || !isLevel(skill.startingLevel) || !isLevel(skill.currentLevel)
    || !isLevel(skill.targetLevel) || !isLearningStatus(skill.status)
    || (skill.lastPractisedDate !== null && !isDate(skill.lastPractisedDate))
    || !Number.isInteger(skill.evidenceCount) || skill.evidenceCount < 0
    || !isPositiveInteger(skill.revision)
  ) throw new Error("Check the skill details and proficiency levels.");
}

function validateAssessmentInput(input: SkillAssessmentInput): void {
  if (
    !isLevel(input.currentLevel) || !isLevel(input.targetLevel) || !isDate(input.assessedDate)
    || input.reason.trim().length < 3 || input.reason.length > 1000
    || !Number.isInteger(input.confidence) || input.confidence < 1 || input.confidence > 5
    || !isStringList(input.evidenceIds, 8, 128)
  ) throw new Error("Choose proficiency levels, a valid date, confidence, and a short reason.");
}

function validateLearningActivity(input: LearningActivityInput | LearningActivity): void {
  if (
    typeof input.title !== "string" || !input.title.trim() || input.title.length > 160
    || typeof input.description !== "string" || input.description.length > 2000
    || !Array.isArray(input.skillIds) || input.skillIds.length < 1 || input.skillIds.length > 8
    || !input.skillIds.every((id) => typeof id === "string" && id.length > 0 && id.length <= 128)
    || new Set(input.skillIds).size !== input.skillIds.length
    || !isLearningActivityType(input.activityType)
    || typeof input.customType !== "string" || input.customType.length > 80
    || typeof input.learningPathId !== "string" || input.learningPathId.length > 128
    || (input.activityType === "custom" && !input.customType.trim())
    || !isDate(input.activityDate)
    || !Number.isInteger(input.durationMinutes) || input.durationMinutes < 0 || input.durationMinutes > 1440
    || typeof input.resourceUrl !== "string" || !isOptionalHttpsUrl(input.resourceUrl)
    || typeof input.keyTakeaways !== "string" || input.keyTakeaways.length > 3000
    || typeof input.practicalApplication !== "string" || input.practicalApplication.length > 3000
    || !isStringList(input.linkedTaskIds, 20, 128)
    || !isStringList(input.linkedJournalDates, 20, 10)
    || !isPositiveInteger("revision" in input ? input.revision : 1)
  ) throw new Error("Check the learning activity fields and linked records.");
}

function validateEvidence(evidence: Omit<SkillEvidence, "id"> | Record<string, unknown>, attachment?: File): void {
  const storagePath = typeof evidence.storagePath === "string" ? evidence.storagePath : "";
  const fileName = typeof evidence.fileName === "string" ? evidence.fileName : "";
  if (
    !isEvidenceType(evidence.sourceType)
    || typeof evidence.sourceId !== "string" || evidence.sourceId.length > 128
    || typeof evidence.title !== "string" || !evidence.title.trim() || evidence.title.length > 160
    || !isDate(evidence.date)
    || typeof evidence.description !== "string" || evidence.description.length > 2000
    || typeof evidence.resourceUrl !== "string" || !isOptionalHttpsUrl(evidence.resourceUrl)
    || storagePath.length > 512 || fileName.length > 255
    || Boolean(storagePath) !== Boolean(fileName)
    || (attachment !== undefined && (
      !isAllowedEvidenceFile(attachment) || attachment.size > 10 * 1024 * 1024 || attachment.name.length > 255
    ))
    || (["task", "journal", "project", "goal", "deliverable", "feedback"].includes(String(evidence.sourceType))
      && !evidence.sourceId.trim())
    || ((evidence.sourceType === "link" || evidence.sourceType === "certificate")
      && !evidence.sourceId.trim() && !evidence.resourceUrl.trim() && !storagePath.trim() && !attachment)
  ) throw new Error("Check the evidence title, date, and original record, HTTPS link, or attachment.");
}

async function validateEvidenceSource(
  sdk: typeof import("firebase/firestore"),
  firestore: Firestore,
  uid: string,
  internshipId: string,
  evidence: Omit<SkillEvidence, "id">
): Promise<void> {
  const sourceCollections: Partial<Record<SkillEvidence["sourceType"], string>> = {
    task: "tasks",
    journal: "dailyLogs",
    project: "projects",
    goal: "goals",
    deliverable: "deliverables",
    feedback: "feedback"
  };
  const collection = sourceCollections[evidence.sourceType];
  if (!collection) return;
  const sourceId = evidence.sourceId.trim();
  if (!sourceId) throw new Error("Choose a source record from this internship.");
  const sourceRef = sdk.doc(
    firestore,
    "users", uid, "internships", internshipId, collection, sourceId
  );
  const source = await sdk.getDoc(sourceRef);
  if (!source.exists()) {
    throw new Error("That source record was not found in this internship. Choose an existing record or link a URL instead.");
  }
  const sourceData = source.data();
  if (sourceData.deletedAt != null || sourceData.archived === true || sourceData.archivedAt != null) {
    throw new Error("That source record is archived or deleted. Choose an existing active record.");
  }
  if (collection === "tasks" && (sourceData.status === "cancelled" || sourceData.status === "archived")) {
    throw new Error("That task is cancelled or archived. Choose an existing active or completed task.");
  }
  if ((collection === "projects" || collection === "deliverables") && sourceData.status === "archived") {
    throw new Error("That source record is archived. Choose an existing active record.");
  }
}

function validateLearningPath(path: LearningPathInput | LearningPath): void {
  if (
    !path.title.trim() || path.title.length > 160 || path.description.length > 2000
    || (path.targetDate !== null && !isDate(path.targetDate))
    || !isStringList(path.skillIds, 8, 128)
    || !isStringList(path.objectives, 20, 300)
    || !isStringList(path.resources, 20, 500)
    || path.milestones.length > 30 || !path.milestones.every(isMilestone)
    || path.completionCriteria.length > 1000
    || !["active", "completed", "paused", "archived"].includes(path.status)
    || ("revision" in path && !isPositiveInteger(path.revision))
  ) throw new Error("Check the learning path details and milestones.");
}

function isMilestone(value: unknown): value is LearningMilestone {
  if (!value || typeof value !== "object") return false;
  const milestone = value as LearningMilestone;
  return typeof milestone.title === "string" && Boolean(milestone.title.trim())
    && milestone.title.length <= 120
    && (milestone.targetDate === null || isDate(milestone.targetDate))
    && ["upcoming", "inProgress", "blocked", "completed"].includes(milestone.status);
}

function skillFields(skill: SkillRecord) {
  return {
    name: skill.name.trim(),
    category: skill.category.trim(),
    description: skill.description.trim(),
    startingLevel: skill.startingLevel,
    currentLevel: skill.currentLevel,
    targetLevel: skill.targetLevel,
    lastAssessedDate: skill.lastAssessedDate,
    lastPractisedDate: skill.lastPractisedDate,
    status: skill.status,
    archived: skill.archived,
    evidenceCount: skill.evidenceCount
  };
}

function activityFields(activity: LearningActivityInput) {
  return {
    title: activity.title.trim(),
    description: activity.description.trim(),
    skillIds: [...new Set(activity.skillIds)],
    learningPathId: activity.learningPathId,
    activityType: activity.activityType,
    customType: activity.customType.trim(),
    activityDate: activity.activityDate,
    durationMinutes: activity.durationMinutes,
    resourceUrl: activity.resourceUrl.trim(),
    keyTakeaways: activity.keyTakeaways.trim(),
    practicalApplication: activity.practicalApplication.trim(),
    linkedTaskIds: [...new Set(activity.linkedTaskIds)],
    linkedJournalDates: [...new Set(activity.linkedJournalDates)]
  };
}

function evidenceFields(evidence: Omit<SkillEvidence, "id">) {
  return {
    sourceType: evidence.sourceType,
    sourceId: evidence.sourceId.trim(),
    title: evidence.title.trim(),
    date: evidence.date,
    description: evidence.description.trim(),
    resourceUrl: evidence.resourceUrl.trim(),
    storagePath: evidence.storagePath ?? "",
    fileName: evidence.fileName ?? ""
  };
}

function learningPathFields(path: LearningPathInput | LearningPath) {
  return {
    title: path.title.trim(),
    description: path.description.trim(),
    targetDate: path.targetDate,
    skillIds: [...new Set(path.skillIds)],
    objectives: path.objectives.map((item) => item.trim()).filter(Boolean),
    resources: path.resources.map((item) => item.trim()).filter(Boolean),
    milestones: path.milestones.map((milestone) => ({ ...milestone, title: milestone.title.trim() })),
    completionCriteria: path.completionCriteria.trim(),
    status: path.status
  };
}

function isLearningActivityType(value: unknown): value is LearningActivityType {
  return ["course", "tutorial", "documentation", "reading", "workshop", "training", "exercise", "research", "mentoring", "custom"].includes(String(value));
}

function isEvidenceType(value: unknown): value is SkillEvidence["sourceType"] {
  return ["task", "journal", "project", "goal", "deliverable", "feedback", "certificate", "link"].includes(String(value));
}

function isLearningStatus(value: unknown): value is LearningStatus {
  return ["not_started", "learning", "practising", "demonstrated", "paused"].includes(String(value));
}

function isLearningPathStatus(value: unknown): value is LearningPath["status"] {
  return value === "active" || value === "completed" || value === "paused" || value === "archived";
}

function isLevel(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 5;
}

function isPositiveInteger(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 1;
}

function isStringList(value: unknown, maxItems: number, maxLength: number): value is string[] {
  return Array.isArray(value) && value.length <= maxItems
    && value.every((item) => typeof item === "string" && item.length <= maxLength);
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function isOptionalHttpsUrl(value: string): boolean {
  if (!value) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function isAllowedEvidenceFile(file: File): boolean {
  return [
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
    "text/plain",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ].includes(file.type);
}

function isTimestamp(value: unknown): value is { toMillis(): number } {
  return Boolean(value && typeof value === "object" && "toMillis" in value
    && typeof (value as { toMillis?: unknown }).toMillis === "function");
}
