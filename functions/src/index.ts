import { randomUUID } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { defineBoolean } from "firebase-functions/params";
import { onDocumentUpdated, onDocumentWritten } from "firebase-functions/v2/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { createNotificationEmail } from "./notificationEmail.js";

initializeApp();

const firestore = getFirestore();
const auth = getAuth();
const recentAuthenticationWindowSeconds = 5 * 60;
const deletionLeaseMilliseconds = 9 * 60 * 1000;
const emailDeliveryEnabled = defineBoolean("EMAIL_DELIVERY_ENABLED", { default: false });

export const deleteMyAccount = onCall(
  {
    region: "us-central1",
    timeoutSeconds: 540,
    memory: "1GiB",
    maxInstances: 10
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
    if (!isDeletionConfirmation(request.data)) {
      throw new HttpsError("invalid-argument", "Type DELETE to confirm account deletion.");
    }

    const requestId = randomUUID();
    const lockRef = firestore.doc(`_accountDeletionLocks/${uid}`);
    const userRef = firestore.doc(`users/${uid}`);
    await acquireDeletionLock(lockRef, requestId);

    try {
      await firestore.recursiveDelete(userRef);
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

function isRecentAuthentication(value: unknown): boolean {
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  const ageInSeconds = Date.now() / 1000 - value;
  return ageInSeconds >= 0 && ageInSeconds <= recentAuthenticationWindowSeconds;
}

function isDeletionConfirmation(value: unknown): boolean {
  return typeof value === "object"
    && value !== null
    && "confirmation" in value
    && value.confirmation === "DELETE";
}

async function acquireDeletionLock(
  lockRef: FirebaseFirestore.DocumentReference,
  requestId: string
): Promise<void> {
  await firestore.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(lockRef);
    const lease = snapshot.get("leaseExpiresAt") as Timestamp | undefined;
    if (lease && lease.toMillis() > Date.now()) {
      throw new HttpsError("aborted", "Account deletion is already running. Wait briefly, then try again.");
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
