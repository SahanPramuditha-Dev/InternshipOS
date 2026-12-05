import type { Firestore, QueryDocumentSnapshot } from "firebase/firestore";

export type InternshipStatus = "notStarted" | "active" | "completed" | "archived" | "cancelled";
export type WorkArrangement = "onsite" | "hybrid" | "remote";

export interface Internship {
  id: string;
  company: string;
  logoURL: string;
  position: string;
  department: string;
  location: string;
  type: string;
  startDate: string;
  endDate: string;
  plannedEndDate: string;
  scheduledWeekdays: number[];
  workingHoursPerDay: number;
  startTime: string;
  endTime: string;
  breakDurationMinutes: number;
  timezone: string;
  workArrangement: WorkArrangement;
  supervisor: InternshipContact;
  universityCoordinator: InternshipContact;
  objectives: string;
  description: string;
  status: InternshipStatus;
  revision: number;
  completedAt?: unknown;
  actualEndDate: string | null;
}

export interface InternshipContact {
  name: string;
  position: string;
  department: string;
  email: string;
  phone: string;
}

export interface InternshipInput {
  company: string;
  logoURL: string;
  position: string;
  department: string;
  location: string;
  type: string;
  startDate: string;
  endDate: string;
  plannedEndDate: string;
  scheduledWeekdays: number[];
  workingHoursPerDay: number;
  startTime: string;
  endTime: string;
  breakDurationMinutes: number;
  timezone: string;
  workArrangement: WorkArrangement;
  supervisor: InternshipContact;
  universityCoordinator: InternshipContact;
  objectives: string;
  description: string;
}

export interface InternshipPage {
  items: Internship[];
  nextCursor: QueryDocumentSnapshot | null;
}

export interface ScheduleSnapshot {
  revision: number;
  effectiveFrom: string;
  scheduledWeekdays: number[];
  workingHoursPerDay: number;
  startTime: string;
  endTime: string;
  breakDurationMinutes: number;
  timezone: string;
  reason: string;
}

export async function listScheduleSnapshots(
  firestore: Firestore,
  uid: string,
  internshipId: string
): Promise<ScheduleSnapshot[]> {
  const firestoreSdk = await import("firebase/firestore");
  const result = await firestoreSdk.getDocs(firestoreSdk.collection(
    firestore,
    "users",
    uid,
    "internships",
    internshipId,
    "scheduleSnapshots"
  ));
  return result.docs
    .map((snapshot) => {
      const data = snapshot.data();
      if (
        !Number.isInteger(data.revision)
        || typeof data.effectiveFrom !== "string"
        || !isWeekdayList(data.scheduledWeekdays)
        || typeof data.workingHoursPerDay !== "number"
        || typeof data.startTime !== "string"
        || typeof data.endTime !== "string"
        || !Number.isInteger(data.breakDurationMinutes)
        || typeof data.timezone !== "string"
      ) {
        throw new Error("An internship schedule snapshot has invalid data.");
      }
      return {
        revision: data.revision,
        effectiveFrom: data.effectiveFrom,
        scheduledWeekdays: data.scheduledWeekdays,
        workingHoursPerDay: data.workingHoursPerDay,
        startTime: data.startTime,
        endTime: data.endTime,
        breakDurationMinutes: data.breakDurationMinutes,
        timezone: data.timezone,
        reason: typeof data.reason === "string" ? data.reason : ""
      };
    })
    .sort((left, right) => left.effectiveFrom.localeCompare(right.effectiveFrom));
}

