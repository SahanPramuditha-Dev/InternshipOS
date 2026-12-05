import { randomUUID } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { logger } from "firebase-functions";
import { defineBoolean } from "firebase-functions/params";
import { onDocumentUpdated, onDocumentWritten } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { createNotificationEmail } from "./notificationEmail.js";
import { isTaskReminderResolved, isWithinQuietHours } from "./notificationScheduling.js";
import {
  hasExactConfirmation,
  isRecentAuthentication,
  isValidDocumentId,
  resettableWorkspaceCollections
} from "./accountDataValidation.js";

const app = initializeApp();

const firestore = getFirestore(app);
const auth = getAuth(app);
const deletionLeaseMilliseconds = 9 * 60 * 1000;
const emailDeliveryEnabled = defineBoolean("EMAIL_DELIVERY_ENABLED", { default: false });

export const deleteMyAccount = onCall(
  {
    region: "us-central1",
    timeoutSeconds: 540,
    memory: "1GiB",
    maxInstances: 10,
    cors: true
  },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) {
      throw new HttpsError("unauthenticated", "Sign in again before deleting your account.");
    }
    if (request.auth?.token.email_verified !== true) {
      throw new HttpsError("permission-denied", "Verify your email before deleting your account.");
    }
    if (!isRecentAuthentication(request.auth.token.auth_time)) {
      throw new HttpsError("failed-precondition", "Reauthenticate before confirming account deletion.");
    }
    if (!hasExactConfirmation(request.data, "DELETE")) {
      throw new HttpsError("invalid-argument", "Type DELETE to confirm account deletion.");
    }

    const requestId = randomUUID();
    const lockRef = firestore.doc(`_accountDeletionLocks/${uid}`);
    const userRef = firestore.doc(`users/${uid}`);
    await acquireDeletionLock(lockRef, requestId);

    try {
      const storageBucket = app.options.storageBucket;
      if (typeof storageBucket === "string" && storageBucket.trim()) {
        await getStorage(app).bucket(storageBucket).deleteFiles({ prefix: `users/${uid}/` });
      }
      await firestore.recursiveDelete(userRef);
      if (typeof storageBucket === "string" && storageBucket.trim()) {
        await getStorage(app).bucket(storageBucket).deleteFiles({ prefix: `users/${uid}/` });
      }
      await deleteNotificationEmails(uid);
      try {
        await auth.deleteUser(uid);
      } catch (reason) {
        if (!isUserNotFound(reason)) throw reason;
      }
      return { deleted: true };
    } catch (reason) {
      logger.error("Account deletion did not finish", {
        requestId,
        errorCode: errorCode(reason)
      });
      throw new HttpsError(
        "internal",
        "Account deletion did not finish. Some data may already be deleted; reauthenticate and retry to complete it."
      );
    } finally {
      await releaseDeletionLock(lockRef, requestId);
    }
  }
);

export const resetMyWorkspaceData = onCall(
  {
    region: "us-central1",
    timeoutSeconds: 540,
    memory: "1GiB",
    maxInstances: 10,
    cors: true
  },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "Sign in again before resetting your workspace.");
    if (request.auth?.token.email_verified !== true) {
      throw new HttpsError("permission-denied", "Verify your email before resetting your workspace.");
    }
    if (!isRecentAuthentication(request.auth?.token.auth_time)) {
      throw new HttpsError("failed-precondition", "Reauthenticate before confirming the workspace reset.");
    }
    if (!hasExactConfirmation(request.data, "RESET DATA")) {
      throw new HttpsError("invalid-argument", "Type RESET DATA to confirm the workspace reset.");
    }

    const requestId = randomUUID();
    const lockRef = firestore.doc(`_accountDeletionLocks/${uid}`);
    const userRef = firestore.doc(`users/${uid}`);
    await acquireDeletionLock(lockRef, requestId);
    try {
      if (!(await userRef.get()).exists) {
        throw new HttpsError("not-found", "Your account profile could not be found.");
      }
      await deleteStorageFiles(`users/${uid}/internships/`);
      for (const collectionName of resettableWorkspaceCollections) {
        await firestore.recursiveDelete(userRef.collection(collectionName));
      }
      await deleteNotificationEmails(uid);
      await userRef.update({
        activeInternshipId: null,
        updatedAt: FieldValue.serverTimestamp()
      });
      return { reset: true };
    } catch (reason) {
      logger.error("Workspace reset did not finish", {
        requestId,
        errorCode: errorCode(reason)
      });
      if (reason instanceof HttpsError) throw reason;
      throw new HttpsError(
        "internal",
        "Workspace reset did not finish. Some workspace records may already be removed; retry after checking your data export."
      );
    } finally {
      await releaseDeletionLock(lockRef, requestId);
    }
  }
);

