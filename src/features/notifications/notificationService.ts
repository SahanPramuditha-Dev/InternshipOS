import type {
  Firestore,
  QueryDocumentSnapshot,
  Timestamp
} from "firebase/firestore";

export type NotificationCategory =
  | "tasks"
  | "attendance"
  | "goals"
  | "journal"
  | "learning"
  | "meetings"
  | "internship"
  | "system";

export type NotificationFilter = "all" | "unread" | "read" | "important" | "archived";

export interface NotificationRecord {
  id: string;
  userId: string;
  category: NotificationCategory;
  type: string;
  title: string;
  message: string;
  priority: "normal" | "important";
  createdAt: Timestamp;
  readAt: Timestamp | null;
  archivedAt: Timestamp | null;
  expiresAt: Timestamp;
  snoozeUntil?: Timestamp | null;
  relatedEntityType: string;
  relatedEntityId: string;
  actionUrl: string;
}

export interface NotificationPage {
  items: NotificationRecord[];
  nextCursor: QueryDocumentSnapshot | null;
}

export interface NotificationPreferences {
  enabled: boolean;
  categories: Record<NotificationCategory, boolean>;
  channels: {
    inApp: boolean;
    email: boolean;
    push: boolean;
  };
  quietHours: {
    enabled: boolean;
    start: string;
    end: string;
  };
  dailyDigest: {
    enabled: boolean;
    time: string;
  };
  weeklyDigest: {
    enabled: boolean;
    day: number;
    time: string;
  };
  workingDays: number[];
  weekendReminders: boolean;
  advanceIntervalsMinutes: number[];
  preferredReminderTime: string;
}

export const defaultNotificationPreferences: NotificationPreferences = {
  enabled: true,
  categories: {
    tasks: true,
    attendance: true,
    goals: true,
    journal: true,
    learning: true,
    meetings: true,
    internship: true,
    system: true
  },
  channels: {
    inApp: true,
    email: false,
    push: false
  },
  quietHours: {
    enabled: false,
    start: "22:00",
    end: "08:00"
  },
  dailyDigest: {
    enabled: false,
    time: "08:00"
  },
  weeklyDigest: {
    enabled: false,
    day: 1,
    time: "08:00"
  },
  workingDays: [1, 2, 3, 4, 5],
  weekendReminders: false,
  advanceIntervalsMinutes: [1440, 60],
  preferredReminderTime: "09:00"
};

const pageSize = 25;

export async function listNotifications(
  firestore: Firestore,
  uid: string,
  filter: NotificationFilter,
  cursor: QueryDocumentSnapshot | null = null
): Promise<NotificationPage> {
  const sdk = await import("firebase/firestore");
  const notifications = sdk.collection(firestore, "users", uid, "notifications");
  const constraints = [];

  if (filter === "archived") {
    constraints.push(sdk.where("archivedAt", "!=", null), sdk.orderBy("archivedAt", "desc"));
  } else {
    constraints.push(sdk.where("archivedAt", "==", null));
    if (filter === "unread") {
      constraints.push(sdk.where("readAt", "==", null));
    } else if (filter === "read") {
      constraints.push(sdk.where("readAt", "!=", null), sdk.orderBy("readAt", "desc"));
    } else if (filter === "important") {
      constraints.push(sdk.where("priority", "==", "important"));
    }
    constraints.push(sdk.orderBy("createdAt", "desc"));
  }

  if (cursor) constraints.push(sdk.startAfter(cursor));
  constraints.push(sdk.limit(pageSize));

  const result = await sdk.getDocs(sdk.query(notifications, ...constraints));
  return {
    items: result.docs.map(parseNotification),
    nextCursor: result.docs.length === pageSize ? result.docs[result.docs.length - 1] ?? null : null
  };
}

export async function getNotificationPreferences(
  firestore: Firestore,
  uid: string
): Promise<NotificationPreferences> {
  const sdk = await import("firebase/firestore");
  const snapshot = await sdk.getDoc(
    sdk.doc(firestore, "users", uid, "notificationPreferences", "current")
  );
  if (!snapshot.exists()) return structuredClone(defaultNotificationPreferences);
  return parseNotificationPreferences(snapshot.data());
}

export async function saveNotificationSettings(
  firestore: Firestore,
  uid: string,
  preferences: NotificationPreferences,
  timezone: string
): Promise<void> {
  validateNotificationPreferences(preferences);
  const sdk = await import("firebase/firestore");
  const normalizedTimezone = timezone.trim();
  if (!normalizedTimezone || normalizedTimezone.length > 100) {
    throw new Error("Enter a valid IANA timezone.");
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: normalizedTimezone });
  } catch {
    throw new Error("Enter a valid IANA timezone, such as America/New_York.");
  }

  const batch = sdk.writeBatch(firestore);
  batch.set(
    sdk.doc(firestore, "users", uid, "notificationPreferences", "current"),
    { ...preferences, updatedAt: sdk.serverTimestamp() }
  );
  batch.update(sdk.doc(firestore, "users", uid), {
    timezone: normalizedTimezone,
    updatedAt: sdk.serverTimestamp()
  });
  await batch.commit();
}

