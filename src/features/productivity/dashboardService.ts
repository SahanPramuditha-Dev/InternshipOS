import type { Firestore, QueryDocumentSnapshot } from "firebase/firestore";

export interface DashboardSkill {
  id: string;
  name: string;
  startingLevel: number;
  currentLevel: number;
  targetLevel: number;
  lastAssessedDate: string | null;
  category?: string;
  description?: string;
  status?: "not_started" | "learning" | "practising" | "demonstrated" | "paused";
  lastPractisedDate?: string | null;
  archived?: boolean;
  evidenceCount?: number;
  revision: number;
}

export type GoalStatus =
  | "not_started"
  | "in_progress"
  | "at_risk"
  | "completed"
  | "paused"
  | "cancelled"
  | "active"
  | "archived";

export type GoalPriority = "low" | "medium" | "high" | "urgent";

export interface GoalMilestone {
  id: string;
  title: string;
  description: string;
  targetDate: string | null;
  status: "not_started" | "in_progress" | "completed" | "blocked";
  completed: boolean;
  completedAt: string | null;
  taskIds: string[];
  skillIds: string[];
  evidenceIds: string[];
  notes: string;
  order: number;
  revision: number;
}

export interface DashboardGoal {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: GoalPriority;
  startDate: string;
  targetDate: string | null;
  completedAt: string | null;
  status: GoalStatus;
  successCriteria: string[];
  expectedOutcome: string;
  skillIds: string[];
  internshipObjectiveIds: string[];
  projectId: string | null;
  notes: string;
  resources: string[];
  milestones: GoalMilestone[];
  revision: number;
}

