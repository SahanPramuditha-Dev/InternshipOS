import type { Firestore } from "firebase/firestore";
import type { Functions } from "firebase/functions";

export type TeamRole = "owner" | "admin" | "member" | "viewer";
export type ProjectStatus = "active" | "completed" | "archived";
export type SharedTaskStatus = "todo" | "inProgress" | "review" | "done";
export type SharedTaskPriority = "low" | "medium" | "high" | "urgent";

export interface Team { id: string; name: string; role: TeamRole; }
export interface TeamProject { id: string; name: string; description: string; status: ProjectStatus; }
export interface TeamMember { uid: string; displayName: string; email: string; role: TeamRole; }
export interface SharedTask {
  id: string; title: string; description: string; status: SharedTaskStatus;
  priority: SharedTaskPriority; assigneeUid: string | null; dueDate: string | null;
  createdAt: unknown; revision: number;
}
export interface TeamComment { id: string; actorUid: string; displayName: string; text: string; createdAt: { toDate?: () => Date } | null; }
export interface TeamActivity { id: string; actorUid: string; type: string; changes: Record<string, unknown>; createdAt: { toDate?: () => Date } | null; }
export interface TeamInvitation { id: string; email: string; role: TeamRole; status: string; expiresAt: { toDate?: () => Date } | null; }
export interface TeamTaskWorkLog { id: string; authorUid: string; workDate: string; durationMinutes: number | null; summary: string; createdAt: { toDate?: () => Date } | null; }

const teamNameLimit = 80;
const projectNameLimit = 120;
const taskTitleLimit = 160;

export async function listTeams(firestore: Firestore, uid: string): Promise<Team[]> {
  const sdk = await import("firebase/firestore");
  const refs = sdk.collection(firestore, "users", uid, "teamMemberships");
  const memberships = await sdk.getDocs(sdk.query(refs, sdk.orderBy("joinedAt", "desc"), sdk.limit(25)));
  return memberships.docs.map((membership) => ({ id: membership.id, name: String(membership.data().teamName ?? "Team"), role: membership.data().role as TeamRole }));
}

export async function createTeam(firestore: Firestore, uid: string, displayName: string, name: string): Promise<string> {
  const normalized = name.trim();
  if (!normalized || normalized.length > teamNameLimit) throw new Error(`Team name must be 1–${teamNameLimit} characters.`);
  const sdk = await import("firebase/firestore");
  const teamRef = sdk.doc(sdk.collection(firestore, "teams"));
  const now = sdk.serverTimestamp();
  const batch = sdk.writeBatch(firestore);
  batch.set(teamRef, { name: normalized, ownerUid: uid, createdBy: uid, status: "active", createdAt: now, updatedAt: now });
  batch.set(sdk.doc(firestore, "teams", teamRef.id, "members", uid), { role: "owner", status: "active", displayName: displayName || "Team owner", email: "", joinedAt: now, invitedBy: uid });
  batch.set(sdk.doc(firestore, "users", uid, "teamMemberships", teamRef.id), { teamId: teamRef.id, teamName: normalized, role: "owner", joinedAt: now });
  await batch.commit();
  return teamRef.id;
}

export async function listTeamMembers(firestore: Firestore, teamId: string): Promise<TeamMember[]> {
  const sdk = await import("firebase/firestore");
  const snapshot = await sdk.getDocs(sdk.query(sdk.collection(firestore, "teams", teamId, "members"), sdk.where("status", "==", "active"), sdk.limit(50)));
  return snapshot.docs.map((item) => ({ uid: item.id, displayName: String(item.data().displayName ?? "Team member"), email: String(item.data().email ?? ""), role: item.data().role as TeamRole }));
}

export async function listTeamInvitations(firestore: Firestore, teamId: string): Promise<TeamInvitation[]> {
  const sdk = await import("firebase/firestore");
  const snapshot = await sdk.getDocs(sdk.query(sdk.collection(firestore, "teams", teamId, "invitations"), sdk.where("status", "==", "pending"), sdk.orderBy("createdAt", "desc"), sdk.limit(20)));
  return snapshot.docs.map((item) => ({ id: item.id, email: String(item.data().email ?? ""), role: item.data().role as TeamRole, status: String(item.data().status), expiresAt: item.data().expiresAt as TeamInvitation["expiresAt"] }));
}

export async function createProject(firestore: Firestore, uid: string, teamId: string, name: string, description: string): Promise<string> {
  const normalized = name.trim();
  if (!normalized || normalized.length > projectNameLimit) throw new Error(`Project name must be 1–${projectNameLimit} characters.`);
  const sdk = await import("firebase/firestore");
  const ref = sdk.doc(sdk.collection(firestore, "teams", teamId, "projects"));
  await sdk.setDoc(ref, { name: normalized, description: description.trim().slice(0, 2000), status: "active", createdBy: uid, createdAt: sdk.serverTimestamp(), updatedAt: sdk.serverTimestamp() });
  return ref.id;
}