export async function listInternships(
  firestore: Firestore,
  uid: string,
  cursor: QueryDocumentSnapshot | null = null
): Promise<InternshipPage> {
  const firestoreSdk = await import("firebase/firestore");
  const internshipCollection = firestoreSdk.collection(firestore, "users", uid, "internships");
  const internshipQuery = cursor
    ? firestoreSdk.query(internshipCollection, firestoreSdk.orderBy("startDate", "desc"), firestoreSdk.startAfter(cursor), firestoreSdk.limit(25))
    : firestoreSdk.query(internshipCollection, firestoreSdk.orderBy("startDate", "desc"), firestoreSdk.limit(25));
  const result = await firestoreSdk.getDocs(internshipQuery);
  const items = result.docs.map((snapshot): Internship => {
    const data = snapshot.data();
    if (
      typeof data.company !== "string"
      || typeof data.logoURL !== "string"
      || typeof data.position !== "string"
      || typeof data.department !== "string"
      || (data.location !== undefined && typeof data.location !== "string")
      || typeof data.type !== "string"
      || typeof data.startDate !== "string"
      || typeof data.endDate !== "string"
      || !isWeekdayList(data.scheduledWeekdays)
      || typeof data.workingHoursPerDay !== "number"
      || (data.timezone !== undefined && typeof data.timezone !== "string")
      || !isWorkArrangement(data.workArrangement)
      || !isContact(data.supervisor)
      || !isContact(data.universityCoordinator)
      || typeof data.objectives !== "string"
      || typeof data.description !== "string"
      || !isInternshipStatus(data.status)
      || typeof data.revision !== "number"
      || !Number.isInteger(data.revision)
    ) {
      throw new Error("An internship record has invalid data and could not be displayed.");
    }
    return {
      id: snapshot.id,
      company: data.company,
      logoURL: data.logoURL,
      position: data.position,
      department: data.department,
      location: typeof data.location === "string" ? data.location : "",
      type: data.type,
      startDate: data.startDate,
      endDate: data.endDate,
      plannedEndDate: typeof data.plannedEndDate === "string" ? data.plannedEndDate : data.endDate,
      scheduledWeekdays: data.scheduledWeekdays,
      workingHoursPerDay: data.workingHoursPerDay,
      startTime: typeof data.startTime === "string" ? data.startTime : "09:00",
      endTime: typeof data.endTime === "string" ? data.endTime : "17:00",
      breakDurationMinutes: Number.isInteger(data.breakDurationMinutes) ? data.breakDurationMinutes : 0,
      timezone: typeof data.timezone === "string" ? data.timezone : "",
      workArrangement: data.workArrangement,
      supervisor: normalizeContact(data.supervisor),
      universityCoordinator: normalizeContact(data.universityCoordinator),
      objectives: data.objectives,
      description: data.description,
      status: data.status,
      revision: data.revision,
      completedAt: data.completedAt,
      actualEndDate: typeof data.actualEndDate === "string" ? data.actualEndDate : null
    };
  });
  return {
    items,
    nextCursor: result.docs.length === 25 ? result.docs[result.docs.length - 1] ?? null : null
  };
}

export async function saveInternship(
  firestore: Firestore,
  uid: string,
  input: InternshipInput,
  internshipId?: string,
  reason?: string
): Promise<void> {
  const firestoreSdk = await import("firebase/firestore");

  const values = prepareInternshipInput(input);

  if (internshipId) {
    const internshipRef = firestoreSdk.doc(firestore, "users", uid, "internships", internshipId);
    if (!reason?.trim() || reason.trim().length > 500) {
      throw new Error("Add a short reason for this internship correction.");
    }
    await firestoreSdk.runTransaction(firestore, async (transaction) => {
      const currentSnapshot = await transaction.get(internshipRef);
      if (!currentSnapshot.exists()) throw new Error("The internship could not be found.");
      const current = currentSnapshot.data();
      const nextRevision = Number(current.revision) + 1;
      const revisionRef = firestoreSdk.doc(firestore, "users", uid, "internships", internshipId, "revisions", String(nextRevision));
      const after = {
        ...values,
        actualEndDate: typeof current.actualEndDate === "string" ? current.actualEndDate : null,
        plannedEndDate: typeof current.plannedEndDate === "string" ? current.plannedEndDate : current.endDate,
        status: current.status,
        revision: nextRevision
      };
      transaction.update(internshipRef, {
        ...after,
        revision: nextRevision,
        updatedAt: firestoreSdk.serverTimestamp()
      });
      transaction.set(revisionRef, {
        revision: nextRevision,
        actorUid: uid,
        reason: reason.trim(),
        before: current,
        after,
        createdAt: firestoreSdk.serverTimestamp()
      });
      const scheduleChanged = !Array.isArray(current.scheduledWeekdays)
        || JSON.stringify([...current.scheduledWeekdays].sort((left, right) => left - right))
          !== JSON.stringify([...after.scheduledWeekdays].sort((left, right) => left - right))
        || current.workingHoursPerDay !== after.workingHoursPerDay
        || (typeof current.startTime === "string" ? current.startTime : "09:00") !== after.startTime
        || (typeof current.endTime === "string" ? current.endTime : "17:00") !== after.endTime
        || (Number.isInteger(current.breakDurationMinutes) ? current.breakDurationMinutes : 0) !== after.breakDurationMinutes
        || (typeof current.timezone === "string" ? current.timezone : "UTC") !== after.timezone;
      if (scheduleChanged) {
        const effectiveDate = dateInTimezone(new Date(), after.timezone || "UTC");
        transaction.set(firestoreSdk.doc(
          firestore,
          "users", uid, "internships", internshipId,
          "scheduleSnapshots", String(nextRevision)
        ), {
          revision: nextRevision,
          effectiveFrom: effectiveDate,
          scheduledWeekdays: after.scheduledWeekdays,
          workingHoursPerDay: after.workingHoursPerDay,
          startTime: after.startTime,
          endTime: after.endTime,
          breakDurationMinutes: after.breakDurationMinutes,
          timezone: after.timezone,
          reason: reason.trim(),
          createdAt: firestoreSdk.serverTimestamp()
        });
      }
    });
    return;
  }

  const internshipCollection = firestoreSdk.collection(firestore, "users", uid, "internships");
  const internshipRef = firestoreSdk.doc(internshipCollection);
  await firestoreSdk.setDoc(internshipRef, {
    ...values,
    plannedEndDate: values.endDate,
    status: "notStarted",
    revision: 1,
    completedAt: null,
    actualEndDate: null,
    createdAt: firestoreSdk.serverTimestamp(),
    updatedAt: firestoreSdk.serverTimestamp()
  });
}