export interface DashboardGoalPage {
  items: DashboardGoal[];
  nextCursor: QueryDocumentSnapshot | null;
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
): Promise<string> {
  validateGoalFields(input);
  const sdk = await import("firebase/firestore");
  const collection = sdk.collection(firestore, "users", uid, "internships", internshipId, "goals");
  const reference = sdk.doc(collection);
  const activityReference = sdk.doc(sdk.collection(reference, "activity"));
  await sdk.runTransaction(firestore, async (transaction) => {
    const skillIds = [...new Set([
      ...input.skillIds,
      ...input.milestones.flatMap((milestone) => milestone.skillIds)
    ])];
    const taskIds = [...new Set(input.milestones.flatMap((milestone) => milestone.taskIds))];
    const [skills, tasks] = await Promise.all([
      Promise.all(skillIds.map((id) => transaction.get(sdk.doc(
        firestore, "users", uid, "internships", internshipId, "skills", id
      )))),
      Promise.all(taskIds.map((id) => transaction.get(sdk.doc(
        firestore, "users", uid, "internships", internshipId, "tasks", id
      ))))
    ]);
    const objectiveIds = [...new Set(input.internshipObjectiveIds)];
    const objectives = await Promise.all(objectiveIds.map((id) => transaction.get(sdk.doc(
      firestore, "users", uid, "internships", internshipId, "objectives", id
    ))));
    if (skills.some((skill) => !skill.exists() || skill.data().archived === true)) {
      throw new Error("Choose existing, active skills for this goal.");
    }
    if (tasks.some((task) => !task.exists() || task.data().deletedAt != null)) {
      throw new Error("Choose existing tasks from this internship.");
    }
    if (objectives.some((objective) => !objective.exists())) {
      throw new Error("Choose existing internship objectives.");
    }
    if (input.milestones.some((milestone) => milestone.evidenceIds.length > 0)) {
      throw new Error("Create the goal before attaching existing evidence to its milestones.");
    }
    transaction.set(reference, {
      ...goalFields(input),
      revision: 1,
      schemaVersion: 2,
      createdAt: sdk.serverTimestamp(),
      updatedAt: sdk.serverTimestamp()
    });
    transaction.set(activityReference, {
      type: "created",
      description: "Goal created.",
      schemaVersion: 1,
      createdAt: sdk.serverTimestamp()
    });
    input.milestones.forEach((milestone, index) => {
      const milestoneReference = milestone.id
        ? sdk.doc(reference, "milestones", milestone.id)
        : sdk.doc(sdk.collection(reference, "milestones"));
      transaction.set(milestoneReference, {
        ...goalMilestoneFields(milestone, index),
        revision: 1,
        schemaVersion: 1,
        createdAt: sdk.serverTimestamp(),
        updatedAt: sdk.serverTimestamp()
      });
    });
  });
  return reference.id;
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
  const milestonesCollection = sdk.collection(reference, "milestones");
  const activityReference = sdk.doc(sdk.collection(reference, "activity"));
  const existingMilestones = await sdk.getDocs(milestonesCollection);
  const nextMilestones = goal.milestones.map((milestone, index) => ({
    ...milestone,
    id: milestone.id && !milestone.id.startsWith("legacy-")
      ? milestone.id
      : sdk.doc(milestonesCollection).id,
    order: index
  }));
  const nextIds = new Set(nextMilestones.map((milestone) => milestone.id));
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists() || snapshot.data().revision !== goal.revision) {
      throw new Error("This goal changed elsewhere. Reload it before saving.");
    }
    const existingSnapshots = await Promise.all(existingMilestones.docs.map((document) =>
      transaction.get(document.ref)
    ));
    const goalData = goalFields(goal);
    const skillIds = [...new Set([
      ...goal.skillIds,
      ...nextMilestones.flatMap((milestone) => milestone.skillIds)
    ])];
    const taskIds = [...new Set(nextMilestones.flatMap((milestone) => milestone.taskIds))];
    const [skills, tasks] = await Promise.all([
      Promise.all(skillIds.map((id) => transaction.get(sdk.doc(
        firestore, "users", uid, "internships", internshipId, "skills", id
      )))),
      Promise.all(taskIds.map((id) => transaction.get(sdk.doc(
        firestore, "users", uid, "internships", internshipId, "tasks", id
      ))))
    ]);
    const objectiveIds = [...new Set(goal.internshipObjectiveIds)];
    const evidenceIds = [...new Set(nextMilestones.flatMap((milestone) => milestone.evidenceIds))];
    const [objectives, evidence] = await Promise.all([
      Promise.all(objectiveIds.map((id) => transaction.get(sdk.doc(
        firestore, "users", uid, "internships", internshipId, "objectives", id
      )))),
      Promise.all(evidenceIds.map((id) => transaction.get(sdk.doc(reference, "evidence", id))))
    ]);
    if (skills.some((skill) => !skill.exists() || skill.data().archived === true)) {
      throw new Error("Choose existing, active skills for this goal.");
    }
    if (tasks.some((task) => !task.exists() || task.data().deletedAt != null)) {
      throw new Error("Choose existing tasks from this internship.");
    }
    if (objectives.some((objective) => !objective.exists())) {
      throw new Error("Choose existing internship objectives.");
    }
    if (evidence.some((item) => !item.exists())) {
      throw new Error("Choose evidence already linked to this goal.");
    }
    transaction.update(reference, {
      ...goalData,
      milestones: sdk.deleteField(),
      revision: goal.revision + 1,
      schemaVersion: 2,
      updatedAt: sdk.serverTimestamp()
    });
    const statusChanged = snapshot.data().status !== goalData.status;
    const milestonesChanged = nextMilestones.some((milestone) => {
      const current = existingMilestones.docs.find((document) => document.id === milestone.id);
      return !current || current.data().status !== goalMilestoneFields(milestone, milestone.order).status
        || current.data().order !== milestone.order;
    }) || existingMilestones.docs.some((document) => !nextIds.has(document.id));
    transaction.set(activityReference, {
      type: statusChanged ? "status" : milestonesChanged ? "milestone" : "updated",
      description: statusChanged
        ? `Goal status changed to ${goalData.status.replaceAll("_", " ")}.`
        : milestonesChanged ? "Goal milestones updated." : "Goal details updated.",
      schemaVersion: 1,
      createdAt: sdk.serverTimestamp()
    });
    existingSnapshots.forEach((milestoneSnapshot) => {
      if (!nextIds.has(milestoneSnapshot.id)) transaction.delete(milestoneSnapshot.ref);
    });
    nextMilestones.forEach((milestone) => {
      const current = existingMilestones.docs.find((document) => document.id === milestone.id);
      transaction.set(sdk.doc(milestonesCollection, milestone.id), {
        ...goalMilestoneFields(milestone, milestone.order),
        revision: current ? Number(current.data().revision) + 1 : 1,
        schemaVersion: 1,
        createdAt: current?.data().createdAt ?? sdk.serverTimestamp(),
        updatedAt: sdk.serverTimestamp()
      });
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
  return Promise.all(result.docs.map((document) => loadDashboardGoal(firestore, uid, internshipId, document)));
}

export async function listDashboardGoalPage(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  cursor: QueryDocumentSnapshot | null
): Promise<DashboardGoalPage> {
  const sdk = await import("firebase/firestore");
  const constraints = [
    sdk.orderBy("targetDate", "asc"),
    ...(cursor ? [sdk.startAfter(cursor)] : []),
    sdk.limit(25)
  ];
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "goals"),
    ...constraints
  ));
  return {
    items: await Promise.all(result.docs.map((document) =>
      loadDashboardGoal(firestore, uid, internshipId, document)
    )),
    nextCursor: result.docs.length === 25 ? result.docs[result.docs.length - 1]! : null
  };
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
    || (data.category !== undefined && (typeof data.category !== "string" || data.category.length > 80))
    || (data.description !== undefined && (typeof data.description !== "string" || data.description.length > 1000))
    || (data.status !== undefined && !isSkillStatus(data.status))
    || (data.lastPractisedDate !== undefined && data.lastPractisedDate !== null && !isDate(data.lastPractisedDate))
    || (data.archived !== undefined && typeof data.archived !== "boolean")
    || (data.evidenceCount !== undefined && (!Number.isInteger(data.evidenceCount) || data.evidenceCount < 0))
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
    category: typeof data.category === "string" ? data.category : "Technical",
    description: typeof data.description === "string" ? data.description : "",
    status: isSkillStatus(data.status) ? data.status : data.currentLevel > 0 ? "learning" : "not_started",
    lastPractisedDate: typeof data.lastPractisedDate === "string" ? data.lastPractisedDate : null,
    archived: data.archived === true,
    evidenceCount: Number.isInteger(data.evidenceCount) ? data.evidenceCount : 0,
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
  const legacy = data.schemaVersion === 1;
  if (
    typeof data.title !== "string"
    || data.title.length < 1
    || data.title.length > 120
    || typeof data.description !== "string"
    || data.description.length > 2000
    || (data.targetDate !== null && !isDate(data.targetDate))
    || !isGoalStatus(data.status, legacy)
    || (legacy && (!Array.isArray(data.milestones)
      || data.milestones.length > 20
      || !data.milestones.every((item: unknown) => isLegacyMilestone(item))))
    || (!legacy && (
      typeof data.category !== "string" || !data.category.trim() || data.category.length > 80
      || !isGoalPriority(data.priority)
      || (data.startDate !== "" && !isDate(data.startDate))
      || (data.completedAt !== null && !isDate(data.completedAt))
      || !isStringList(data.successCriteria, 20, 300)
      || typeof data.expectedOutcome !== "string" || data.expectedOutcome.length > 2000
      || !isStringList(data.skillIds, 20, 128)
      || !isStringList(data.internshipObjectiveIds, 20, 128)
      || (data.projectId !== null && typeof data.projectId !== "string")
      || typeof data.notes !== "string" || data.notes.length > 3000
      || !isStringList(data.resources, 20, 2048)
      || !data.resources.every(isHttpsUrl)
    ))
    || !isRevision(data.revision)
    || (data.schemaVersion !== 1 && data.schemaVersion !== 2)
  ) throw new Error("A goal record has invalid data and could not be displayed.");
  return {
    id: document.id,
    title: data.title,
    description: data.description,
    category: legacy ? "Career development" : data.category,
    priority: legacy ? "medium" : data.priority,
    startDate: legacy ? "" : data.startDate,
    targetDate: data.targetDate,
    completedAt: legacy ? null : data.completedAt,
    status: data.status,
    successCriteria: legacy ? [] : data.successCriteria,
    expectedOutcome: legacy ? "" : data.expectedOutcome,
    skillIds: legacy ? [] : data.skillIds,
    internshipObjectiveIds: legacy ? [] : data.internshipObjectiveIds,
    projectId: legacy ? null : data.projectId,
    notes: legacy ? "" : data.notes,
    resources: legacy ? [] : data.resources,
    milestones: legacy ? data.milestones.map((item: Record<string, unknown>, index: number) => ({
      id: `legacy-${index}`,
      title: String(item.title),
      description: "",
      targetDate: typeof item.targetDate === "string" ? item.targetDate : null,
      status: item.completed === true ? "completed" : "not_started",
      completed: item.completed === true,
      completedAt: null,
      taskIds: [],
      skillIds: [],
      evidenceIds: [],
      notes: "",
      order: index,
      revision: 1
    })) : [],
    revision: data.revision
  };
}

