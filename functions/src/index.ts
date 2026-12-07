import { randomUUID } from "node:crypto";
import { createHash, randomBytes } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { logger } from "firebase-functions";
import { defineBoolean, defineSecret, defineString } from "firebase-functions/params";
import { onDocumentUpdated, onDocumentWritten, onDocumentCreated } from "firebase-functions/v2/firestore";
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
const appBaseUrl = defineString("APP_BASE_URL");
const resendApiKey = defineSecret("RESEND_API_KEY");
const emailFrom = defineString("EMAIL_FROM", { default: "InternshipOS <team@notify.internshipos.sahanpramuditha.com>" });

export const deliverQueuedEmail = onDocumentCreated(
  { document: "mail/{mailId}", region: "us-central1", retry: true, maxInstances: 5, secrets: [resendApiKey] },
  async (event) => {
    const email = event.data?.data();
    if (!email) return;
    const recipient = typeof email.to === "string" ? email.to : Array.isArray(email.to) && typeof email.to[0] === "string" ? email.to[0] : "";
    const message = email.message as { subject?: unknown; text?: unknown; html?: unknown } | undefined;
    if (!recipient || typeof message?.subject !== "string" || typeof message.text !== "string") {
      await event.data?.ref.update({ deliveryStatus: "failed", deliveryError: "invalid_message", deliveryUpdatedAt: FieldValue.serverTimestamp() });
      logger.error("Skipped malformed queued email", { mailId: event.params.mailId });
      return;
    }
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey.value()}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `internshipos-mail/${event.params.mailId}`
      },
      body: JSON.stringify({
        from: emailFrom.value(),
        to: [recipient],
        subject: message.subject,
        text: message.text,
        ...(typeof message.html === "string" ? { html: message.html } : {})
      })
    });
    const result = await response.json().catch(() => ({})) as { id?: unknown; name?: unknown };
    if (!response.ok) {
      const errorName = typeof result.name === "string" ? result.name.slice(0, 80) : `http_${response.status}`;
      if (response.status === 429 || response.status >= 500) throw new Error(`Resend temporary error: ${errorName}`);
      await event.data?.ref.update({ deliveryStatus: "failed", deliveryError: errorName, deliveryUpdatedAt: FieldValue.serverTimestamp() });
      logger.error("Queued email rejected by provider", { mailId: event.params.mailId, error: errorName });
      return;
    }
    await event.data?.ref.update({ deliveryStatus: "sent", providerMessageId: typeof result.id === "string" ? result.id : null, sentAt: FieldValue.serverTimestamp(), deliveryUpdatedAt: FieldValue.serverTimestamp() });
    logger.info("Queued email delivered", { mailId: event.params.mailId });
  }
);