export function subscribeUnreadCount(
  firestore: Firestore,
  uid: string,
  onCount: (count: number) => void,
  onError: (error: Error) => void
): () => void {
  const referencePromise = import("firebase/firestore").then((sdk) =>
    sdk.doc(firestore, "users", uid, "notificationState", "summary")
  );
  let unsubscribe: (() => void) | undefined;
  let cancelled = false;
  void referencePromise.then(async (reference) => {
    if (cancelled) return;
    const sdk = await import("firebase/firestore");
    unsubscribe = sdk.onSnapshot(reference, (snapshot) => {
      const count = snapshot.exists() ? Number(snapshot.get("unreadCount")) : 0;
      onCount(Number.isInteger(count) && count > 0 ? count : 0);
    }, (reason: unknown) => {
      onError(reason instanceof Error ? reason : new Error("Unread notifications could not be loaded."));
    });
  }).catch((reason: unknown) => {
    onError(reason instanceof Error ? reason : new Error("Unread notifications could not be loaded."));
  });
  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}

export async function markNotificationRead(
  firestore: Firestore,
  uid: string,
  notificationId: string
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "notifications", notificationId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists() || snapshot.get("readAt") !== null || snapshot.get("archivedAt") !== null) return;
    transaction.update(reference, { readAt: sdk.serverTimestamp() });
  });
}

export async function snoozeNotification(
  firestore: Firestore,
  uid: string,
  notificationId: string,
  snoozeUntil: Date
): Promise<void> {
  if (!Number.isFinite(snoozeUntil.getTime()) || snoozeUntil.getTime() <= Date.now()) {
    throw new Error("Choose a future snooze time.");
  }
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "notifications", notificationId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists() || snapshot.get("archivedAt") !== null) return;
    transaction.update(reference, {
      snoozeUntil: sdk.Timestamp.fromDate(snoozeUntil)
    });
  });
}

export async function archiveNotification(
  firestore: Firestore,
  uid: string,
  notificationId: string
): Promise<void> {
  const sdk = await import("firebase/firestore");
  const reference = sdk.doc(firestore, "users", uid, "notifications", notificationId);
  await sdk.runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists() || snapshot.get("archivedAt") !== null) return;
    transaction.update(reference, { archivedAt: sdk.serverTimestamp() });
  });
}

export async function deleteNotification(
  firestore: Firestore,
  uid: string,
  notificationId: string
): Promise<void> {
  const sdk = await import("firebase/firestore");
  await sdk.deleteDoc(sdk.doc(firestore, "users", uid, "notifications", notificationId));
}

export async function markAllNotificationsRead(firestore: Firestore, uid: string): Promise<void> {
  const sdk = await import("firebase/firestore");
  const collection = sdk.collection(firestore, "users", uid, "notifications");
  while (true) {
    const pending = await sdk.getDocs(sdk.query(
      collection,
      sdk.where("readAt", "==", null),
      sdk.where("archivedAt", "==", null),
      sdk.limit(250)
    ));
    if (pending.empty) return;
    const batch = sdk.writeBatch(firestore);
    for (const notification of pending.docs) {
      batch.update(notification.ref, { readAt: sdk.serverTimestamp() });
    }
    await batch.commit();
  }
}

export function validateNotificationPreferences(
  preferences: NotificationPreferences
): void {
  if (!isNotificationPreferences(preferences)) {
    throw new Error("Choose valid notification and channel preferences.");
  }
  const categories: NotificationCategory[] = [
    "tasks", "attendance", "goals", "journal", "learning", "meetings", "internship", "system"
  ];
  if (
    typeof preferences.enabled !== "boolean"
    || categories.some((category) => typeof preferences.categories[category] !== "boolean")
    || !preferences.categories.system
    || typeof preferences.channels.inApp !== "boolean"
    || typeof preferences.channels.email !== "boolean"
    || typeof preferences.channels.push !== "boolean"
  ) {
    throw new Error("Choose valid notification and channel preferences.");
  }
  if (preferences.channels.push) {
    throw new Error("Browser push delivery is not configured.");
  }
  const validTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (
    !validTime(preferences.quietHours.start)
    || !validTime(preferences.quietHours.end)
    || !validTime(preferences.dailyDigest.time)
    || !validTime(preferences.weeklyDigest.time)
    || !validTime(preferences.preferredReminderTime)
    || !Number.isInteger(preferences.weeklyDigest.day)
    || preferences.weeklyDigest.day < 0
    || preferences.weeklyDigest.day > 6
    || preferences.workingDays.length < 1
    || preferences.workingDays.length > 7
    || preferences.workingDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
    || new Set(preferences.workingDays).size !== preferences.workingDays.length
    || preferences.advanceIntervalsMinutes.length > 6
    || preferences.advanceIntervalsMinutes.some((minutes) =>
      ![5, 15, 30, 60, 1440, 10080].includes(minutes)
    )
  ) {
    throw new Error("Check the reminder times, working days, and advance intervals.");
  }
}