async function loadDashboardGoal(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  document: QueryDocumentSnapshot
): Promise<DashboardGoal> {
  const goal = parseGoal(document);
  if (document.data().schemaVersion === 1) return goal;
  const sdk = await import("firebase/firestore");
  const result = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "users", uid, "internships", internshipId, "goals", goal.id, "milestones"),
    sdk.orderBy("order", "asc"),
    sdk.limit(20)
  ));
  return { ...goal, milestones: result.docs.map(parseGoalMilestone) };
}

function parseGoalMilestone(document: QueryDocumentSnapshot): GoalMilestone {
  const data = document.data();
  if (
    typeof data.title !== "string" || !data.title.trim() || data.title.length > 120
    || typeof data.description !== "string" || data.description.length > 1000
    || (data.targetDate !== null && !isDate(data.targetDate))
    || !["not_started", "in_progress", "completed", "blocked"].includes(data.status)
    || (data.completedAt !== null && !isDate(data.completedAt))
    || !isStringList(data.taskIds, 20, 128)
    || !isStringList(data.skillIds, 20, 128)
    || !isStringList(data.evidenceIds, 20, 128)
    || typeof data.notes !== "string" || data.notes.length > 2000
    || !Number.isInteger(data.order) || data.order < 0 || data.order >= 20
    || !isRevision(data.revision) || data.schemaVersion !== 1
  ) throw new Error("A goal milestone has invalid data and could not be displayed.");
  return {
    id: document.id,
    title: data.title,
    description: data.description,
    targetDate: data.targetDate,
    status: data.status,
    completed: data.status === "completed",
    completedAt: data.completedAt,
    taskIds: data.taskIds,
    skillIds: data.skillIds,
    evidenceIds: data.evidenceIds,
    notes: data.notes,
    order: data.order,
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
    || (skill.category !== undefined && (!skill.category.trim() || skill.category.length > 80))
    || (skill.description !== undefined && skill.description.length > 1000)
    || (skill.status !== undefined && !isSkillStatus(skill.status))
    || (skill.lastPractisedDate !== undefined && skill.lastPractisedDate !== null && !isDate(skill.lastPractisedDate))
    || (skill.archived !== undefined && typeof skill.archived !== "boolean")
    || (skill.evidenceCount !== undefined && (!Number.isInteger(skill.evidenceCount) || skill.evidenceCount < 0))
  ) throw new Error("Check the skill name and proficiency levels.");
}

