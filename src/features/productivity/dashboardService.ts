import type { Firestore, QueryDocumentSnapshot } from "firebase/firestore";

export interface DashboardSkill {
  id: string;
  name: string;
  startingLevel: number;
  currentLevel: number;
  targetLevel: number;
  lastAssessedDate: string | null;
  revision: number;
}

export interface DashboardGoal {
  id: string;
  title: string;
  description: string;
  targetDate: string | null;
  status: "active" | "completed" | "archived";
  milestones: Array<{ title: string; targetDate: string | null; completed: boolean }>;
  revision: number;
}

export interface WeeklyReview {
  weekStart: string;
  accomplishments: string;
  learning: string;
  challenges: string;
  improveNextWeek: string;
  linkedJournalDates: string[];
  linkedGoalIds: string[];
  linkedSkillIds: string[];
  revision: number;
}

export interface DailyFocus {
  businessDate: string;
  taskIds: string[];
  revision: number;
}

export type DashboardEventType = "meeting" | "report" | "evaluation" | "reminder";

export interface DashboardEvent {
  id: string;
  title: string;
  date: string;
  type: DashboardEventType;
  revision: number;
}

export interface SupervisorFeedback {
  id: string;
  date: string;
  from: string;
  comment: string;
}

export async function listDashboardEvents(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  startDate: string,
  endDate: string
): Promise<DashboardEvent[]> {
  validateDate(startDate);
  validateDate(endDate);
  const sdk = await import("firebase/firestore");
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "events"),
    sdk.where("date", ">=", startDate),
    sdk.where("date", "<=", endDate),
    sdk.orderBy("date", "asc"),
    sdk.limit(50)
  ));
  return result.docs.map(parseDashboardEvent);
}

export async function createDashboardEvent(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: Omit<DashboardEvent, "id" | "revision">
): Promise<void> {
  if (!input.title.trim() || input.title.length > 160 || !isDate(input.date)
    || !isDashboardEventType(input.type)) {
    throw new Error("Check the event title, date, and type.");
  }
  const sdk = await import("firebase/firestore");
  const collection = sdk.collection(firestore, "users", uid, "internships", internshipId, "events");
  await sdk.setDoc(sdk.doc(collection), {
    title: input.title.trim(),
    date: input.date,
    type: input.type,
    revision: 1,
    schemaVersion: 1,
    createdAt: sdk.serverTimestamp(),
    updatedAt: sdk.serverTimestamp()
  });
}

export async function getLatestSupervisorFeedback(
  firestore: Firestore,
  uid: string,
  internshipId: string
): Promise<SupervisorFeedback | null> {
  const sdk = await import("firebase/firestore");
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "feedback"),
    sdk.orderBy("date", "desc"),
    sdk.limit(1)
  ));
  return result.empty ? null : parseSupervisorFeedback(result.docs[0]!);
}

export async function createSupervisorFeedback(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: Omit<SupervisorFeedback, "id">
): Promise<void> {
  if (!isDate(input.date) || !input.from.trim() || input.from.length > 120
    || !input.comment.trim() || input.comment.length > 3000) {
    throw new Error("Check the feedback date, author, and comment.");
  }
  const sdk = await import("firebase/firestore");
  const collection = sdk.collection(firestore, "users", uid, "internships", internshipId, "feedback");
  await sdk.setDoc(sdk.doc(collection), {
    date: input.date,
    from: input.from.trim(),
    comment: input.comment.trim(),
    schemaVersion: 1,
    createdAt: sdk.serverTimestamp(),
    updatedAt: sdk.serverTimestamp()
  });
}

export async function createDashboardSkill(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: Omit<DashboardSkill, "id" | "revision">
): Promise<void> {
  validateSkillFields(input);
  const sdk = await import("firebase/firestore");
  const collection = sdk.collection(firestore, "users", uid, "internships", internshipId, "skills");
  const reference = sdk.doc(collection);
  await sdk.setDoc(reference, {
    ...skillFields(input),
    revision: 1,
    schemaVersion: 1,
    createdAt: sdk.serverTimestamp(),
    updatedAt: sdk.serverTimestamp()
  });
}