function parseNotification(snapshot: QueryDocumentSnapshot): NotificationRecord {
  const data = snapshot.data();
  const categories: NotificationCategory[] = [
    "tasks", "attendance", "goals", "journal", "learning", "meetings", "internship", "system"
  ];
  if (
    typeof data.userId !== "string"
    || !categories.includes(data.category)
    || typeof data.type !== "string"
    || typeof data.title !== "string"
    || typeof data.message !== "string"
    || (data.priority !== "normal" && data.priority !== "important")
    || !isTimestamp(data.createdAt)
    || (data.readAt !== null && !isTimestamp(data.readAt))
    || (data.archivedAt !== null && !isTimestamp(data.archivedAt))
    || (data.snoozeUntil !== undefined && data.snoozeUntil !== null && !isTimestamp(data.snoozeUntil))
    || !isTimestamp(data.expiresAt)
    || typeof data.relatedEntityType !== "string"
    || typeof data.relatedEntityId !== "string"
    || typeof data.actionUrl !== "string"
    || !data.actionUrl.startsWith("/")
    || data.actionUrl.startsWith("//")
  ) {
    throw new Error("A notification contains invalid data and could not be displayed.");
  }
  return {
    id: snapshot.id,
    userId: data.userId,
    category: data.category,
    type: data.type,
    title: data.title,
    message: data.message,
    priority: data.priority,
    createdAt: data.createdAt,
    readAt: data.readAt,
    archivedAt: data.archivedAt,
    expiresAt: data.expiresAt,
    snoozeUntil: data.snoozeUntil ?? null,
    relatedEntityType: data.relatedEntityType,
    relatedEntityId: data.relatedEntityId,
    actionUrl: data.actionUrl
  };
}

function parseNotificationPreferences(data: Record<string, unknown>): NotificationPreferences {
  const preferences = data;
  if (!isNotificationPreferences(preferences)) {
    throw new Error("Your saved notification preferences are invalid.");
  }
  validateNotificationPreferences(preferences);
  return preferences;
}

function isNotificationPreferences(value: unknown): value is NotificationPreferences {
  if (!isRecord(value)) return false;
  const categories = value.categories;
  const channels = value.channels;
  const quietHours = value.quietHours;
  const dailyDigest = value.dailyDigest;
  const weeklyDigest = value.weeklyDigest;
  const categoryNames: NotificationCategory[] = [
    "tasks", "attendance", "goals", "journal", "learning", "meetings", "internship", "system"
  ];
  if (
    typeof value.enabled !== "boolean"
    || !isRecord(categories)
    || !hasExactKeys(categories, categoryNames)
    || !categoryNames.every((category) => typeof categories[category] === "boolean")
    || !isRecord(channels)
    || !hasExactKeys(channels, ["inApp", "email", "push"])
    || typeof channels.inApp !== "boolean"
    || typeof channels.email !== "boolean"
    || typeof channels.push !== "boolean"
    || !isRecord(quietHours)
    || !hasExactKeys(quietHours, ["enabled", "start", "end"])
    || typeof quietHours.enabled !== "boolean"
    || typeof quietHours.start !== "string"
    || typeof quietHours.end !== "string"
    || !isRecord(dailyDigest)
    || !hasExactKeys(dailyDigest, ["enabled", "time"])
    || typeof dailyDigest.enabled !== "boolean"
    || typeof dailyDigest.time !== "string"
    || !isRecord(weeklyDigest)
    || !hasExactKeys(weeklyDigest, ["enabled", "day", "time"])
    || typeof weeklyDigest.enabled !== "boolean"
    || typeof weeklyDigest.day !== "number"
    || typeof weeklyDigest.time !== "string"
    || !Array.isArray(value.workingDays)
    || !value.workingDays.every((day): day is number => Number.isInteger(day))
    || !Array.isArray(value.advanceIntervalsMinutes)
    || !value.advanceIntervalsMinutes.every((minutes): minutes is number => Number.isInteger(minutes))
    || typeof value.weekendReminders !== "boolean"
    || typeof value.preferredReminderTime !== "string"
  ) {
    return false;
  }
  return true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(record: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(record).length === keys.length && keys.every((key) => key in record);
}

function isTimestamp(value: unknown): value is Timestamp {
  return typeof value === "object"
    && value !== null
    && "toMillis" in value
    && typeof value.toMillis === "function";
}