function skillFields(skill: Omit<DashboardSkill, "id" | "revision"> | DashboardSkill) {
  return {
    name: skill.name.trim(),
    startingLevel: skill.startingLevel,
    currentLevel: skill.currentLevel,
    targetLevel: skill.targetLevel,
    lastAssessedDate: skill.lastAssessedDate,
    category: skill.category?.trim() || "Technical",
    description: skill.description?.trim() || "",
    status: skill.status || (skill.currentLevel > 0 ? "learning" : "not_started"),
    lastPractisedDate: skill.lastPractisedDate ?? null,
    archived: skill.archived ?? false,
    evidenceCount: skill.evidenceCount ?? 0
  };
}

function validateGoalFields(goal: Omit<DashboardGoal, "id" | "revision"> | DashboardGoal): void {
  if (
    !goal.title.trim()
    || goal.title.length > 120
    || goal.description.length > 2000
    || !goal.category.trim() || goal.category.length > 80
    || !isGoalPriority(goal.priority)
    || (goal.startDate !== "" && !isDate(goal.startDate))
    || (goal.targetDate !== null && !isDate(goal.targetDate))
    || (goal.completedAt !== null && !isDate(goal.completedAt))
    || !isGoalStatus(goal.status, true)
    || !isStringList(goal.successCriteria, 20, 300)
    || typeof goal.expectedOutcome !== "string" || goal.expectedOutcome.length > 2000
    || !isStringList(goal.skillIds, 20, 128)
    || !isStringList(goal.internshipObjectiveIds, 20, 128)
    || (goal.projectId !== null && typeof goal.projectId !== "string")
    || typeof goal.notes !== "string" || goal.notes.length > 3000
    || !isStringList(goal.resources, 20, 2048)
    || !goal.resources.every(isHttpsUrl)
    || goal.milestones.length > 20
    || !goal.milestones.every(isGoalMilestone)
  ) throw new Error("Check the goal details and milestones.");
}