export async function updateDashboardSkill(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  skill: DashboardSkill
): Promise<void> {
  validateSkillFields(skill);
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

export async function createDashboardGoal(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  input: Omit<DashboardGoal, "id" | "revision">
): Promise<void> {
  validateGoalFields(input);
  const sdk = await import("firebase/firestore");
  const collection = sdk.collection(firestore, "users", uid, "internships", internshipId, "goals");
  const reference = sdk.doc(collection);
  await sdk.setDoc(reference, {
    ...goalFields(input),
    revision: 1,
    schemaVersion: 1,
    createdAt: sdk.serverTimestamp(),
    updatedAt: sdk.serverTimestamp()
  });
}

export async function updateDashboardGoal(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  goal: DashboardGoal
): Promise<void> {
  validateGoalFields(goal);
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "internships", internshipId, "goals", goal.id);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists() || snapshot.data().revision !== goal.revision) {
      throw new Error("This goal changed elsewhere. Reload it before saving.");
    }
    transaction.update(reference, {
      ...goalFields(goal),
      revision: goal.revision + 1,
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function listDashboardSkills(
  firestore: Firestore,
  uid: string,
  internshipId: string
): Promise<DashboardSkill[]> {
  const sdk = await import("firebase/firestore");
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "skills"),
    sdk.orderBy("name", "asc"),
    sdk.limit(50)
  ));
  return result.docs.map(parseSkill);
}

export async function listDashboardGoals(
  firestore: Firestore,
  uid: string,
  internshipId: string
): Promise<DashboardGoal[]> {
  const sdk = await import("firebase/firestore");
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "goals"),
    sdk.orderBy("targetDate", "asc"),
    sdk.limit(50)
  ));
  return result.docs.map(parseGoal);
}

export async function getWeeklyReview(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  weekStart: string
): Promise<WeeklyReview | null> {
  const sdk = await import("firebase/firestore");
  const snapshot = await sdk.getDoc(sdk.doc(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "weeklyReviews",
    weekStart
  ));
  return snapshot.exists() ? parseWeeklyReview(snapshot.id, snapshot.data()) : null;
}

export async function saveWeeklyReview(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  review: WeeklyReview
): Promise<void> {
  validateWeeklyReview(review);
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "weeklyReviews",
    review.weekStart
  );
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (snapshot.exists()) {
      const current = snapshot.data();
      if (!Number.isInteger(current.revision) || current.revision !== review.revision) {
        throw new Error("This weekly reflection changed elsewhere. Reload it before saving.");
      }
      transaction.update(reference, {
        ...weeklyReviewFields(review),
        revision: current.revision + 1,
        updatedAt: sdk.serverTimestamp()
      });
      return;
    }
    if (review.revision !== 0) throw new Error("This weekly reflection no longer exists. Reload before saving.");
    transaction.set(reference, {
      ...weeklyReviewFields(review),
      revision: 1,
      schemaVersion: 1,
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    });
  });
}

export async function getDailyFocus(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  businessDate: string
): Promise<DailyFocus> {
  const sdk = await import("firebase/firestore");
  const snapshot = await sdk.getDoc(sdk.doc(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "dailyFocus",
    businessDate
  ));
  if (!snapshot.exists()) return { businessDate, taskIds: [], revision: 0 };
  const data = snapshot.data();
  if (
    data.businessDate !== businessDate
    || !Array.isArray(data.taskIds)
    || !data.taskIds.every((id: unknown) => typeof id === "string" && id.length <= 128)
    || data.taskIds.length > 10
    || !Number.isInteger(data.revision)
    || data.revision < 1
    || data.schemaVersion !== 1
  ) {
    throw new Error("The daily focus plan has invalid data and could not be displayed.");
  }
  return { businessDate, taskIds: data.taskIds, revision: data.revision };
}