export async function listProjects(firestore: Firestore, teamId: string): Promise<TeamProject[]> {
  const sdk = await import("firebase/firestore");
  const snapshot = await sdk.getDocs(sdk.query(sdk.collection(firestore, "teams", teamId, "projects"), sdk.orderBy("updatedAt", "desc"), sdk.limit(50)));
  return snapshot.docs.map((item) => ({ id: item.id, name: String(item.data().name ?? "Untitled project"), description: String(item.data().description ?? ""), status: item.data().status as ProjectStatus }));
}

export async function getTeamOverviewCounts(firestore: Firestore, teamId: string): Promise<{ memberCount: number; activeProjectCount: number }> {
  const sdk = await import("firebase/firestore");
  const [members, projects] = await Promise.all([
    sdk.getCountFromServer(sdk.query(
      sdk.collection(firestore, "teams", teamId, "members"),
      sdk.where("status", "==", "active")
    )),
    sdk.getCountFromServer(sdk.query(
      sdk.collection(firestore, "teams", teamId, "projects"),
      sdk.where("status", "==", "active")
    ))
  ]);
  return { memberCount: members.data().count, activeProjectCount: projects.data().count };
}

export async function updateProjectStatus(firestore: Firestore, project: TeamProject, teamId: string, status: ProjectStatus): Promise<void> {
  const sdk = await import("firebase/firestore");
  await sdk.updateDoc(sdk.doc(firestore, "teams", teamId, "projects", project.id), { status, updatedAt: sdk.serverTimestamp() });
}

export async function listSharedTasks(firestore: Firestore, teamId: string, projectId: string): Promise<SharedTask[]> {
  const sdk = await import("firebase/firestore");
  const snapshot = await sdk.getDocs(sdk.query(sdk.collection(firestore, "teams", teamId, "projects", projectId, "tasks"), sdk.orderBy("createdAt", "desc"), sdk.limit(100)));
  return snapshot.docs.map((item) => ({
    id: item.id, title: String(item.data().title ?? ""), description: String(item.data().description ?? ""),
    status: item.data().status as SharedTaskStatus, priority: item.data().priority as SharedTaskPriority,
    assigneeUid: (item.data().assigneeUid as string | null) ?? null, dueDate: (item.data().dueDate as string | null) ?? null,
    createdAt: item.data().createdAt, revision: Number(item.data().revision ?? 1)
  }));
}

export async function createSharedTask(firestore: Firestore, uid: string, teamId: string, projectId: string, task: Pick<SharedTask, "title" | "description" | "status" | "priority" | "assigneeUid" | "dueDate">): Promise<void> {
  const title = task.title.trim();
  if (!title || title.length > taskTitleLimit) throw new Error(`Task title must be 1–${taskTitleLimit} characters.`);
  if (task.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(task.dueDate)) throw new Error("Choose a valid due date.");
  const sdk = await import("firebase/firestore");
  const ref = sdk.doc(sdk.collection(firestore, "teams", teamId, "projects", projectId, "tasks"));
  await sdk.setDoc(ref, { ...task, title, description: task.description.trim().slice(0, 5000), reporterUid: uid, updatedBy: uid, revision: 1, createdAt: sdk.serverTimestamp(), updatedAt: sdk.serverTimestamp() });
}

export async function updateSharedTask(firestore: Firestore, uid: string, teamId: string, projectId: string, task: SharedTask, fields: Pick<SharedTask, "title" | "description" | "priority" | "assigneeUid" | "dueDate">): Promise<void> {
  const title = fields.title.trim();
  if (!title || title.length > taskTitleLimit) throw new Error(`Task title must be 1–${taskTitleLimit} characters.`);
  if (fields.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(fields.dueDate)) throw new Error("Choose a valid due date.");
  const sdk = await import("firebase/firestore");
  await sdk.runTransaction(firestore, async (transaction) => {
    const ref = sdk.doc(firestore, "teams", teamId, "projects", projectId, "tasks", task.id);
    const current = await transaction.get(ref);
    if (!current.exists()) throw new Error("This task no longer exists.");
    transaction.update(ref, { ...fields, title, description: fields.description.trim().slice(0, 5000), updatedBy: uid, revision: Number(current.data().revision ?? 1) + 1, updatedAt: sdk.serverTimestamp() });
  });
}

