const queueKey = "internshipos.offline-mutations";
const offlineMutationKinds = new Set([
  "journalSave",
  "taskStatus",
  "taskUpdate",
  "attendanceToggle",
  "attendanceBreak"
]);

export interface OfflineMutationScope {
  userId: string;
  internshipId: string;
}

export interface OfflineMutation {
  id: string;
  kind: "journalSave" | "taskStatus" | "taskUpdate" | "attendanceToggle" | "attendanceBreak";
  payload: unknown;
  createdAt: string;
  userId: string;
  internshipId: string;
}

export function enqueueOfflineMutation(
  kind: OfflineMutation["kind"],
  payload: unknown,
  scope: OfflineMutationScope
): OfflineMutation {
  const mutation: OfflineMutation = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    kind,
    payload,
    createdAt: new Date().toISOString(),
    ...scope
  };
  const current = readStoredOfflineMutations();
  const withoutDuplicate = current.filter((item) =>
    !isMutationForScope(item, scope)
    || item.kind !== mutation.kind
    || JSON.stringify(item.payload) !== JSON.stringify(mutation.payload)
  );
  writeOfflineMutations([...withoutDuplicate, mutation]);
  return mutation;
}

export function readOfflineMutations(scope: OfflineMutationScope): OfflineMutation[] {
  return readStoredOfflineMutations().filter((item) => isMutationForScope(item, scope));
}

export function removeOfflineMutation(id: string, scope: OfflineMutationScope): void {
  writeOfflineMutations(readStoredOfflineMutations().filter((item) =>
    !isMutationForScope(item, scope) || item.id !== id
  ));
}

export function removeOfflineMutationPayload(
  kind: OfflineMutation["kind"],
  payload: unknown,
  scope: OfflineMutationScope
): void {
  const fingerprint = JSON.stringify(payload);
  writeOfflineMutations(readStoredOfflineMutations().filter((item) =>
    !isMutationForScope(item, scope)
    || item.kind !== kind
    || JSON.stringify(item.payload) !== fingerprint
  ));
}

export function countOfflineMutations(scope: OfflineMutationScope): number {
  return readOfflineMutations(scope).length;
}

function readStoredOfflineMutations(): unknown[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(queueKey) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function isMutationForScope(
  value: unknown,
  scope: OfflineMutationScope
): value is OfflineMutation {
  if (!value || typeof value !== "object") return false;
  const mutation = value as Record<string, unknown>;
  return mutation.userId === scope.userId
    && mutation.internshipId === scope.internshipId
    && typeof mutation.id === "string"
    && typeof mutation.kind === "string"
    && offlineMutationKinds.has(mutation.kind)
    && typeof mutation.createdAt === "string";
}

function writeOfflineMutations(mutations: unknown[]): void {
  try {
    window.localStorage.setItem(queueKey, JSON.stringify(mutations));
  } catch {
    // The UI can still preserve the draft in session/local recovery storage.
  }
}
