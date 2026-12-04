import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import {
  Timestamp,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc
} from "firebase/firestore";

const projectId = "demo-internshipos-rules";
let testEnvironment;

before(async () => {
  const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
  testEnvironment = await initializeTestEnvironment({ projectId, firestore: { rules } });
});

beforeEach(async () => {
  await testEnvironment.clearFirestore();
});

after(async () => {
  await testEnvironment.cleanup();
});

function workspace(uid) {
  return testEnvironment.authenticatedContext(uid, {
    email: `${uid}@example.com`,
    email_verified: true
  }).firestore();
}

async function createProfile(db, uid) {
  await setDoc(doc(db, "users", uid), {
    uid,
    displayName: "Test User",
    email: `${uid}@example.com`,
    activeInternshipId: null,
    onboardingStatus: "pending",
    preferences: { theme: "light", trustedDeviceCache: false },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

function internshipRecord(overrides = {}) {
  return {
    company: "Example Company",
    logoURL: "",
    position: "Intern",
    department: "",
    location: "",
    type: "Internship",
    startDate: "2026-01-01",
    endDate: "2026-06-30",
    plannedEndDate: "2026-06-30",
    scheduledWeekdays: [1, 2, 3, 4, 5],
    workingHoursPerDay: 8,
    startTime: "09:00",
    endTime: "17:00",
    breakDurationMinutes: 0,
    timezone: "UTC",
    workArrangement: "onsite",
    supervisor: { name: "", email: "", phone: "" },
    universityCoordinator: { name: "", email: "", phone: "" },
    objectives: "",
    description: "",
    status: "notStarted",
    revision: 1,
    completedAt: null,
    actualEndDate: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides
  };
}

function dailyLogRecord(overrides = {}) {
  return {
    businessDate: "2026-12-04",
    timezone: "America/New_York",
    priorities: "Finish the report",
    accomplishments: "Completed the data review",
    learning: "Practiced chart accessibility",
    challenges: "",
    solutions: "",
    reflection: "",
    tomorrowFocus: "",
    status: "draft",
    revision: 1,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    deletedAt: null,
    ...overrides
  };
}

function taskRecord(overrides = {}) {
  return {
    searchTitle: "review report",
    title: "Review report",
    description: "",
    category: "Documentation",
    priority: "medium",
    startDate: "2026-12-01",
    dueDate: "2026-12-10",
    status: "todo",
    source: "self",
    assigner: "",
    instructions: "",
    expectedOutcome: "",
    evidenceLinks: [],
    notes: "",
    estimatedMinutes: null,
    parentTaskId: null,
    blockerIds: [],
    revision: 1,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    completedAt: null,
    deletedAt: null,
    ...overrides
  };
}

function activityRecord(taskId = null, overrides = {}) {
  return {
    workDate: "2026-12-04",
    timezone: "America/New_York",
    searchTitle: "report review",
    title: "Review report",
    category: "development",
    description: "Checked the report for accuracy",
    startAt: Timestamp.fromDate(new Date("2026-12-04T14:00:00.000Z")),
    endAt: Timestamp.fromDate(new Date("2026-12-04T15:00:00.000Z")),
    taskId,
    unplanned: false,
    meeting: null,
    revision: 1,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    deletedAt: null,
    ...overrides
  };
}

function attendanceDayRecord(overrides = {}) {
  return {
    businessDate: "2026-12-04",
    timezone: "America/New_York",
    dayType: "work",
    leaveType: "",
    note: "",
    activeSessionId: null,
    revision: 1,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides
  };
}

function notificationPreferencesRecord(overrides = {}) {
  return {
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
    channels: { inApp: true, email: false, push: false },
    quietHours: { enabled: false, start: "22:00", end: "08:00" },
    dailyDigest: { enabled: false, time: "08:00" },
    weeklyDigest: { enabled: false, day: 1, time: "08:00" },
    workingDays: [1, 2, 3, 4, 5],
    weekendReminders: false,
    advanceIntervalsMinutes: [1440, 60],
    preferredReminderTime: "09:00",
    updatedAt: serverTimestamp(),
    ...overrides
  };
}

async function createInternship(db, uid, id) {
  await setDoc(doc(db, "users", uid, "internships", id), internshipRecord());
}

function addStatusRevision(transaction, db, uid, internshipId, revision, before, after) {
  transaction.set(doc(db, "users", uid, "internships", internshipId, "revisions", String(revision)), {
    revision,
    actorUid: uid,
    reason: `Status changed to ${after.status}`,
    before,
    after: { ...after, revision },
    createdAt: serverTimestamp()
  });
}

test("users can only read and create records in their own workspace", async () => {
  const alice = workspace("alice");
  const bob = workspace("bob");
  await createProfile(alice, "alice");
  await createInternship(alice, "alice", "internship-1");

  await assertSucceeds(getDoc(doc(alice, "users", "alice", "internships", "internship-1")));
  await assertFails(getDoc(doc(bob, "users", "alice", "internships", "internship-1")));
  await assertFails(setDoc(
    doc(bob, "users", "alice", "internships", "forbidden"),
    internshipRecord({ company: "Not yours" })
  ));
});

test("profile edits are limited to validated, user-owned fields", async () => {
  const db = workspace("profile-owner");
  await createProfile(db, "profile-owner");
  const profileRef = doc(db, "users", "profile-owner");

  await assertSucceeds(runTransaction(db, async transaction => {
    transaction.update(profileRef, {
      displayName: "Updated Name",
      timezone: "Europe/London",
      updatedAt: serverTimestamp()
    });
  }));
  await assertSucceeds(updateDoc(profileRef, {
    "preferences.theme": "system",
    updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(profileRef, {
    "preferences.theme": "sepia",
    updatedAt: serverTimestamp()
  }));
  await assertFails(runTransaction(db, async transaction => {
    transaction.update(profileRef, {
      email: "someone-else@example.com",
      updatedAt: serverTimestamp()
    });
  }));
  await assertFails(runTransaction(db, async transaction => {
    transaction.update(profileRef, {
      unexpectedField: "not allowed",
      updatedAt: serverTimestamp()
    });
  }));
});

test("first-time onboarding status is created pending and can only be completed once", async () => {
  const db = workspace("onboarding-owner");
  await createProfile(db, "onboarding-owner");
  const profileRef = doc(db, "users", "onboarding-owner");

  await assertSucceeds(updateDoc(profileRef, {
    onboardingStatus: "complete",
    updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(profileRef, {
    onboardingStatus: "pending",
    updatedAt: serverTimestamp()
  }));
});

test("legal acceptance is append-only and scoped to the authenticated user", async () => {
  const uid = "new-user";
  const unverified = testEnvironment.authenticatedContext(uid, {
    email: `${uid}@example.com`,
    email_verified: false
  }).firestore();
  const termsRef = doc(unverified, "users", uid, "legalAcceptances", "terms-0.1.0");
  const acceptance = {
    userId: uid,
    documentId: "terms",
    documentVersion: "0.1.0",
    consentType: "terms_acceptance",
    acceptedAt: serverTimestamp()
  };

  await assertSucceeds(setDoc(termsRef, acceptance));
  await assertFails(updateDoc(termsRef, { documentVersion: "0.2.0" }));
  await assertFails(setDoc(
    doc(unverified, "users", uid, "legalAcceptances", "terms-invalid"),
    { ...acceptance, documentVersion: "invalid" }
  ));
  await assertFails(setDoc(
    doc(unverified, "users", uid, "legalAcceptances", "privacy-0.1.0"),
    { ...acceptance, documentId: "privacy" }
  ));
  await assertFails(setDoc(
    doc(unverified, "users", "someone-else", "legalAcceptances", "terms-0.1.0"),
    { ...acceptance, userId: "someone-else" }
  ));
});

test("rules allow at most one active internship and preserve completed history", async () => {
  const db = workspace("intern");
  await createProfile(db, "intern");
  await createInternship(db, "intern", "first");
  await createInternship(db, "intern", "second");
  await createInternship(db, "intern", "cancelled");
  const profileRef = doc(db, "users", "intern");
  const firstRef = doc(db, "users", "intern", "internships", "first");
  const secondRef = doc(db, "users", "intern", "internships", "second");
  const cancelledRef = doc(db, "users", "intern", "internships", "cancelled");

  await assertFails(updateDoc(firstRef, {
    company: "Untracked correction",
    revision: 2,
    updatedAt: serverTimestamp()
  }));

  await assertSucceeds(runTransaction(db, async transaction => {
    transaction.update(cancelledRef, { status: "cancelled", revision: 2, updatedAt: serverTimestamp() });
    addStatusRevision(transaction, db, "intern", "cancelled", 2,
      { status: "notStarted", revision: 1, completedAt: null },
      { status: "cancelled", completedAt: null });
  }));
  await assertFails(runTransaction(db, async transaction => {
    transaction.update(profileRef, { activeInternshipId: "cancelled", updatedAt: serverTimestamp() });
    transaction.update(cancelledRef, { status: "active", revision: 3, updatedAt: serverTimestamp() });
    addStatusRevision(transaction, db, "intern", "cancelled", 3,
      { status: "cancelled", revision: 2, completedAt: null },
      { status: "active", completedAt: null });
  }));

  await assertSucceeds(runTransaction(db, async transaction => {
    transaction.update(profileRef, { activeInternshipId: "first", updatedAt: serverTimestamp() });
    transaction.update(firstRef, { status: "active", revision: 2, updatedAt: serverTimestamp() });
    addStatusRevision(transaction, db, "intern", "first", 2,
      { status: "notStarted", revision: 1, completedAt: null },
      { status: "active", completedAt: null });
  }));

  await assertFails(runTransaction(db, async transaction => {
    transaction.update(profileRef, { activeInternshipId: "second", updatedAt: serverTimestamp() });
    transaction.update(secondRef, { status: "active", updatedAt: serverTimestamp() });
  }));

  await assertFails(runTransaction(db, async transaction => {
    transaction.update(profileRef, { activeInternshipId: null, updatedAt: serverTimestamp() });
    transaction.update(firstRef, {
      status: "completed",
      actualEndDate: "2025-12-31",
      revision: 3,
      completedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    addStatusRevision(transaction, db, "intern", "first", 3,
      { status: "active", revision: 2, completedAt: null },
      { status: "completed", completedAt: serverTimestamp(), actualEndDate: "2025-12-31" });
  }));

  await assertSucceeds(runTransaction(db, async transaction => {
    transaction.update(profileRef, { activeInternshipId: null, updatedAt: serverTimestamp() });
    transaction.update(firstRef, {
      status: "completed",
      actualEndDate: "2026-03-15",
      revision: 3,
      completedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    addStatusRevision(transaction, db, "intern", "first", 3,
      { status: "active", revision: 2, completedAt: null },
      { status: "completed", completedAt: serverTimestamp(), actualEndDate: "2026-03-15" });
  }));
  const completed = await assertSucceeds(getDoc(firstRef));
  assert.equal(completed.data().status, "completed");
  const completedAt = completed.data().completedAt;
  assert.equal(completed.data().actualEndDate, "2026-03-15");

  await assertSucceeds(runTransaction(db, async transaction => {
    transaction.update(firstRef, { status: "archived", revision: 4, updatedAt: serverTimestamp() });
    addStatusRevision(transaction, db, "intern", "first", 4,
      { status: "completed", revision: 3, completedAt, actualEndDate: "2026-03-15" },
      { status: "archived", completedAt, actualEndDate: "2026-03-15" });
  }));
  const archived = await assertSucceeds(getDoc(firstRef));
  assert.equal(archived.data().status, "archived");

  await assertSucceeds(runTransaction(db, async transaction => {
    transaction.update(profileRef, { activeInternshipId: "second", updatedAt: serverTimestamp() });
    transaction.update(secondRef, { status: "active", revision: 2, updatedAt: serverTimestamp() });
    addStatusRevision(transaction, db, "intern", "second", 2,
      { status: "notStarted", revision: 1, completedAt: null },
      { status: "active", completedAt: null });
  }));
  const preserved = await assertSucceeds(getDoc(firstRef));
  assert.equal(preserved.data().status, "archived");
});

test("unverified users cannot access private records", async () => {
  const unverified = testEnvironment.authenticatedContext("unverified", {
    email: "unverified@example.com",
    email_verified: false
  }).firestore();

  await assertFails(getDoc(doc(unverified, "users", "unverified")));
});

test("notifications are owner-scoped and clients can only update read or archive timestamps", async () => {
  const alice = workspace("notification-owner");
  const bob = workspace("notification-other");
  const notificationPath = ["users", "notification-owner", "notifications", "server-created"];
  const notificationRef = doc(alice, ...notificationPath);

  await testEnvironment.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), ...notificationPath), {
      userId: "notification-owner",
      category: "internship",
      type: "internship_started",
      title: "Internship started",
      message: "Your internship is active.",
      priority: "important",
      createdAt: Timestamp.now(),
      readAt: null,
      archivedAt: null,
      expiresAt: Timestamp.fromDate(new Date("2027-03-04T00:00:00.000Z")),
      relatedEntityType: "internship",
      relatedEntityId: "placement-1",
      actionUrl: "/"
    });
  });

  await assertSucceeds(getDoc(notificationRef));
  await assertFails(getDoc(doc(bob, ...notificationPath)));
  await assertFails(setDoc(doc(alice, ...notificationPath.slice(0, -1), "forged"), {
    userId: "notification-owner",
    title: "Forged"
  }));
  await assertSucceeds(updateDoc(notificationRef, { readAt: serverTimestamp() }));
  await assertFails(updateDoc(notificationRef, { title: "Forged title" }));
  await assertSucceeds(updateDoc(notificationRef, { archivedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(notificationRef, { readAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(notificationRef, { archivedAt: serverTimestamp() }));
  await assertSucceeds((await import("firebase/firestore")).deleteDoc(notificationRef));
});

test("notification preferences are owner-scoped and validated", async () => {
  const alice = workspace("preferences-owner");
  const bob = workspace("preferences-other");
  const preferencesRef = doc(alice, "users", "preferences-owner", "notificationPreferences", "current");

  await assertSucceeds(setDoc(preferencesRef, notificationPreferencesRecord()));
  await assertFails(getDoc(doc(bob, "users", "preferences-owner", "notificationPreferences", "current")));
  await assertSucceeds(updateDoc(preferencesRef, {
    "categories.internship": false,
    updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(preferencesRef, {
    "quietHours.start": "25:90",
    updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(preferencesRef, {
    unreviewedDeliveryProvider: "smtp",
    updatedAt: serverTimestamp()
  }));
  await assertSucceeds(updateDoc(preferencesRef, {
    "channels.email": true,
    updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(preferencesRef, {
    "channels.push": true,
    updatedAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(alice, "mail", "forged"), {
    to: "other@example.com",
    message: { subject: "Forged", text: "Not trusted" }
  }));
});

test("analytics records are owner-scoped, validated, and stored under an internship", async () => {
  const alice = workspace("analytics-owner");
  const bob = workspace("analytics-other");
  await createProfile(alice, "analytics-owner");
  await createInternship(alice, "analytics-owner", "internship-1");

  const internshipPath = ["users", "analytics-owner", "internships", "internship-1"];
  const taskRef = doc(alice, ...internshipPath, "tasks", "task-1");
  await assertSucceeds(setDoc(taskRef, taskRecord()));
  await assertFails(setDoc(
    doc(alice, "users", "analytics-owner", "internships", "missing", "tasks", "orphan"),
    taskRecord()
  ));

  const logRef = doc(alice, ...internshipPath, "dailyLogs", "2026-12-04");
  await assertSucceeds(setDoc(logRef, dailyLogRecord()));
  await assertFails(setDoc(
    doc(alice, ...internshipPath, "dailyLogs", "2026-12-05"),
    dailyLogRecord()
  ));
  await assertFails(updateDoc(logRef, {
    revision: 1,
    updatedAt: serverTimestamp()
  }));
  await assertSucceeds(updateDoc(logRef, {
    reflection: "A useful learning day",
    revision: 2,
    updatedAt: serverTimestamp()
  }));

  const activityRef = doc(alice, ...internshipPath, "activities", "activity-1");
  await assertSucceeds(setDoc(activityRef, activityRecord(taskRef.id)));
  await assertFails(setDoc(
    doc(alice, ...internshipPath, "activities", "invalid-activity"),
    activityRecord(null, {
      endAt: Timestamp.fromDate(new Date("2026-12-04T13:00:00.000Z"))
    })
  ));
  await assertFails(setDoc(
    doc(alice, ...internshipPath, "activities", "missing-task"),
    activityRecord("missing-task")
  ));
  await assertFails(getDoc(doc(bob, ...internshipPath, "tasks", "task-1")));

  const attendanceRef = doc(alice, ...internshipPath, "attendanceDays", "2026-12-04");
  await assertSucceeds(setDoc(attendanceRef, attendanceDayRecord()));
  await assertFails(updateDoc(attendanceRef, {
    note: "Corrected note",
    revision: 2,
    updatedAt: serverTimestamp()
  }));
  await assertFails(runTransaction(alice, async transaction => {
    transaction.update(attendanceRef, {
      note: "Corrected note",
      revision: 2,
      updatedAt: serverTimestamp()
    });
    transaction.set(doc(attendanceRef, "revisions", "2"), {
      revision: 2,
      actorUid: "analytics-owner",
      reason: "Clarified the workday record",
      before: {
        timezone: "America/New_York",
        dayType: "work",
        leaveType: "",
        note: "Not the original note"
      },
      after: {
        timezone: "America/New_York",
        dayType: "work",
        leaveType: "",
        note: "Corrected note",
        revision: 2
      },
      createdAt: serverTimestamp()
    });
  }));
  await assertSucceeds(runTransaction(alice, async transaction => {
    transaction.update(attendanceRef, {
      note: "Corrected note",
      revision: 2,
      updatedAt: serverTimestamp()
    });
    transaction.set(doc(attendanceRef, "revisions", "2"), {
      revision: 2,
      actorUid: "analytics-owner",
      reason: "Clarified the workday record",
      before: {
        timezone: "America/New_York",
        dayType: "work",
        leaveType: "",
        note: ""
      },
      after: {
        timezone: "America/New_York",
        dayType: "work",
        leaveType: "",
        note: "Corrected note",
        revision: 2
      },
      createdAt: serverTimestamp()
    });
  }));
  await assertFails(updateDoc(doc(attendanceRef, "revisions", "2"), {
    reason: "Edited audit history"
  }));
  const sessionRef = doc(alice, ...internshipPath, "attendanceDays", "2026-12-04", "sessions", "session-1");
  await assertSucceeds(runTransaction(alice, async transaction => {
    transaction.set(sessionRef, {
      checkInAt: Timestamp.fromDate(new Date(Date.now() - 60_000)),
      checkOutAt: null,
      activeBreakId: null,
      breaksCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    transaction.update(attendanceRef, {
      activeSessionId: "session-1",
      revision: 3,
      updatedAt: serverTimestamp()
    });
  }));
  await assertFails(updateDoc(sessionRef, {
    checkInAt: Timestamp.fromDate(new Date("2026-12-04T12:00:00.000Z")),
    updatedAt: serverTimestamp()
  }));
  const breakRef = doc(sessionRef, "breaks", "break-1");
  await assertSucceeds(runTransaction(alice, async transaction => {
    transaction.set(breakRef, {
      startAt: serverTimestamp(),
      endAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    transaction.update(sessionRef, {
      activeBreakId: "break-1",
      breaksCount: 1,
      updatedAt: serverTimestamp()
    });
  }));
  await assertFails(runTransaction(alice, async transaction => {
    transaction.update(sessionRef, {
      checkOutAt: Timestamp.fromDate(new Date("2026-12-04T21:00:00.000Z")),
      updatedAt: serverTimestamp()
    });
    transaction.update(attendanceRef, {
      activeSessionId: null,
      revision: 4,
      updatedAt: serverTimestamp()
    });
  }));
  await assertSucceeds(runTransaction(alice, async transaction => {
    transaction.update(breakRef, {
      endAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    transaction.update(sessionRef, {
      activeBreakId: null,
      updatedAt: serverTimestamp()
    });
  }));
  await assertSucceeds(runTransaction(alice, async transaction => {
    transaction.update(sessionRef, {
      checkOutAt: Timestamp.fromDate(new Date("2026-12-04T21:00:00.000Z")),
      updatedAt: serverTimestamp()
    });
    transaction.update(attendanceRef, {
      activeSessionId: null,
      revision: 4,
      updatedAt: serverTimestamp()
    });
  }));
});

test("dashboard goals, skills, reflections, and daily focus remain scoped to their owner", async () => {
  const alice = workspace("dashboard-owner");
  const bob = workspace("dashboard-other");
  await createProfile(alice, "dashboard-owner");
  await createInternship(alice, "dashboard-owner", "internship-1");
  const internshipPath = ["users", "dashboard-owner", "internships", "internship-1"];
  const skillRef = doc(alice, ...internshipPath, "skills", "skill-1");
  const goalRef = doc(alice, ...internshipPath, "goals", "goal-1");
  const reviewRef = doc(alice, ...internshipPath, "weeklyReviews", "2026-11-30");
  const focusRef = doc(alice, ...internshipPath, "dailyFocus", "2026-12-04");
  const eventRef = doc(alice, ...internshipPath, "events", "event-1");
  const feedbackRef = doc(alice, ...internshipPath, "feedback", "feedback-1");

  await assertSucceeds(setDoc(skillRef, {
    name: "Technical writing",
    startingLevel: 1,
    currentLevel: 2,
    targetLevel: 4,
    lastAssessedDate: "2026-12-04",
    revision: 1,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  await assertSucceeds(setDoc(goalRef, {
    title: "Improve technical writing",
    description: "Write clearer implementation notes.",
    targetDate: "2027-01-30",
    status: "active",
    milestones: [{ title: "Draft a guide", targetDate: "2026-12-20", completed: false }],
    revision: 1,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  await assertSucceeds(setDoc(reviewRef, {
    accomplishments: "Completed a code review.",
    learning: "Practiced writing clear notes.",
    challenges: "",
    improveNextWeek: "Ask for early feedback.",
    linkedJournalDates: ["2026-12-04"],
    linkedGoalIds: ["goal-1"],
    linkedSkillIds: ["skill-1"],
    revision: 1,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  await assertSucceeds(setDoc(focusRef, {
    businessDate: "2026-12-04",
    taskIds: ["task-1"],
    revision: 1,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  await assertSucceeds(setDoc(eventRef, {
    title: "Midpoint evaluation",
    date: "2026-12-18",
    type: "evaluation",
    revision: 1,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  await assertSucceeds(setDoc(feedbackRef, {
    date: "2026-12-04",
    from: "Supervisor",
    comment: "Clear progress update.",
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));

  await assertFails(getDoc(doc(bob, ...internshipPath, "skills", "skill-1")));
  await assertFails(getDoc(doc(bob, ...internshipPath, "weeklyReviews", "2026-11-30")));
  await assertFails(getDoc(doc(bob, ...internshipPath, "events", "event-1")));
  await assertFails(getDoc(doc(bob, ...internshipPath, "feedback", "feedback-1")));
  await assertFails(setDoc(doc(alice, ...internshipPath, "skills", "invalid"), {
    name: "Invalid level",
    startingLevel: 0,
    currentLevel: 6,
    targetLevel: 5,
    lastAssessedDate: null,
    revision: 1,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(alice, ...internshipPath, "dailyFocus", "2026-12-05"), {
    businessDate: "2026-12-04",
    taskIds: [],
    revision: 1,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(alice, ...internshipPath, "events", "invalid"), {
    title: "Invalid event",
    date: "2026-12-04",
    type: "social",
    revision: 1,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(feedbackRef, { comment: "Edited feedback" }));
});

test("internship workspace records are owner-scoped and validated", async () => {
  const alice = workspace("internship-detail-owner");
  const bob = workspace("internship-detail-other");
  await createProfile(alice, "internship-detail-owner");
  await createInternship(alice, "internship-detail-owner", "placement");
  const base = ["users", "internship-detail-owner", "internships", "placement"];
  const objectiveRef = doc(alice, ...base, "objectives", "objective-1");
  const responsibilityRef = doc(alice, ...base, "responsibilities", "responsibility-1");
  const contactRef = doc(alice, ...base, "contacts", "contact-1");
  const milestoneRef = doc(alice, ...base, "milestones", "milestone-1");
  const exceptionRef = doc(alice, ...base, "scheduleExceptions", "exception-1");
  const reviewRef = doc(alice, ...base, "reviews", "review-1");
  const timestamps = { revision: 1, schemaVersion: 1, createdAt: serverTimestamp(), updatedAt: serverTimestamp() };

  await assertSucceeds(setDoc(objectiveRef, {
    title: "Ship the project demo",
    description: "Deliver a tested demo.",
    category: "Project delivery",
    priority: "high",
    startDate: "2026-01-01",
    targetDate: "2026-02-01",
    status: "inProgress",
    progress: 40,
    relatedSkillIds: [],
    relatedGoalIds: [],
    relatedTaskIds: [],
    relatedJournalDates: [],
    ...timestamps
  }));
  await assertSucceeds(setDoc(responsibilityRef, {
    title: "Maintain deployment notes",
    description: "",
    category: "Documentation",
    expectedOutcome: "Keep release notes up to date.",
    actualAccomplishment: "Published the first release notes.",
    startDate: "2026-01-01",
    status: "active",
    relatedTaskIds: [],
    relatedAchievementIds: [],
    ...timestamps
  }));
  await assertSucceeds(setDoc(contactRef, {
    name: "Mentor",
    position: "Engineer",
    department: "",
    email: "",
    phone: "",
    notes: "",
    ...timestamps
  }));
  await assertSucceeds(setDoc(milestoneRef, {
    title: "First release",
    date: "2026-02-01",
    type: "project",
    notes: "",
    goalId: null,
    ...timestamps
  }));
  await assertSucceeds(setDoc(exceptionRef, {
    date: "2026-02-02",
    type: "holiday",
    note: "Office closed.",
    ...timestamps
  }));
  await assertSucceeds(setDoc(reviewRef, {
    date: "2026-02-03",
    type: "midpoint",
    from: "Supervisor",
    comment: "Strong progress on the project.",
    nextSteps: "Present the implementation.",
    relatedGoalIds: [],
    ...timestamps
  }));

  await assertFails(getDoc(doc(bob, ...base, "objectives", "objective-1")));
  await assertFails(getDoc(doc(bob, ...base, "scheduleExceptions", "exception-1")));
  await assertFails(getDoc(doc(bob, ...base, "reviews", "review-1")));
  await assertFails(setDoc(doc(alice, ...base, "scheduleExceptions", "invalid"), {
    date: "not-a-date",
    type: "holiday",
    note: "",
    ...timestamps
  }));
  await assertFails(setDoc(doc(alice, ...base, "reviews", "invalid"), {
    date: "2026-02-03",
    type: "midpoint",
    from: "",
    comment: "x".repeat(3001),
    nextSteps: "",
    relatedGoalIds: [],
    ...timestamps
  }));
  await assertFails(setDoc(doc(alice, ...base, "objectives", "invalid"), {
    title: "Progress mismatch",
    description: "",
    category: "",
    priority: "medium",
    startDate: "2026-01-01",
    targetDate: "2026-02-01",
    status: "completed",
    progress: 20,
    relatedSkillIds: [],
    relatedGoalIds: [],
    relatedTaskIds: [],
    relatedJournalDates: [],
    ...timestamps
  }));
  await assertSucceeds(runTransaction(alice, async transaction => {
    transaction.update(objectiveRef, { progress: 50, revision: 2, updatedAt: serverTimestamp() });
  }));
});

test("internship schedule is validated and original planned end date is preserved", async () => {
  const db = workspace("schedule-owner");
  await createProfile(db, "schedule-owner");
  const internshipRef = doc(db, "users", "schedule-owner", "internships", "placement");
  await assertFails(setDoc(internshipRef, internshipRecord({ endTime: "08:00" })));
  await createInternship(db, "schedule-owner", "placement");
  await assertSucceeds(runTransaction(db, async transaction => {
    transaction.update(internshipRef, {
      location: "Main office",
      workingHoursPerDay: 7.5,
      revision: 2,
      updatedAt: serverTimestamp()
    });
    transaction.set(doc(db, "users", "schedule-owner", "internships", "placement", "revisions", "2"), {
      revision: 2,
      actorUid: "schedule-owner",
      reason: "Updated schedule details",
      before: {},
      after: {},
      createdAt: serverTimestamp()
    });
  }));
  await assertFails(runTransaction(db, async transaction => {
    transaction.update(internshipRef, {
      company: "Updated company",
      plannedEndDate: "2026-07-30",
      revision: 2,
      updatedAt: serverTimestamp()
    });
    transaction.set(doc(db, "users", "schedule-owner", "internships", "placement", "revisions", "2"), {
      revision: 2,
      actorUid: "schedule-owner",
      reason: "Attempt to rewrite the original plan",
      before: {},
      after: {},
      createdAt: serverTimestamp()
    });
  }));
});