export async function updateSharedTaskStatusBy(firestore: Firestore, uid: string, teamId: string, projectId: string, task: SharedTask, status: SharedTaskStatus): Promise<void> {
  const sdk = await import("firebase/firestore");
  await sdk.runTransaction(firestore, async (transaction) => {
    const ref = sdk.doc(firestore, "teams", teamId, "projects", projectId, "tasks", task.id);
    const current = await transaction.get(ref);
    if (!current.exists()) throw new Error("This task no longer exists.");
    transaction.update(ref, { status, updatedBy: uid, revision: Number(current.data().revision ?? 1) + 1, updatedAt: sdk.serverTimestamp() });
  });
}

export async function callTeamFunction<TInput extends Record<string, unknown>, TOutput>(functions: Functions, name: string, input: TInput): Promise<TOutput> {
  const sdk = await import("firebase/functions");
  const callable = sdk.httpsCallable<TInput, TOutput>(functions, name);
  return (await callable(input)).data;
}

export async function listTeamComments(firestore: Firestore, teamId: string, projectId: string, taskId: string): Promise<TeamComment[]> {
  const sdk = await import("firebase/firestore");
  const snapshot = await sdk.getDocs(sdk.query(sdk.collection(firestore, "teams", teamId, "projects", projectId, "tasks", taskId, "comments"), sdk.orderBy("createdAt", "asc"), sdk.limit(100)));
  return snapshot.docs.map((item) => ({ id: item.id, actorUid: String(item.data().actorUid ?? ""), displayName: String(item.data().displayName ?? "Team member"), text: String(item.data().text ?? ""), createdAt: (item.data().createdAt as TeamComment["createdAt"]) ?? null }));
}

export async function addTeamComment(firestore: Firestore, uid: string, displayName: string, teamId: string, projectId: string, taskId: string, text: string): Promise<void> {
  const body = text.trim();
  if (!body || body.length > 5000) throw new Error("Comment must be between 1 and 5,000 characters.");
  const sdk = await import("firebase/firestore");
  await sdk.addDoc(sdk.collection(firestore, "teams", teamId, "projects", projectId, "tasks", taskId, "comments"), { actorUid: uid, displayName: displayName.trim().slice(0, 120) || "Team member", text: body, createdAt: sdk.serverTimestamp() });
}

export async function listTeamTaskActivity(firestore: Firestore, teamId: string, projectId: string, taskId: string): Promise<TeamActivity[]> {
  const sdk = await import("firebase/firestore");
  const snapshot = await sdk.getDocs(sdk.query(sdk.collection(firestore, "teams", teamId, "projects", projectId, "tasks", taskId, "activity"), sdk.orderBy("createdAt", "desc"), sdk.limit(50)));
  return snapshot.docs.map((item) => ({ id: item.id, actorUid: String(item.data().actorUid ?? ""), type: String(item.data().type ?? "updated"), changes: item.data().changes as Record<string, unknown>, createdAt: (item.data().createdAt as TeamActivity["createdAt"]) ?? null }));
}

export async function listTeamTaskWorkLogs(firestore: Firestore, teamId: string, projectId: string, taskId: string): Promise<TeamTaskWorkLog[]> {
  const sdk = await import("firebase/firestore");
  const snapshot = await sdk.getDocs(sdk.query(
    sdk.collection(firestore, "teams", teamId, "projects", projectId, "tasks", taskId, "workLogs"),
    sdk.orderBy("createdAt", "desc"), sdk.limit(100)
  ));
  return snapshot.docs.map((item) => ({
    id: item.id,
    authorUid: String(item.data().authorUid ?? ""),
    workDate: String(item.data().workDate ?? ""),
    durationMinutes: typeof item.data().durationMinutes === "number" ? Number(item.data().durationMinutes) : null,
    summary: String(item.data().summary ?? ""),
    createdAt: (item.data().createdAt as TeamTaskWorkLog["createdAt"]) ?? null
  }));
}

export async function createTeamTaskWorkLog(
  firestore: Firestore,
  uid: string,
  teamId: string,
  projectId: string,
  taskId: string,
  entry: Pick<TeamTaskWorkLog, "workDate" | "durationMinutes" | "summary">
): Promise<void> {
  const summary = entry.summary.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.workDate)) throw new Error("Choose a valid work date.");
  if (!summary || summary.length > 2000) throw new Error("Add a progress update of 1–2,000 characters.");
  if (entry.durationMinutes !== null && (!Number.isInteger(entry.durationMinutes) || entry.durationMinutes < 1 || entry.durationMinutes > 1440)) {
    throw new Error("Time spent must be between 1 and 1,440 minutes.");
  }
  const sdk = await import("firebase/firestore");
  const ref = sdk.doc(sdk.collection(firestore, "teams", teamId, "projects", projectId, "tasks", taskId, "workLogs"));
  await sdk.setDoc(ref, {
    authorUid: uid,
    workDate: entry.workDate,
    durationMinutes: entry.durationMinutes,
    summary,
    createdAt: sdk.serverTimestamp()
  });
}