export async function saveDailyFocus(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  focus: DailyFocus
): Promise<void> {
  validateDate(focus.businessDate);
  if (focus.taskIds.length > 10 || new Set(focus.taskIds).size !== focus.taskIds.length
    || focus.taskIds.some((id) => !id || id.length > 128)) {
    throw new Error("Choose up to 10 unique tasks for today's focus.");
  }
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "dailyFocus",
    focus.businessDate
  );
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (snapshot.exists()) {
      const current = snapshot.data();
      if (!Number.isInteger(current.revision) || current.revision !== focus.revision) {
        throw new Error("Today's focus changed elsewhere. Reload it before saving.");
      }
      transaction.update(reference, {
        taskIds: focus.taskIds,
        revision: current.revision + 1,
        updatedAt: sdk.serverTimestamp()
      });
      return;
    }
    if (focus.revision !== 0) throw new Error("Today's focus no longer exists. Reload before saving.");
    transaction.set(reference, {
      businessDate: focus.businessDate,
      taskIds: focus.taskIds,
      revision: 1,
      schemaVersion: 1,
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    });
  });
}

function parseSkill(document: QueryDocumentSnapshot): DashboardSkill {
  const data = document.data();
  if (
    typeof data.name !== "string"
    || data.name.length < 1
    || data.name.length > 100
    || !isLevel(data.startingLevel)
    || !isLevel(data.currentLevel)
    || !isLevel(data.targetLevel)
    || (data.lastAssessedDate !== null && !isDate(data.lastAssessedDate))
    || !isRevision(data.revision)
    || data.schemaVersion !== 1
  ) throw new Error("A skill record has invalid data and could not be displayed.");
  return {
    id: document.id,
    name: data.name,
    startingLevel: data.startingLevel,
    currentLevel: data.currentLevel,
    targetLevel: data.targetLevel,
    lastAssessedDate: data.lastAssessedDate,
    revision: data.revision
  };
}

function parseDashboardEvent(document: QueryDocumentSnapshot): DashboardEvent {
  const data = document.data();
  if (
    typeof data.title !== "string"
    || !data.title.trim()
    || data.title.length > 160
    || !isDate(data.date)
    || !isDashboardEventType(data.type)
    || !isRevision(data.revision)
    || data.schemaVersion !== 1
  ) throw new Error("An upcoming event has invalid data and could not be displayed.");
  return { id: document.id, title: data.title, date: data.date, type: data.type, revision: data.revision };
}

function parseSupervisorFeedback(document: QueryDocumentSnapshot): SupervisorFeedback {
  const data = document.data();
  if (
    !isDate(data.date)
    || typeof data.from !== "string"
    || !data.from.trim()
    || data.from.length > 120
    || typeof data.comment !== "string"
    || !data.comment.trim()
    || data.comment.length > 3000
    || data.schemaVersion !== 1
  ) throw new Error("Supervisor feedback has invalid data and could not be displayed.");
  return { id: document.id, date: data.date, from: data.from, comment: data.comment };
}

function parseGoal(document: QueryDocumentSnapshot): DashboardGoal {
  const data = document.data();
  if (
    typeof data.title !== "string"
    || data.title.length < 1
    || data.title.length > 120
    || typeof data.description !== "string"
    || data.description.length > 2000
    || (data.targetDate !== null && !isDate(data.targetDate))
    || !["active", "completed", "archived"].includes(data.status)
    || !Array.isArray(data.milestones)
    || data.milestones.length > 20
    || !data.milestones.every((item: unknown) => isMilestone(item))
    || !isRevision(data.revision)
    || data.schemaVersion !== 1
  ) throw new Error("A goal record has invalid data and could not be displayed.");
  return {
    id: document.id,
    title: data.title,
    description: data.description,
    targetDate: data.targetDate,
    status: data.status,
    milestones: data.milestones,
    revision: data.revision
  };
}

