import { expect, test } from "@playwright/test";
import { deleteApp, getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, createUserWithEmailAndPassword, sendEmailVerification, signInWithEmailAndPassword, getAuth, type User } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";
import { completeOnboarding } from "../../src/features/onboarding/onboardingService";
import { defaultNotificationPreferences } from "../../src/features/notifications/notificationService";
import { ensureUserProfile } from "../../src/features/auth/profile";
import { saveInternship, transitionInternship } from "../../src/features/internship/internshipService";
import {
  createActivity,
  createManualAttendanceSession,
  createTask,
  recordAttendanceDay,
  saveDailyLog,
  updateTaskStatus,
  type DailyLog,
  type TaskInput
} from "../../src/features/productivity/productivityService";
import { listTasks } from "../../src/features/productivity/productivityService";
import { listAttendanceDays, listAttendanceSessions } from "../../src/features/productivity/productivityService";
import { listDailyLogs } from "../../src/features/productivity/productivityService";

const authEmulatorUrl = `http://127.0.0.1:${process.env.VITE_FIREBASE_AUTH_EMULATOR_PORT || "9099"}`;

function dateInRange(start: string, offset: number): string {
  const date = new Date(`${start}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function weekday(date: string): number {
  return new Date(`${date}T00:00:00.000Z`).getUTCDay();
}

async function createVerifiedUser(appName: string, email: string): Promise<{ app: ReturnType<typeof initializeApp>; db: Firestore; user: User }> {
  const app = getApps().find((item) => item.name === appName) ?? initializeApp({
    apiKey: "fake-api-key",
    authDomain: "localhost",
    projectId: "demo-internshipos",
    appId: "internshipos-30-day-simulation"
  }, appName);
  const auth = getAuth(app);
  connectAuthEmulator(auth, authEmulatorUrl, { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", Number(process.env.VITE_FIREBASE_FIRESTORE_EMULATOR_PORT || 8085));

  const created = await createUserWithEmailAndPassword(auth, email, "simulation-password-42");
  await sendEmailVerification(created.user);
  let code: string | undefined;
  for (let attempt = 0; attempt < 30 && !code; attempt++) {
    const inbox = await fetch(`${authEmulatorUrl}/emulator/v1/projects/demo-internshipos/oobCodes`).then((response) => response.json()) as {
      oobCodes: Array<{ email: string; oobCode: string; requestType: string }>;
    };
    code = inbox.oobCodes.find((item) => item.email === email && item.requestType === "VERIFY_EMAIL")?.oobCode;
    if (!code) await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!code) throw new Error(`No verification code found for ${email}`);
  const verification = await fetch(
    `${authEmulatorUrl}/identitytoolkit.googleapis.com/v1/accounts:update?key=fake-api-key`,
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ oobCode: code }) }
  );
  if (!verification.ok) throw new Error(`Could not verify ${email}`);
  const credential = await signInWithEmailAndPassword(auth, email, "simulation-password-42");
  await ensureUserProfile(db, credential.user);
  await completeOnboarding(db, credential.user.uid, {
    displayName: email.split("@")[0],
    timezone: "Asia/Colombo",
    notificationPreferences: structuredClone(defaultNotificationPreferences)
  });
  return { app, db, user: credential.user };
}

async function createInternship(db: Firestore, uid: string, company: string, timezone: string, weekdays: number[], startTime = "08:30", endTime = "17:00") {
  await saveInternship(db, uid, {
    company,
    logoURL: "",
    position: "Software Intern",
    department: "Engineering",
    location: "Colombo",
    type: "Internship",
    startDate: "2026-11-01",
    endDate: "2026-12-31",
    plannedEndDate: "2026-12-31",
    scheduledWeekdays: weekdays,
    workingHoursPerDay: 8,
    startTime,
    endTime,
    breakDurationMinutes: 60,
    timezone,
    workArrangement: "hybrid",
    supervisor: { name: "Simulation Supervisor", position: "Lead Engineer", department: "Engineering", email: "", phone: "" },
    universityCoordinator: { name: "Simulation Coordinator", position: "Coordinator", department: "University", email: "", phone: "" },
    objectives: "Build reliable software and document professional learning.",
    description: "Thirty-day realistic internship simulation."
  });
  const { listInternships } = await import("../../src/features/internship/internshipService");
  const internship = (await listInternships(db, uid)).items[0];
  if (!internship) throw new Error(`Internship was not created for ${uid}`);
  await transitionInternship(db, uid, internship.id, "active");
  return internship;
}

function task(title: string, date: string, priority: TaskInput["priority"] = "medium"): TaskInput {
  return {
    title,
    description: "Simulation task created through the persisted task workflow.",
    category: "Engineering",
    priority,
    startDate: date,
    dueDate: date,
    source: "supervisor",
    assigner: "Simulation Supervisor",
    instructions: "Complete and record evidence.",
    expectedOutcome: "Documented, tested result.",
    estimatedMinutes: 120,
    tags: ["simulation"],
    subtasks: [],
    blockerIds: [],
    evidenceLinks: [],
    notes: "",
    goalIds: [],
    skillIds: [],
    projectId: null,
    responsibilityId: null
  };
}

function log(date: string, timezone: string, title: string, status: "draft" | "published" = "published"): DailyLog {
  return {
    businessDate: date,
    timezone,
    title,
    summary: "Worked through assigned and unplanned activities.",
    body: "Implemented the assigned work, tested the result, and recorded challenges.",
    priorities: "Complete assigned work and prepare tomorrow.",
    accomplishments: "Completed assigned technical work.",
    learning: "Practised debugging and documentation.",
    challenges: "One requirement changed during the day.",
    solutions: "Confirmed scope and added coverage.",
    reflection: "Progress was measurable and evidence was recorded.",
    achievements: "Delivered a reviewed result.",
    tomorrowFocus: "Follow up on remaining tasks.",
    tags: ["simulation"],
    relatedTaskIds: [],
    relatedSkillIds: [],
    relatedGoalIds: [],
    relatedEventIds: [],
    status,
    revision: 0
  };
}

test("30-day emulator simulation remains consistent across realistic usage", async ({ page }) => {
  test.setTimeout(300_000);
  const marker = Date.now();
  const users = [
    { name: "regular", email: `regular-${marker}@example.test`, timezone: "Asia/Colombo", pattern: "regular" as const },
    { name: "inconsistent", email: `inconsistent-${marker}@example.test`, timezone: "Asia/Colombo", pattern: "inconsistent" as const },
    { name: "flexible", email: `flexible-${marker}@example.test`, timezone: "Asia/Colombo", pattern: "flexible" as const }
  ];

  let journals = 0;
  let tasksCreated = 0;
  let attendanceSessions = 0;
  let leaveRecords = 0;

  for (const profile of users) {
    const appName = `simulation-${profile.name}-${marker}`;
    const { app, db, user } = await createVerifiedUser(appName, profile.email);
    const weekdays = profile.pattern === "flexible" ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
    const internship = await createInternship(db, user.uid, `${profile.name} Studio`, profile.timezone, weekdays);

    for (let offset = 0; offset < 30; offset++) {
      const date = dateInRange("2026-11-01", offset);
      const day = weekday(date);
      const scheduled = weekdays.includes(day);

      if (scheduled && !(profile.pattern === "inconsistent" && offset === 4)) {
        await recordAttendanceDay(db, user.uid, internship.id, {
          businessDate: date,
          timezone: profile.timezone,
          dayType: "work",
          leaveType: "",
          note: "Simulation workday",
          reason: "Recorded by the 30-day simulation",
          overtimeStatus: offset === 18 ? "supervisorRequested" : "none",
          overtimeMinutes: offset === 18 ? 45 : 0
        });
        await createManualAttendanceSession(db, user.uid, internship.id, date, profile.timezone, "08:30", "17:00", "Thirty-day simulation session");
        attendanceSessions++;
      } else if (profile.pattern === "inconsistent" && offset === 4) {
        await recordAttendanceDay(db, user.uid, internship.id, {
          businessDate: date,
          timezone: profile.timezone,
          dayType: "leave",
          leaveType: "sick",
          note: "Unplanned sick leave",
          reason: "Thirty-day simulation leave",
          leaveStatus: "approved"
        });
        leaveRecords++;
      } else if (profile.pattern === "flexible" && day === 6) {
        await recordAttendanceDay(db, user.uid, internship.id, {
          businessDate: date,
          timezone: profile.timezone,
          dayType: "work",
          leaveType: "",
          note: "Saturday learning and support work",
          reason: "Flexible schedule simulation",
          overtimeStatus: "voluntary",
          overtimeMinutes: 30
        });
        await createManualAttendanceSession(db, user.uid, internship.id, date, profile.timezone, "10:00", "14:00", "Flexible Saturday work");
        attendanceSessions++;
      } else if (profile.pattern === "regular" && day === 0) {
        await recordAttendanceDay(db, user.uid, internship.id, {
          businessDate: date,
          timezone: profile.timezone,
          dayType: "nonWorkingDay",
          leaveType: "",
          note: "Scheduled weekend",
          reason: "Thirty-day simulation non-working day"
        });
      }

      if (scheduled || profile.pattern === "flexible") {
        const taskId = await createTask(db, user.uid, internship.id, task(`Work item ${offset + 1}`, date, offset % 7 === 0 ? "high" : "medium"));
        tasksCreated++;
        if (offset % 3 !== 1) {
          await updateTaskStatus(db, user.uid, internship.id, taskId, "done", date);
        }
        await createActivity(db, user.uid, internship.id, {
          workDate: date,
          timezone: profile.timezone,
          title: `Activity ${offset + 1}`,
          category: offset % 4 === 0 ? "meeting" : offset % 4 === 1 ? "learning" : "development",
          description: "Recorded as a real source-linked activity.",
          startAt: new Date(`${date}T08:30:00.000Z`),
          endAt: new Date(`${date}T11:30:00.000Z`),
          taskId,
          unplanned: offset % 9 === 0
        });
      }

      if (!(profile.pattern === "inconsistent" && offset === 1)) {
        await saveDailyLog(db, user.uid, internship.id, log(
          date,
          profile.timezone,
          `${profile.name} journal ${offset + 1}`,
          profile.pattern === "inconsistent" && offset === 6 ? "draft" : "published"
        ));
        journals++;
      }
    }

    const tasks = await listTasks(db, user.uid, internship.id);
    const logs = await listDailyLogs(db, user.uid, internship.id, "2026-11-01", "2026-11-30");
    const attendance = await listAttendanceDays(db, user.uid, internship.id, "2026-11-01", "2026-11-30");
    expect(tasks.length).toBeGreaterThan(0);
    expect(logs.length).toBeGreaterThan(0);
    expect(attendance.length).toBeGreaterThan(0);

    for (const day of attendance) {
      if (day.activeSessionId) {
        throw new Error(`Unexpected active session left at the end of ${day.businessDate}`);
      }
      await listAttendanceSessions(db, user.uid, internship.id, day.businessDate);
    }

    await deleteApp(app);
  }

  await page.goto("/");
  await page.getByLabel("Email").fill(users[0].email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("simulation-password-42");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByLabel("I agree to the Terms of Service.", { exact: true }).check();
  await page.getByLabel("I acknowledge the Privacy Policy.", { exact: true }).check();
  await page.getByRole("button", { name: "Accept and continue" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("regular Studio", { exact: true }).first()).toBeVisible();
  await page.goto("/reports");
  await expect(page.getByRole("heading", { name: "Internship reports" })).toBeVisible();

  const totals = { users: users.length, journals, tasksCreated, attendanceSessions, leaveRecords };
  console.log("30-DAY-SIMULATION-TOTALS", JSON.stringify(totals));
  expect(totals.users).toBe(3);
  expect(totals.journals).toBeGreaterThan(0);
  expect(totals.tasksCreated).toBeGreaterThan(0);
  expect(totals.attendanceSessions).toBeGreaterThan(0);
});