export const inviteTeamMember = onCall({ region: "us-central1", maxInstances: 5 }, async (request) => {
  const uid = requireVerifiedTeamUser(request.auth?.uid, request.auth?.token.email_verified);
  const { teamId, email: rawEmail, role: rawRole } = request.data ?? {};
  if (!isValidTeamId(teamId)) throw new HttpsError("invalid-argument", "Choose a valid team.");
  const email = normalizeTeamEmail(rawEmail);
  const role = rawRole === "admin" || rawRole === "member" || rawRole === "viewer" ? rawRole : null;
  if (!email || !role) throw new HttpsError("invalid-argument", "Enter an email address and a valid team role.");
  const teamRef = firestore.doc(`teams/${teamId}`);
  const memberRef = teamRef.collection("members").doc(uid);
  const [team, actor] = await Promise.all([teamRef.get(), memberRef.get()]);
  if (!team.exists || !actor.exists || actor.get("status") !== "active" || !["owner", "admin"].includes(actor.get("role"))) {
    throw new HttpsError("permission-denied", "Only team owners and admins can invite people.");
  }
  if (actor.get("role") === "admin" && role === "admin") throw new HttpsError("permission-denied", "Only the owner can invite another admin.");
  let existingUser;
  try { existingUser = await auth.getUserByEmail(email); } catch (reason) { if (!isUserNotFound(reason)) throw reason; }
  if (existingUser?.emailVerified && existingUser.uid === uid) throw new HttpsError("failed-precondition", "You are already the owner of this team.");
  if (existingUser) {
    const existingMember = await teamRef.collection("members").doc(existingUser.uid).get();
    if (existingMember.exists && existingMember.get("status") === "active") throw new HttpsError("already-exists", "That person is already a team member.");
  }
  if (existingUser && !existingUser.emailVerified) throw new HttpsError("failed-precondition", "The invitee must verify their account email before joining.");
  const pending = await teamRef.collection("invitations").where("status", "==", "pending").where("expiresAt", ">", Timestamp.now()).limit(20).get();
  if (pending.size >= 20) throw new HttpsError("resource-exhausted", "This team has reached its pending invitation limit.");
  const token = randomBytes(32).toString("base64url");
  const inviteRef = teamRef.collection("invitations").doc();
  let configuredAppUrl: URL;
  try { configuredAppUrl = new URL(appBaseUrl.value()); } catch { throw new HttpsError("failed-precondition", "Set APP_BASE_URL to the public InternshipOS site URL before sending invitations."); }
  if (configuredAppUrl.protocol !== "https:" && configuredAppUrl.hostname !== "localhost") throw new HttpsError("failed-precondition", "APP_BASE_URL must use HTTPS.");
  const inviteUrl = `${configuredAppUrl.toString().replace(/\/$/, "")}/teams/accept?token=${encodeURIComponent(token)}`;
  const mailRef = firestore.collection("mail").doc(`team-invite-${inviteRef.id}`);
  const inviteBatch = firestore.batch();
  inviteBatch.create(inviteRef, {
    email, role, tokenHash: createHash("sha256").update(token).digest("hex"), invitedBy: uid,
    status: "pending", createdAt: FieldValue.serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000)
  });
  inviteBatch.create(mailRef, {
    teamInvitationId: inviteRef.id, teamId, to: email,
    message: { subject: `Join ${String(team.get("name") ?? "a team")} on InternshipOS`, text: `You have been invited to join ${String(team.get("name") ?? "a team")} as a ${role}. Sign in with this email address and accept the invitation: ${inviteUrl}\n\nThis link expires in 7 days.` },
    createdAt: FieldValue.serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000)
  });
  await inviteBatch.commit();
  return { invitationId: inviteRef.id, expiresInDays: 7 };
});

export const acceptTeamInvitation = onCall({ region: "us-central1", maxInstances: 5 }, async (request) => {
  const uid = requireVerifiedTeamUser(request.auth?.uid, request.auth?.token.email_verified);
  const token = typeof request.data?.token === "string" ? request.data.token : "";
  if (token.length < 32 || token.length > 128) throw new HttpsError("invalid-argument", "This invitation link is invalid.");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const matches = await firestore.collectionGroup("invitations").where("tokenHash", "==", tokenHash).limit(2).get();
  if (matches.size !== 1) throw new HttpsError("not-found", "This invitation is invalid or has already been used.");
  const invitation = matches.docs[0]!;
  const teamRef = invitation.ref.parent.parent;
  if (!teamRef) throw new HttpsError("not-found", "The team invitation could not be found.");
  const user = await auth.getUser(uid);
  const memberRef = teamRef.collection("members").doc(uid);
  const userMemberRef = firestore.doc(`users/${uid}/teamMemberships/${teamRef.id}`);
  const userProfileRef = firestore.doc(`users/${uid}`);
  await firestore.runTransaction(async (transaction) => {
    const [inviteSnapshot, teamSnapshot, memberSnapshot, profileSnapshot] = await Promise.all([
      transaction.get(invitation.ref), transaction.get(teamRef), transaction.get(memberRef), transaction.get(userProfileRef)
    ]);
    if (!inviteSnapshot.exists || inviteSnapshot.get("status") !== "pending" || inviteSnapshot.get("expiresAt").toMillis() <= Date.now()) {
      throw new HttpsError("failed-precondition", "This invitation has expired or has already been used.");
    }
    if (!user.email || user.email.toLowerCase() !== String(inviteSnapshot.get("email")).toLowerCase()) {
      throw new HttpsError("permission-denied", "Sign in with the email address this invitation was sent to.");
    }
    if (!teamSnapshot.exists || teamSnapshot.get("status") !== "active") throw new HttpsError("not-found", "This team is no longer available.");
    if (memberSnapshot.exists && memberSnapshot.get("status") === "active") throw new HttpsError("already-exists", "You are already a member of this team.");
    if (!profileSnapshot.exists) throw new HttpsError("failed-precondition", "Finish setting up your InternshipOS profile first.");
    const role = inviteSnapshot.get("role");
    if (!["admin", "member", "viewer"].includes(role)) throw new HttpsError("failed-precondition", "This invitation has an invalid role.");
    transaction.set(memberRef, { role, status: "active", displayName: String(profileSnapshot.get("displayName") ?? user.displayName ?? "Team member"), email: user.email, joinedAt: FieldValue.serverTimestamp(), invitedBy: inviteSnapshot.get("invitedBy") });
    transaction.set(userMemberRef, { teamId: teamRef.id, teamName: teamSnapshot.get("name"), role, joinedAt: FieldValue.serverTimestamp() });
    transaction.update(invitation.ref, { status: "accepted", acceptedBy: uid, acceptedAt: FieldValue.serverTimestamp(), tokenHash: FieldValue.delete() });
  });
  return { teamId: teamRef.id };
});