function parseWeeklyReview(id: string, data: Record<string, unknown>): WeeklyReview {
  if (
    !isDate(id)
    || typeof data.accomplishments !== "string"
    || typeof data.learning !== "string"
    || typeof data.challenges !== "string"
    || typeof data.improveNextWeek !== "string"
    || !isStringList(data.linkedJournalDates)
    || !isStringList(data.linkedGoalIds)
    || !isStringList(data.linkedSkillIds)
    || !isRevision(data.revision)
    || data.schemaVersion !== 1
  ) {
    throw new Error("The weekly reflection has invalid data and could not be displayed.");
  }
  const review: WeeklyReview = {
    weekStart: id,
    accomplishments: data.accomplishments,
    learning: data.learning,
    challenges: data.challenges,
    improveNextWeek: data.improveNextWeek,
    linkedJournalDates: data.linkedJournalDates,
    linkedGoalIds: data.linkedGoalIds,
    linkedSkillIds: data.linkedSkillIds,
    revision: data.revision
  };
  validateWeeklyReview(review);
  return review;
}

function validateWeeklyReview(review: WeeklyReview): void {
  if (
    !isDate(review.weekStart)
    || ![review.accomplishments, review.learning, review.challenges, review.improveNextWeek]
      .every((value) => typeof value === "string" && value.length <= 3000)
    || !validIds(review.linkedJournalDates, 7, isDate)
    || !validIds(review.linkedGoalIds, 20, (value) => value.length <= 128)
    || !validIds(review.linkedSkillIds, 20, (value) => value.length <= 128)
  ) throw new Error("Check the weekly reflection fields and try again.");
}

function validateSkillFields(skill: Omit<DashboardSkill, "id" | "revision"> | DashboardSkill): void {
  if (
    !skill.name.trim()
    || skill.name.length > 100
    || !isLevel(skill.startingLevel)
    || !isLevel(skill.currentLevel)
    || !isLevel(skill.targetLevel)
    || (skill.lastAssessedDate !== null && !isDate(skill.lastAssessedDate))
  ) throw new Error("Check the skill name and proficiency levels.");
}

function skillFields(skill: Omit<DashboardSkill, "id" | "revision"> | DashboardSkill) {
  return {
    name: skill.name.trim(),
    startingLevel: skill.startingLevel,
    currentLevel: skill.currentLevel,
    targetLevel: skill.targetLevel,
    lastAssessedDate: skill.lastAssessedDate
  };
}

function validateGoalFields(goal: Omit<DashboardGoal, "id" | "revision"> | DashboardGoal): void {
  if (
    !goal.title.trim()
    || goal.title.length > 120
    || goal.description.length > 2000
    || (goal.targetDate !== null && !isDate(goal.targetDate))
    || !["active", "completed", "archived"].includes(goal.status)
    || goal.milestones.length > 20
    || !goal.milestones.every(isMilestone)
  ) throw new Error("Check the goal details and milestones.");
}

function goalFields(goal: Omit<DashboardGoal, "id" | "revision"> | DashboardGoal) {
  return {
    title: goal.title.trim(),
    description: goal.description.trim(),
    targetDate: goal.targetDate,
    status: goal.status,
    milestones: goal.milestones
  };
}

function weeklyReviewFields(review: WeeklyReview) {
  return {
    accomplishments: review.accomplishments.trim(),
    learning: review.learning.trim(),
    challenges: review.challenges.trim(),
    improveNextWeek: review.improveNextWeek.trim(),
    linkedJournalDates: review.linkedJournalDates,
    linkedGoalIds: review.linkedGoalIds,
    linkedSkillIds: review.linkedSkillIds
  };
}

function isMilestone(value: unknown): value is DashboardGoal["milestones"][number] {
  if (!value || typeof value !== "object") return false;
  const milestone = value as Record<string, unknown>;
  return typeof milestone.title === "string"
    && milestone.title.length > 0
    && milestone.title.length <= 120
    && (milestone.targetDate === null || isDate(milestone.targetDate))
    && typeof milestone.completed === "boolean";
}

function validIds(values: string[], max: number, validate: (value: string) => boolean): boolean {
  return Array.isArray(values)
    && values.length <= max
    && values.every((value) => typeof value === "string" && validate(value));
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isLevel(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 5;
}

function isRevision(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) > 0;
}

function isDashboardEventType(value: unknown): value is DashboardEventType {
  return value === "meeting" || value === "report" || value === "evaluation" || value === "reminder";
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function validateDate(value: string): void {
  if (!isDate(value)) throw new Error("Enter a valid calendar date.");
}