export const deleteMyInternship = onCall(
  {
    region: "us-central1",
    timeoutSeconds: 540,
    memory: "1GiB",
    maxInstances: 10,
    cors: true
  },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "Sign in again before deleting an internship.");
    if (request.auth?.token.email_verified !== true) {
      throw new HttpsError("permission-denied", "Verify your email before deleting an internship.");
    }
    if (!isRecentAuthentication(request.auth?.token.auth_time)) {
      throw new HttpsError("failed-precondition", "Reauthenticate before confirming internship deletion.");
    }
    if (!hasExactConfirmation(request.data, "DELETE INTERNSHIP")) {
      throw new HttpsError("invalid-argument", "Type DELETE INTERNSHIP to confirm internship deletion.");
    }
    const internshipId = typeof request.data?.internshipId === "string" ? request.data.internshipId : "";
    if (!isValidDocumentId(internshipId)) {
      throw new HttpsError("invalid-argument", "Choose a valid internship to delete.");
    }

    const requestId = randomUUID();
    const lockRef = firestore.doc(`_accountDeletionLocks/${uid}`);
    const userRef = firestore.doc(`users/${uid}`);
    const internshipRef = userRef.collection("internships").doc(internshipId);
    await acquireDeletionLock(lockRef, requestId);
    try {
      const [profileSnapshot, internshipSnapshot, taskSnapshots] = await Promise.all([
        userRef.get(),
        internshipRef.get(),
        internshipRef.collection("tasks").get()
      ]);
      if (!profileSnapshot.exists || !internshipSnapshot.exists) {
        throw new HttpsError("not-found", "The internship could not be found.");
      }

      const relatedEntityIds = [
        internshipId,
        ...taskSnapshots.docs.map((task) => task.id)
      ];
      const notificationIds = await deleteRelatedNotifications(uid, relatedEntityIds);
      await deleteNotificationEmailsForNotifications(uid, notificationIds);
      await deleteStorageFiles(`users/${uid}/internships/${internshipId}/`);
      await firestore.recursiveDelete(internshipRef);
      if (profileSnapshot.get("activeInternshipId") === internshipId) {
        await userRef.update({
          activeInternshipId: null,
          updatedAt: FieldValue.serverTimestamp()
        });
      }
      return { deleted: true };
    } catch (reason) {
      logger.error("Internship deletion did not finish", {
        requestId,
        internshipId,
        errorCode: errorCode(reason)
      });
      if (reason instanceof HttpsError) throw reason;
      throw new HttpsError(
        "internal",
        "Internship deletion did not finish. Some related records may already be removed; retry after checking the internship."
      );
    } finally {
      await releaseDeletionLock(lockRef, requestId);
    }
  }
);