function goalFields(goal: Omit<DashboardGoal, "id" | "revision"> | DashboardGoal) {
  return {
    title: goal.title.trim(),
    description: goal.description.trim(),
    category: goal.category.trim(),
    priority: goal.priority,
    startDate: goal.startDate,
    targetDate: goal.targetDate,
    completedAt: goal.completedAt,
    status: goal.status === "active" ? "in_progress" : goal.status,
    successCriteria: goal.successCriteria.map((item) => item.trim()).filter(Boolean),
    expectedOutcome: goal.expectedOutcome.trim(),
    skillIds: [...new Set(goal.skillIds)],
    internshipObjectiveIds: [...new Set(goal.internshipObjectiveIds)],
    projectId: goal.projectId,
    notes: goal.notes.trim(),
    resources: goal.resources.map((item) => item.trim()).filter(Boolean)
  };
}

function goalMilestoneFields(milestone: GoalMilestone, order: number) {
  const status = milestone.completed
    ? "completed"
    : milestone.status === "completed" ? "in_progress" : milestone.status;
  return {
    title: milestone.title.trim(),
    description: milestone.description.trim(),
    targetDate: milestone.targetDate,
    status,
    completedAt: status === "completed" ? milestone.completedAt : null,
    taskIds: [...new Set(milestone.taskIds)],
    skillIds: [...new Set(milestone.skillIds)],
    evidenceIds: [...new Set(milestone.evidenceIds)],
    notes: milestone.notes.trim(),
    order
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

function isLegacyMilestone(value: unknown): value is { title: string; targetDate: string | null; completed: boolean } {
  if (!value || typeof value !== "object") return false;
  const milestone = value as Record<string, unknown>;
  return typeof milestone.title === "string"
    && milestone.title.length > 0
    && milestone.title.length <= 120
    && (milestone.targetDate === null || isDate(milestone.targetDate))
    && typeof milestone.completed === "boolean";
}

function isGoalMilestone(value: GoalMilestone): boolean {
  return typeof value.id === "string" && value.id.length <= 128
    && typeof value.title === "string" && Boolean(value.title.trim()) && value.title.length <= 120
    && typeof value.description === "string" && value.description.length <= 1000
    && (value.targetDate === null || isDate(value.targetDate))
    && ["not_started", "in_progress", "completed", "blocked"].includes(value.status)
    && typeof value.completed === "boolean"
    && (value.completedAt === null || isDate(value.completedAt))
    && isStringList(value.taskIds, 20, 128)
    && isStringList(value.skillIds, 20, 128)
    && isStringList(value.evidenceIds, 20, 128)
    && typeof value.notes === "string" && value.notes.length <= 2000
    && Number.isInteger(value.order) && value.order >= 0 && value.order < 20
    && isRevision(value.revision);
}

function isGoalStatus(value: unknown, allowLegacy: boolean): value is GoalStatus {
  return value === "not_started" || value === "in_progress" || value === "at_risk"
    || value === "completed" || value === "paused" || value === "cancelled"
    || (allowLegacy && (value === "active" || value === "archived"));
}

function isGoalPriority(value: unknown): value is GoalPriority {
  return value === "low" || value === "medium" || value === "high" || value === "urgent";
}

function validIds(values: string[], max: number, validate: (value: string) => boolean): boolean {
  return Array.isArray(values)
    && values.length <= max
    && values.every((value) => typeof value === "string" && validate(value));
}

function isStringList(value: unknown, max = Number.POSITIVE_INFINITY, maxLength = Number.POSITIVE_INFINITY): value is string[] {
  return Array.isArray(value)
    && value.length <= max
    && value.every((item) => typeof item === "string" && item.length <= maxLength);
}

function isLevel(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 5;
}

function isSkillStatus(value: unknown): value is NonNullable<DashboardSkill["status"]> {
  return value === "not_started" || value === "learning" || value === "practising"
    || value === "demonstrated" || value === "paused";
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

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function validateDate(value: string): void {
  if (!isDate(value)) throw new Error("Enter a valid calendar date.");
}