export const manageTeamMember = onCall({ region: "us-central1", maxInstances: 5 }, async (request) => {
  const uid = requireVerifiedTeamUser(request.auth?.uid, request.auth?.token.email_verified);
  const { teamId, memberUid, action, role } = request.data ?? {};
  if (!isValidTeamId(teamId) || typeof memberUid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(memberUid)) throw new HttpsError("invalid-argument", "Choose a valid team member.");
  const teamRef = firestore.doc(`teams/${teamId}`);
  const memberRef = teamRef.collection("members").doc(memberUid);
  const actorRef = teamRef.collection("members").doc(uid);
  const [team, actor, member] = await Promise.all([teamRef.get(), actorRef.get(), memberRef.get()]);
  if (!team.exists || !actor.exists || actor.get("status") !== "active" || !["owner", "admin"].includes(actor.get("role"))) throw new HttpsError("permission-denied", "Only team owners and admins can manage members.");
  if (!member.exists || member.get("status") !== "active") throw new HttpsError("not-found", "That active team member could not be found.");
  if (memberUid === team.get("ownerUid")) throw new HttpsError("failed-precondition", "The team owner cannot be removed or demoted. Transfer ownership first.");
  if (actor.get("role") === "admin" && member.get("role") === "admin") throw new HttpsError("permission-denied", "Only the owner can manage an admin.");
  if (action === "role") {
    if (role !== "admin" && role !== "member" && role !== "viewer") throw new HttpsError("invalid-argument", "Choose admin, member, or viewer.");
    if (actor.get("role") !== "owner" && role === "admin") throw new HttpsError("permission-denied", "Only the owner can promote an admin.");
    await firestore.runTransaction(async (transaction) => {
      const latest = await transaction.get(memberRef);
      if (!latest.exists || latest.get("status") !== "active") throw new HttpsError("not-found", "That member is no longer active.");
      transaction.update(memberRef, { role });
      transaction.update(firestore.doc(`users/${memberUid}/teamMemberships/${teamId}`), { role });
    });
    return { updated: true };
  }
  if (action === "remove") {
    if (await hasOpenTeamTasksAssigned(teamId, memberUid)) throw new HttpsError("failed-precondition", "Reassign this member’s open tasks before removing them.");
    await firestore.runTransaction(async (transaction) => {
      const latest = await transaction.get(memberRef);
      if (!latest.exists || latest.get("status") !== "active") throw new HttpsError("not-found", "That member is no longer active.");
      transaction.update(memberRef, { status: "removed", removedAt: FieldValue.serverTimestamp(), removedBy: uid });
      transaction.delete(firestore.doc(`users/${memberUid}/teamMemberships/${teamId}`));
    });
    return { removed: true };
  }
  throw new HttpsError("invalid-argument", "Choose a valid member action.");
});

export const transferTeamOwnership = onCall({ region: "us-central1", maxInstances: 5 }, async (request) => {
  const uid = requireVerifiedTeamUser(request.auth?.uid, request.auth?.token.email_verified);
  const { teamId, newOwnerUid } = request.data ?? {};
  if (!isValidTeamId(teamId) || typeof newOwnerUid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(newOwnerUid) || newOwnerUid === uid) throw new HttpsError("invalid-argument", "Choose another active member as the new owner.");
  const teamRef = firestore.doc(`teams/${teamId}`);
  const oldOwnerRef = teamRef.collection("members").doc(uid);
  const nextOwnerRef = teamRef.collection("members").doc(newOwnerUid);
  await firestore.runTransaction(async (transaction) => {
    const [team, oldOwner, nextOwner] = await Promise.all([transaction.get(teamRef), transaction.get(oldOwnerRef), transaction.get(nextOwnerRef)]);
    if (!team.exists || team.get("ownerUid") !== uid || !oldOwner.exists || oldOwner.get("role") !== "owner" || oldOwner.get("status") !== "active") throw new HttpsError("permission-denied", "Only the current team owner can transfer ownership.");
    if (!nextOwner.exists || nextOwner.get("status") !== "active") throw new HttpsError("failed-precondition", "The new owner must already be an active team member.");
    transaction.update(teamRef, { ownerUid: newOwnerUid, updatedAt: FieldValue.serverTimestamp() });
    transaction.update(oldOwnerRef, { role: "admin" });
    transaction.update(nextOwnerRef, { role: "owner" });
    transaction.update(firestore.doc(`users/${uid}/teamMemberships/${teamId}`), { role: "admin" });
    transaction.update(firestore.doc(`users/${newOwnerUid}/teamMemberships/${teamId}`), { role: "owner" });
  });
  return { transferred: true };
});