export function prepareInternshipInput(input: InternshipInput): InternshipInput {
  const company = input.company.trim();
  const position = input.position.trim();
  const department = input.department.trim();
  const location = input.location.trim();
  const type = input.type.trim();
  const logoURL = input.logoURL.trim();
  const objectives = input.objectives.trim();
  const description = input.description.trim();
  const plannedEndDate = input.plannedEndDate || input.endDate;

  if (!company || company.length > 120 || !position || position.length > 120 || !type || type.length > 80) {
    throw new Error("Company and position are required and must be 120 characters or fewer.");
  }
  if (department.length > 120 || location.length > 160 || description.length > 1000 || objectives.length > 3000) {
    throw new Error("Department or description is longer than allowed.");
  }
  if (logoURL && !/^https:\/\/\S+$/i.test(logoURL)) {
    throw new Error("Logo URL must use HTTPS.");
  }
  if (!isWorkArrangement(input.workArrangement)) {
    throw new Error("Choose a valid work arrangement.");
  }
  if (
    input.scheduledWeekdays.length < 1
    || input.scheduledWeekdays.length > 7
    || new Set(input.scheduledWeekdays).size !== input.scheduledWeekdays.length
    || input.scheduledWeekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
  ) {
    throw new Error("Choose at least one valid workday.");
  }
  if (
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.startTime)
    || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.endTime)
    || input.endTime <= input.startTime
  ) {
    throw new Error("Enter a valid daily start and end time.");
  }
  if (!Number.isInteger(input.breakDurationMinutes) || input.breakDurationMinutes < 0 || input.breakDurationMinutes > 240) {
    throw new Error("Scheduled break time must be between 0 and 240 minutes.");
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: input.timezone });
  } catch {
    throw new Error("Enter a valid internship timezone.");
  }
  if (!Number.isFinite(input.workingHoursPerDay) || input.workingHoursPerDay < 0.25 || input.workingHoursPerDay > 24) {
    throw new Error("Working hours per day must be between 0.25 and 24.");
  }
  if (!isDateOnly(input.startDate) || !isDateOnly(input.endDate) || input.endDate < input.startDate) {
    throw new Error("Enter valid dates, and make sure the end date is not before the start date.");
  }

  return {
    company,
    location,
    logoURL,
    position,
    department,
    type,
    startDate: input.startDate,
    endDate: input.endDate,
    plannedEndDate,
    scheduledWeekdays: input.scheduledWeekdays,
    workingHoursPerDay: input.workingHoursPerDay,
    startTime: input.startTime,
    endTime: input.endTime,
    breakDurationMinutes: input.breakDurationMinutes,
    timezone: input.timezone,
    workArrangement: input.workArrangement,
    supervisor: normalizeContact(input.supervisor),
    universityCoordinator: normalizeContact(input.universityCoordinator),
    objectives,
    description
  };
}