export const generateTaskOverdueReminders = onSchedule(
  {
    schedule: "every day 09:00",
    timeZone: "UTC",
    region: "us-central1",
    retryCount: 2,
    memory: "256MiB",
    timeoutSeconds: 540
  },
  async () => {
    const today = new Date().toISOString().slice(0, 10);
    const taskSnapshots = await firestore.collectionGroup("tasks")
      .where("deletedAt", "==", null)
      .where("status", "in", ["todo", "inProgress", "blocked", "review"])
      .get();
    await Promise.all(taskSnapshots.docs.map(async (taskSnapshot) => {
      const pathParts = taskSnapshot.ref.path.split("/");
      if (pathParts.length !== 6) return;
      const userId = pathParts[1];
      const internshipId = pathParts[3];
      const taskId = pathParts[5];
      const data = taskSnapshot.data();
      const dueDate = typeof data.dueDate === "string" ? data.dueDate : "";
      if (!dueDate || dueDate >= today) return;

      const internshipSnapshot = await firestore.doc(`users/${userId}/internships/${internshipId}`).get();
      if (!internshipSnapshot.exists || internshipSnapshot.data()?.status !== "active") return;
      const [preferencesSnapshot, profileSnapshot] = await Promise.all([
        firestore.doc(`users/${userId}/notificationPreferences/current`).get(),
        firestore.doc(`users/${userId}`).get()
      ]);
      const preferences = preferencesSnapshot.data();
      if (preferences?.enabled === false
        || preferences?.categories?.tasks === false
        || preferences?.channels?.inApp === false) return;
      const timezone = profileSnapshot.data()?.timezone;
      if (isWithinQuietHours(
        new Date(),
        typeof timezone === "string" && timezone ? timezone : "UTC",
        preferences?.quietHours
      )) return;

      const notificationRef = firestore.doc(
        `users/${userId}/notifications/task-overdue-${taskId}-${dueDate}`
      );
      await firestore.runTransaction(async (transaction) => {
        const existing = await transaction.get(notificationRef);
        if (existing.exists) return;
        transaction.create(notificationRef, {
          userId,
          category: "tasks",
          type: "task_overdue",
          title: "Task overdue",
          message: `${typeof data.title === "string" ? data.title : "A task"} was due ${dueDate}.`,
          priority: "important",
          createdAt: FieldValue.serverTimestamp(),
          readAt: null,
          archivedAt: null,
          expiresAt: Timestamp.fromMillis(Date.now() + 30 * 24 * 60 * 60 * 1000),
          relatedEntityType: "task",
          relatedEntityId: taskId,
          actionUrl: `/tasks?taskId=${encodeURIComponent(taskId)}`
        });
      });
    }));
  }
);

export const generateAttendanceMissingCheckoutReminder = onSchedule(
  {
    schedule: "every 6 hours",
    timeZone: "UTC",
    region: "us-central1",
    retryCount: 2,
    memory: "256MiB",
    timeoutSeconds: 540
  },
  async () => {
    const days = await firestore.collectionGroup("attendanceDays")
      .where("activeSessionId", "!=", null)
      .get();
    await Promise.all(days.docs.map(async (daySnapshot) => {
      const pathParts = daySnapshot.ref.path.split("/");
      if (pathParts.length !== 6) return;
      const userId = pathParts[1];
      const internshipId = pathParts[3];
      const businessDate = pathParts[5];
      const [preferencesSnapshot, profileSnapshot] = await Promise.all([
        firestore.doc(`users/${userId}/notificationPreferences/current`).get(),
        firestore.doc(`users/${userId}`).get()
      ]);
      const preferences = preferencesSnapshot.data();
      if (preferences?.enabled === false
        || preferences?.categories?.attendance === false
        || preferences?.channels?.inApp === false) return;
      const timezone = profileSnapshot.data()?.timezone;
      if (isWithinQuietHours(
        new Date(),
        typeof timezone === "string" && timezone ? timezone : "UTC",
        preferences?.quietHours
      )) return;
      const notificationRef = firestore.doc(
        `users/${userId}/notifications/missing-checkout-${internshipId}-${businessDate}`
      );
      await firestore.runTransaction(async (transaction) => {
        const existing = await transaction.get(notificationRef);
        if (existing.exists) return;
        transaction.create(notificationRef, {
          userId,
          category: "attendance",
          type: "missing_checkout",
          title: "Attendance checkout is missing",
          message: `A work session started on ${businessDate} is still active.`,
          priority: "important",
          createdAt: FieldValue.serverTimestamp(),
          readAt: null,
          archivedAt: null,
          expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000),
          relatedEntityType: "attendance",
          relatedEntityId: businessDate,
          actionUrl: "/attendance"
        });
      });
    }));
  }
);