export const revokeTeamInvitation = onCall({ region: "us-central1", maxInstances: 5 }, async (request) => {
  const uid = requireVerifiedTeamUser(request.auth?.uid, request.auth?.token.email_verified);
  const { teamId, invitationId } = request.data ?? {};
  if (!isValidTeamId(teamId) || typeof invitationId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(invitationId)) throw new HttpsError("invalid-argument", "Choose a valid invitation.");
  const teamRef = firestore.doc(`teams/${teamId}`);
  const [actor, invitation] = await Promise.all([
    teamRef.collection("members").doc(uid).get(),
    teamRef.collection("invitations").doc(invitationId).get()
  ]);
  if (!actor.exists || actor.get("status") !== "active" || !["owner", "admin"].includes(actor.get("role"))) throw new HttpsError("permission-denied", "Only team owners and admins can revoke invitations.");
  if (actor.get("role") === "admin" && invitation.exists && invitation.get("role") === "admin") throw new HttpsError("permission-denied", "Only the owner can revoke an admin invitation.");
  if (!invitation.exists || invitation.get("status") !== "pending") throw new HttpsError("not-found", "That pending invitation could not be found.");
  await invitation.ref.update({ status: "revoked", revokedBy: uid, revokedAt: FieldValue.serverTimestamp(), tokenHash: FieldValue.delete() });
  return { revoked: true };
});

export const recordTeamTaskCreation = onDocumentCreated({ document: "teams/{teamId}/projects/{projectId}/tasks/{taskId}", region: "us-central1" }, async (event) => {
  const task = event.data?.data(); if (!task) return;
  await writeTeamTaskActivity(event.params.teamId, event.params.projectId, event.params.taskId, event.id, String(task.reporterUid ?? "system"), "created", { title: task.title });
});

export const recordTeamTaskChanges = onDocumentUpdated({ document: "teams/{teamId}/projects/{projectId}/tasks/{taskId}", region: "us-central1" }, async (event) => {
  const before = event.data?.before.data(); const after = event.data?.after.data(); if (!before || !after) return;
  const changes: Record<string, { before: unknown; after: unknown }> = {};
  for (const key of ["title", "description", "status", "priority", "assigneeUid", "dueDate"]) if (before[key] !== after[key]) changes[key] = { before: before[key] ?? null, after: after[key] ?? null };
  if (!Object.keys(changes).length) return;
  await writeTeamTaskActivity(event.params.teamId, event.params.projectId, event.params.taskId, event.id, String(after.updatedBy ?? after.reporterUid ?? "system"), "updated", changes);
  if (before.assigneeUid !== after.assigneeUid && typeof after.assigneeUid === "string" && after.assigneeUid !== after.updatedBy) {
    await createTeamAssignmentNotification(after.assigneeUid, event.params.teamId, event.params.projectId, event.params.taskId, String(after.title ?? "Team task"), Number(after.revision ?? 1));
  }
});

export const recordTeamTaskComment = onDocumentCreated({ document: "teams/{teamId}/projects/{projectId}/tasks/{taskId}/comments/{commentId}", region: "us-central1" }, async (event) => {
  const comment = event.data?.data(); if (!comment) return;
  await writeTeamTaskActivity(event.params.teamId, event.params.projectId, event.params.taskId, `comment-${event.id}`, String(comment.actorUid ?? "system"), "commented", { commentId: event.params.commentId, text: comment.text });
  const taskRef = firestore.doc(`teams/${event.params.teamId}/projects/${event.params.projectId}/tasks/${event.params.taskId}`);
  const task = await taskRef.get();
  if (!task.exists) return;
  const actorUid = String(comment.actorUid ?? "");
  const recipients = new Set([task.get("reporterUid"), task.get("assigneeUid")].filter((id): id is string => typeof id === "string" && id.length > 0 && id !== actorUid));
  await Promise.all([...recipients].map((userId) => createTeamNotification(userId, `team-comment-${event.params.commentId}`, "A teammate commented on a task", String(task.get("title") ?? "Team task"), event.params.teamId, event.params.projectId, event.params.taskId)));
});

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
      await detachAccountFromTeams(uid);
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
      if (reason instanceof HttpsError) throw reason;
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