export async function transitionInternship(
  firestore: Firestore,
  uid: string,
  internshipId: string,
  nextStatus: Extract<InternshipStatus, "active" | "completed" | "archived" | "cancelled">,
  statusNote?: string,
  actualEndDate?: string
): Promise<void> {
  const reason = statusNote?.trim() ?? "";
  if ((nextStatus === "completed" || nextStatus === "cancelled") && (reason.length < 10 || reason.length > 500)) {
    throw new Error("Add a short status note between 10 and 500 characters.");
  }
  if (nextStatus === "completed" && actualEndDate !== undefined && !isDateOnly(actualEndDate)) {
    throw new Error("Enter a valid actual completion date.");
  }
  const firestoreSdk = await import("firebase/firestore");
  const profileRef = firestoreSdk.doc(firestore, "users", uid);
  const internshipRef = firestoreSdk.doc(firestore, "users", uid, "internships", internshipId);

  await firestoreSdk.runTransaction(firestore, async (transaction) => {
    const [profileSnapshot, internshipSnapshot] = await Promise.all([
      transaction.get(profileRef),
      transaction.get(internshipRef)
    ]);
    if (!profileSnapshot.exists() || !internshipSnapshot.exists()) {
      throw new Error("The profile or internship could not be found. Refresh and try again.");
    }

    const profile = profileSnapshot.data();
    const internship = internshipSnapshot.data();
    const activeId = profile.activeInternshipId;
    const now = firestoreSdk.serverTimestamp();
    const nextRevision = Number(internship.revision) + 1;
    const revisionRef = firestoreSdk.doc(
      firestore,
      "users",
      uid,
      "internships",
      internshipId,
      "revisions",
      String(nextRevision)
    );
    const writeRevision = (status: InternshipStatus, completedAt: unknown, reason = `Status changed to ${status}`, nextActualEndDate: string | null = null) => {
      transaction.set(revisionRef, {
        revision: nextRevision,
        actorUid: uid,
        reason,
        before: { status: internship.status, revision: internship.revision, completedAt: internship.completedAt ?? null, actualEndDate: internship.actualEndDate ?? null },
        after: { status, revision: nextRevision, completedAt, actualEndDate: nextActualEndDate },
        createdAt: now
      });
    };

    if (nextStatus === "active") {
      if (internship.status !== "notStarted" || activeId !== null) {
        throw new Error("Only one internship can be active at a time.");
      }
      transaction.update(internshipRef, { status: "active", revision: nextRevision, updatedAt: now });
      transaction.update(profileRef, { activeInternshipId: internshipId, updatedAt: now });
      writeRevision("active", null);
      return;
    }

    if (nextStatus === "completed") {
      if (internship.status !== "active" || activeId !== internshipId) {
        throw new Error("Only the active internship can be completed.");
      }
      const completedDate = actualEndDate ?? dateInTimezone(new Date(), internship.timezone || "UTC");
      if (completedDate < internship.startDate) {
        throw new Error("The actual completion date cannot be before the internship start date.");
      }
      if (completedDate > dateInTimezone(new Date(), internship.timezone || "UTC")) {
        throw new Error("The actual completion date cannot be in the future.");
      }
      transaction.update(internshipRef, {
        status: "completed",
        actualEndDate: completedDate,
        revision: nextRevision,
        completedAt: now,
        updatedAt: now
      });
      transaction.update(profileRef, { activeInternshipId: null, updatedAt: now });
      writeRevision("completed", now, reason, completedDate);
      return;
    }

    if (nextStatus === "cancelled") {
      if (internship.status !== "notStarted" || activeId !== null) {
        throw new Error("Only an internship that has not started can be cancelled.");
      }
      transaction.update(internshipRef, { status: "cancelled", revision: nextRevision, updatedAt: now });
      writeRevision("cancelled", null, reason);
      return;
    }

    if (internship.status !== "completed" || activeId !== null) {
      throw new Error("Only a completed internship can be archived.");
    }
    transaction.update(internshipRef, { status: "archived", revision: nextRevision, updatedAt: now });
    writeRevision("archived", internship.completedAt ?? null, "Status changed to archived", internship.actualEndDate ?? null);
  });
}

function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function dateInTimezone(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
}

function isInternshipStatus(value: unknown): value is InternshipStatus {
  return value === "notStarted" || value === "active" || value === "completed" || value === "archived" || value === "cancelled";
}

function isWorkArrangement(value: unknown): value is WorkArrangement {
  return value === "onsite" || value === "hybrid" || value === "remote";
}

function isContact(value: unknown): value is InternshipContact {
  return typeof value === "object"
    && value !== null
    && "name" in value
    && typeof value.name === "string"
    && (!("position" in value) || typeof value.position === "string")
    && (!("department" in value) || typeof value.department === "string")
    && "email" in value
    && typeof value.email === "string"
    && "phone" in value
    && typeof value.phone === "string";
}

function isWeekdayList(value: unknown): value is number[] {
  return Array.isArray(value)
    && value.every((day: unknown) => typeof day === "number" && Number.isInteger(day) && day >= 0 && day <= 6);
}

function normalizeContact(contact: unknown): InternshipContact {
  if (!isContact(contact)) {
    return { name: "", position: "", department: "", email: "", phone: "" };
  }
  return {
    name: contact.name.trim(),
    position: typeof contact.position === "string" ? contact.position.trim() : "",
    department: typeof contact.department === "string" ? contact.department.trim() : "",
    email: contact.email.trim(),
    phone: contact.phone.trim()
  };
}