export const generateDailyJournalReminder = onSchedule(
  {
    schedule: "every day 09:00",
    timeZone: "UTC",
    region: "us-central1",
    retryCount: 2,
    memory: "256MiB",
    timeoutSeconds: 540
  },
  async () => {
    const activeInternships = await firestore.collectionGroup("internships")
      .where("status", "==", "active")
      .get();
    const utcYesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await Promise.all(activeInternships.docs.map(async (internshipSnapshot) => {
      const pathParts = internshipSnapshot.ref.path.split("/");
      if (pathParts.length !== 4) return;
      const userId = pathParts[1];
      const internshipId = pathParts[3];
      if (!userId || !internshipId) return;

      const [preferencesSnapshot, profileSnapshot] = await Promise.all([
        firestore.doc(`users/${userId}/notificationPreferences/current`).get(),
        firestore.doc(`users/${userId}`).get()
      ]);
      const preferences = preferencesSnapshot.data();
      const categoryEnabled = preferences?.enabled !== false
        && preferences?.categories?.journal !== false;
      if (!categoryEnabled || preferences?.channels?.inApp === false) return;

      const timezone = profileSnapshot.data()?.timezone;
      if (isWithinQuietHours(
        new Date(),
        typeof timezone === "string" && timezone ? timezone : "UTC",
        preferences?.quietHours
      )) return;
      let yesterday = utcYesterday;
      if (typeof timezone === "string" && timezone.length > 0) {
        yesterday = shiftDate(dateInTimezone(new Date(), timezone), -1);
      }
      const journalSnapshot = await firestore.doc(
        `users/${userId}/internships/${internshipId}/dailyLogs/${yesterday}`
      ).get();
      if (journalSnapshot.exists && journalSnapshot.data()?.deletedAt == null) return;

      const notificationId = `daily-diary-${yesterday}-${internshipId}`;
      const notificationRef = firestore.doc(`users/${userId}/notifications/${notificationId}`);
      await firestore.runTransaction(async (transaction) => {
        const existing = await transaction.get(notificationRef);
        if (existing.exists) return;
        transaction.create(notificationRef, {
          userId,
          category: "journal",
          type: "missing-daily-entry",
          title: "Yesterday's work diary is missing",
          message: "Open yesterday's diary, reconcile completed work, and record any remaining notes.",
          priority: "normal",
          createdAt: FieldValue.serverTimestamp(),
          readAt: null,
          archivedAt: null,
          expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000),
          relatedEntityType: "dailyLog",
          relatedEntityId: yesterday,
          actionUrl: `/journal?date=${yesterday}`
        });
      });
    }));
  }
);

export const createInternshipLifecycleNotification = onDocumentUpdated(
  {
    document: "users/{userId}/internships/{internshipId}",
    region: "us-central1",
    retry: true,
    maxInstances: 10
  },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    const userId = event.params.userId;
    const internshipId = event.params.internshipId;
    if (!before || !after || before.status === after.status) return;

    const transition = internshipLifecycleCopy(after.status, after.company);
    if (!transition) return;

    const preferencesSnapshot = await firestore
      .doc(`users/${userId}/notificationPreferences/current`)
      .get();
    const preferences = preferencesSnapshot.data();
    const categoryEnabled = preferences?.enabled !== false
      && preferences?.categories?.internship !== false;
    const createInAppNotification = categoryEnabled && preferences?.channels?.inApp !== false;
    const sendEmail = emailDeliveryEnabled.value()
      && categoryEnabled
      && preferences?.channels?.email === true;
    if (!createInAppNotification && !sendEmail) {
      return;
    }

    const revision = Number(after.revision);
    if (!Number.isInteger(revision) || revision < 1) {
      logger.error("Skipped lifecycle notification with invalid revision", { userId, internshipId });
      return;
    }

    const recipient = sendEmail ? await getVerifiedEmail(userId) : null;
    const notificationRef = firestore.doc(
      `users/${userId}/notifications/internship-${internshipId}-${revision}`
    );
    const email = recipient
      ? createNotificationEmail({
        userId,
        notificationId: notificationRef.id,
        recipient,
        title: transition.title,
        message: transition.message
      })
      : null;
    const emailRef = email ? firestore.doc(`mail/${email.id}`) : null;
    const deletionLockRef = firestore.doc(`_accountDeletionLocks/${userId}`);
    await firestore.runTransaction(async (transaction) => {
      const deletionLock = await transaction.get(deletionLockRef);
      if (deletionLock.exists) return;
      const existing = await transaction.get(notificationRef);
      const existingEmail = emailRef ? await transaction.get(emailRef) : null;
      if (createInAppNotification && !existing.exists) {
        transaction.create(notificationRef, {
          userId,
          category: "internship",
          type: transition.type,
          title: transition.title,
          message: transition.message,
          priority: transition.priority,
          createdAt: FieldValue.serverTimestamp(),
          readAt: null,
          archivedAt: null,
          expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1000),
          relatedEntityType: "internship",
          relatedEntityId: internshipId,
          actionUrl: "/"
        });
      }
      if (email && emailRef && !existingEmail?.exists) {
        transaction.create(emailRef, {
          ...email.data,
          createdAt: FieldValue.serverTimestamp(),
          expiresAt: Timestamp.fromMillis(Date.now() + 30 * 24 * 60 * 60 * 1000)
        });
      }
    });
  }
);