function requireVerifiedTeamUser(uid: unknown, emailVerified: unknown): string {
  if (typeof uid !== "string" || !uid) throw new HttpsError("unauthenticated", "Sign in to continue.");
  if (emailVerified !== true) throw new HttpsError("permission-denied", "Verify your email before using team collaboration.");
  return uid;
}

async function detachAccountFromTeams(uid: string): Promise<void> {
  const memberships = await firestore.collection(`users/${uid}/teamMemberships`).get();
  const teamSnapshots = await Promise.all(memberships.docs.map((membership) => firestore.doc(`teams/${membership.id}`).get()));
  if (teamSnapshots.some((team) => team.exists && team.get("ownerUid") === uid && team.get("status") === "active")) {
    throw new HttpsError("failed-precondition", "Transfer ownership or close your teams before deleting this account.");
  }
  for (const membership of memberships.docs) {
    if (await hasOpenTeamTasksAssigned(membership.id, uid)) throw new HttpsError("failed-precondition", "Ask a team admin to reassign your open team tasks before deleting this account.");
  }
  const batch = firestore.batch();
  memberships.docs.forEach((membership, index) => {
    const team = teamSnapshots[index];
    if (team?.exists) batch.set(team.ref.collection("members").doc(uid), { status: "removed", removedAt: FieldValue.serverTimestamp(), removedBy: uid }, { merge: true });
    batch.delete(membership.ref);
  });
  await batch.commit();
}

async function hasOpenTeamTasksAssigned(teamId: string, uid: string): Promise<boolean> {
  const projects = await firestore.collection(`teams/${teamId}/projects`).limit(100).get();
  if (projects.size === 100) return true;
  for (const project of projects.docs) {
    const tasks = await project.ref.collection("tasks")
      .where("assigneeUid", "==", uid)
      .where("status", "in", ["todo", "inProgress", "review"])
      .limit(1)
      .get();
    if (!tasks.empty) return true;
  }
  return false;
}

function isValidTeamId(teamId: unknown): teamId is string {
  return typeof teamId === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(teamId);
}

function normalizeTeamEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

async function writeTeamTaskActivity(teamId: string, projectId: string, taskId: string, eventId: string, actorUid: string, type: string, changes: Record<string, unknown>): Promise<void> {
  const activityRef = firestore.doc(`teams/${teamId}/projects/${projectId}/tasks/${taskId}/activity/${eventId}`);
  await activityRef.create({ actorUid, type, changes, createdAt: FieldValue.serverTimestamp() }).catch((reason: unknown) => {
    if (errorCode(reason) !== "already-exists") throw reason;
  });
}

async function createTeamAssignmentNotification(userId: string, teamId: string, projectId: string, taskId: string, taskTitle: string, revision: number): Promise<void> {
  await createTeamNotification(userId, `team-task-${taskId}-assigned-${revision}`, "A task was assigned to you", taskTitle, teamId, projectId, taskId);
}

async function createTeamNotification(userId: string, notificationId: string, title: string, message: string, teamId: string, projectId: string, taskId: string): Promise<void> {
  const [preferencesSnapshot, lockSnapshot] = await Promise.all([
    firestore.doc(`users/${userId}/notificationPreferences/current`).get(),
    firestore.doc(`_accountDeletionLocks/${userId}`).get()
  ]);
  if (lockSnapshot.exists) return;
  const preferences = preferencesSnapshot.data();
  if (preferences?.enabled === false || preferences?.categories?.tasks === false || preferences?.channels?.inApp === false) return;
  const notificationRef = firestore.doc(`users/${userId}/notifications/${notificationId}`);
  await notificationRef.create({
    userId, category: "tasks", type: notificationId.includes("comment") ? "team_task_commented" : "team_task_assigned", title,
    message, priority: "normal", createdAt: FieldValue.serverTimestamp(), readAt: null, archivedAt: null,
    expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1000), relatedEntityType: "teamTask",
    relatedEntityId: taskId, actionUrl: `/teams/${teamId}/projects/${projectId}`
  }).catch((reason: unknown) => { if (errorCode(reason) !== "already-exists" && errorCode(reason) !== "6") throw reason; });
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