export const resolveTaskOverdueReminders = onDocumentUpdated(
  {
    document: "users/{userId}/internships/{internshipId}/tasks/{taskId}",
    region: "us-central1",
    retry: true,
    maxInstances: 10
  },
  async (event) => {
    const task = event.data?.after.data();
    if (!task || !isTaskReminderResolved(task)) return;

    const notifications = firestore.collection(`users/${event.params.userId}/notifications`);
    while (true) {
      const pending = await notifications
        .where("relatedEntityId", "==", event.params.taskId)
        .where("type", "==", "task_overdue")
        .where("archivedAt", "==", null)
        .limit(400)
        .get();
      if (pending.empty) return;

      const batch = firestore.batch();
      pending.docs.forEach((notification) => {
        batch.update(notification.ref, { archivedAt: FieldValue.serverTimestamp() });
      });
      await batch.commit();
    }
  }
);

export const updateNotificationUnreadCount = onDocumentWritten(
  {
    document: "users/{userId}/notifications/{notificationId}",
    region: "us-central1",
    retry: true,
    maxInstances: 10
  },
  async (event) => {
    const before = event.data?.before.exists ? event.data.before.data() : undefined;
    const after = event.data?.after.exists ? event.data.after.data() : undefined;
    const wasUnread = isUnreadNotification(before);
    const isUnread = isUnreadNotification(after);
    const delta = Number(isUnread) - Number(wasUnread);
    if (delta === 0) return;

    const userId = event.params.userId;
    const eventRef = firestore.doc(`users/${userId}/notificationCounterEvents/${event.id}`);
    const summaryRef = firestore.doc(`users/${userId}/notificationState/summary`);
    await firestore.runTransaction(async (transaction) => {
      const [processedEvent, summary] = await Promise.all([
        transaction.get(eventRef),
        transaction.get(summaryRef)
      ]);
      if (processedEvent.exists) return;

      const currentCount = Number(summary.get("unreadCount") ?? 0);
      transaction.create(eventRef, {
        processedAt: FieldValue.serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1000)
      });
      transaction.set(summaryRef, {
        unreadCount: currentCount + delta,
        updatedAt: FieldValue.serverTimestamp()
      }, { merge: true });
    });
  }
);

function dateInTimezone(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
}

function shiftDate(date: string, amount: number): string {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + amount);
  return shifted.toISOString().slice(0, 10);
}

function internshipLifecycleCopy(
  status: unknown,
  company: unknown
): { type: string; title: string; message: string; priority: "normal" | "important" } | null {
  const organization = typeof company === "string" && company.trim()
    ? company.trim()
    : "your organization";
  if (status === "active") {
    return {
      type: "internship_started",
      title: "Internship started",
      message: `Your internship at ${organization} is now active.`,
      priority: "important"
    };
  }
  if (status === "completed") {
    return {
      type: "internship_completed",
      title: "Internship completed",
      message: `Your internship at ${organization} has been marked complete.`,
      priority: "important"
    };
  }
  return null;
}

function isUnreadNotification(data: FirebaseFirestore.DocumentData | undefined): boolean {
  return Boolean(data) && data?.readAt == null && data?.archivedAt == null;
}

async function acquireDeletionLock(
  lockRef: FirebaseFirestore.DocumentReference,
  requestId: string
): Promise<void> {
  await firestore.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(lockRef);
    const lease = snapshot.get("leaseExpiresAt") as Timestamp | undefined;
    if (lease && lease.toMillis() > Date.now()) {
      throw new HttpsError("aborted", "Another account data operation is already running. Wait briefly, then try again.");
    }
    transaction.set(lockRef, {
      requestId,
      leaseExpiresAt: Timestamp.fromMillis(Date.now() + deletionLeaseMilliseconds),
      startedAt: FieldValue.serverTimestamp()
    });
  });
}

async function releaseDeletionLock(
  lockRef: FirebaseFirestore.DocumentReference,
  requestId: string
): Promise<void> {
  try {
    await firestore.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(lockRef);
      if (snapshot.exists && snapshot.get("requestId") === requestId) {
        transaction.delete(lockRef);
      }
    });
  } catch {
    logger.warn("Account deletion lock will expire automatically", { requestId });
  }
}

function isUserNotFound(reason: unknown): boolean {
  return typeof reason === "object"
    && reason !== null
    && "code" in reason
    && reason.code === "auth/user-not-found";
}

function errorCode(reason: unknown): string {
  return typeof reason === "object" && reason !== null && "code" in reason
    ? String(reason.code)
    : "unknown";
}

async function getVerifiedEmail(userId: string): Promise<string | null> {
  let user: Awaited<ReturnType<typeof auth.getUser>>;
  try {
    user = await auth.getUser(userId);
  } catch (reason) {
    if (!isUserNotFound(reason)) throw reason;
    logger.warn("Skipped notification email because the account no longer exists", { userId });
    return null;
  }
  if (!user.email || !user.emailVerified) {
    logger.warn("Skipped notification email because the account has no verified email address", { userId });
    return null;
  }
  return user.email;
}

async function deleteNotificationEmails(userId: string): Promise<void> {
  const mailCollection = firestore.collection("mail");
  while (true) {
    const pending = await mailCollection
      .where("notificationUserId", "==", userId)
      .limit(400)
      .get();
    if (pending.empty) return;
    const batch = firestore.batch();
    pending.docs.forEach((email) => batch.delete(email.ref));
    await batch.commit();
  }
}

async function deleteNotificationEmailsForNotifications(
  userId: string,
  notificationIds: readonly string[]
): Promise<void> {
  const mailCollection = firestore.collection("mail");
  for (let offset = 0; offset < notificationIds.length; offset += 30) {
    const notificationIdChunk = notificationIds.slice(offset, offset + 30);
    const emails = await mailCollection
      .where("notificationId", "in", notificationIdChunk)
      .get();
    const ownedEmails = emails.docs.filter((email) => email.get("notificationUserId") === userId);
    for (let batchOffset = 0; batchOffset < ownedEmails.length; batchOffset += 400) {
      const batch = firestore.batch();
      ownedEmails.slice(batchOffset, batchOffset + 400).forEach((email) => batch.delete(email.ref));
      await batch.commit();
    }
  }
}

async function deleteRelatedNotifications(
  userId: string,
  relatedEntityIds: readonly string[]
): Promise<string[]> {
  const notifications = firestore.collection(`users/${userId}/notifications`);
  const matching = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
  const uniqueIds = [...new Set(relatedEntityIds)];
  for (let offset = 0; offset < uniqueIds.length; offset += 30) {
    const idChunk = uniqueIds.slice(offset, offset + 30);
    const snapshot = await notifications.where("relatedEntityId", "in", idChunk).get();
    snapshot.docs.forEach((notification) => matching.set(notification.id, notification));
  }

  const documents = [...matching.values()];
  for (let offset = 0; offset < documents.length; offset += 400) {
    const batch = firestore.batch();
    documents.slice(offset, offset + 400).forEach((notification) => batch.delete(notification.ref));
    await batch.commit();
  }
  return documents.map((notification) => notification.id);
}

async function deleteStorageFiles(prefix: string): Promise<void> {
  const storageBucket = app.options.storageBucket;
  if (typeof storageBucket === "string" && storageBucket.trim()) {
    await getStorage(app).bucket(storageBucket).deleteFiles({ prefix });
  }
}
