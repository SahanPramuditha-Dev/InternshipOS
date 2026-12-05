import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Firestore } from "firebase/firestore";
import {
  attendanceSessionInstants,
  localDateTimeToInstant,
  recordAttendanceDay,
  updateActivity
} from "./productivityService";

const firestoreMocks = vi.hoisted(() => ({
  doc: vi.fn(),
  runTransaction: vi.fn(),
  serverTimestamp: vi.fn(),
  Timestamp: { fromDate: vi.fn((date: Date) => ({ date: date.toISOString() })) }
}));

vi.mock("firebase/firestore", () => firestoreMocks);

const attendanceInput = {
  businessDate: "2026-12-05",
  timezone: "Asia/Colombo",
  dayType: "leave" as const,
  leaveType: "Annual leave",
  note: "Approved by supervisor",
  reason: "Recording approved leave",
  expectedRevision: 0,
  leaveStatus: "approved" as const,
  overtimeStatus: "supervisorRequested" as const,
  overtimeMinutes: 45,
  compensationStatus: "pending" as const
};

function configureAttendanceTransaction(snapshot: { exists: () => boolean; data: () => Record<string, unknown> }) {
  const set = vi.fn();
  const update = vi.fn();
  firestoreMocks.runTransaction.mockImplementation(async (_firestore, callback) => callback({
    get: vi.fn().mockResolvedValue(snapshot),
    set,
    update
  }));
  return { set, update };
}

function configureActivityTransaction(snapshot: { exists: () => boolean; data: () => Record<string, unknown> }) {
  const update = vi.fn();
  firestoreMocks.runTransaction.mockImplementation(async (_firestore, callback) => callback({
    get: vi.fn().mockResolvedValue(snapshot),
    update
  }));
  return { update };
}

beforeEach(() => {
  vi.clearAllMocks();
  firestoreMocks.doc.mockImplementation((_firestore, ...segments: string[]) => segments.join("/"));
  firestoreMocks.serverTimestamp.mockReturnValue("server timestamp");
});

describe("localDateTimeToInstant", () => {
  it("converts a local time using the selected timezone rather than the browser timezone", () => {
    expect(localDateTimeToInstant("2026-06-01", "09:30", "America/New_York").toISOString())
      .toBe("2026-06-01T13:30:00.000Z");
  });

  it("rejects local times skipped by a daylight-saving transition", () => {
    expect(() => localDateTimeToInstant("2026-03-08", "02:30", "America/New_York"))
      .toThrow(/does not exist/i);
  });

  it("rejects ambiguous local times during a daylight-saving rollback", () => {
    expect(() => localDateTimeToInstant("2026-11-01", "01:30", "America/New_York"))
      .toThrow(/occurs twice/i);
  });

  it("maps midnight to the requested business date in the selected timezone", () => {
    expect(localDateTimeToInstant("2026-06-01", "00:00", "Asia/Colombo").toISOString())
      .toBe("2026-05-31T18:30:00.000Z");
  });

  it("converts a session across a daylight-saving jump using elapsed instants", () => {
    const { checkIn, checkOut } = attendanceSessionInstants(
      "2026-03-08",
      "01:30",
      "03:30",
      "America/New_York"
    );

    expect(checkOut!.getTime() - checkIn.getTime()).toBe(60 * 60 * 1000);
  });

  it("assigns an overnight manual session to its check-in business date", () => {
    const { checkIn, checkOut } = attendanceSessionInstants(
      "2026-06-01",
      "23:30",
      "00:30",
      "Asia/Colombo"
    );

    expect(checkIn.toISOString()).toBe("2026-06-01T18:00:00.000Z");
    expect(checkOut?.toISOString()).toBe("2026-06-01T19:00:00.000Z");
  });

  it("allows an open manual attendance session with no checkout time", () => {
    const session = attendanceSessionInstants("2026-06-01", "00:00", "", "Asia/Colombo");

    expect(session.checkIn.toISOString()).toBe("2026-05-31T18:30:00.000Z");
    expect(session.checkOut).toBeNull();
  });
});

describe("activity updates", () => {
  const input = {
    workDate: "2026-12-05",
    timezone: "Asia/Colombo",
    title: " Review API ",
    category: "development" as const,
    description: "Updated activity",
    startAt: new Date("2026-12-05T03:30:00.000Z"),
    endAt: new Date("2026-12-05T04:30:00.000Z"),
    taskId: "task-1",
    unplanned: false
  };

  it("updates activity fields and increments its expected revision", async () => {
    const { update } = configureActivityTransaction({
      exists: () => true,
      data: () => ({ revision: 3, deletedAt: null })
    });

    await updateActivity({} as Firestore, "user-1", "internship-1", "activity-1", input, 3);

    expect(update).toHaveBeenCalledWith(
      "users/user-1/internships/internship-1/activities/activity-1",
      expect.objectContaining({
        title: "Review API",
        searchTitle: "review api",
        taskId: "task-1",
        startAt: { date: input.startAt.toISOString() },
        endAt: { date: input.endAt.toISOString() },
        revision: 4,
        updatedAt: "server timestamp"
      })
    );
  });

  it("rejects stale activity edits without writing", async () => {
    const { update } = configureActivityTransaction({
      exists: () => true,
      data: () => ({ revision: 4, deletedAt: null })
    });

    await expect(updateActivity({} as Firestore, "user-1", "internship-1", "activity-1", input, 3))
      .rejects.toThrow(/changed elsewhere/i);
    expect(update).not.toHaveBeenCalled();
  });
});

describe("attendance day workflows", () => {
  it("persists leave, overtime, and compensation decisions on a new day", async () => {
    const { set } = configureAttendanceTransaction({
      exists: () => false,
      data: () => ({})
    });

    await recordAttendanceDay({} as Firestore, "user-1", "internship-1", attendanceInput);

    expect(set).toHaveBeenCalledWith(
      "users/user-1/internships/internship-1/attendanceDays/2026-12-05",
      expect.objectContaining({
        dayType: "leave",
        leaveStatus: "approved",
        overtimeStatus: "supervisorRequested",
        overtimeMinutes: 45,
        compensationStatus: "pending",
        revision: 1
      })
    );
  });

  it("rejects a stale attendance revision rather than overwriting the newer record", async () => {
    const { update } = configureAttendanceTransaction({
      exists: () => true,
      data: () => ({ revision: 3, activeSessionId: null })
    });

    await expect(recordAttendanceDay(
      {} as Firestore,
      "user-1",
      "internship-1",
      { ...attendanceInput, expectedRevision: 2 }
    )).rejects.toThrow(/changed elsewhere/i);
    expect(update).not.toHaveBeenCalled();
  });

  it("rejects out-of-range overtime rather than silently normalizing it", async () => {
    await expect(recordAttendanceDay(
      {} as Firestore,
      "user-1",
      "internship-1",
      { ...attendanceInput, overtimeMinutes: 1441 }
    )).rejects.toThrow(/attendance day details/i);
    expect(firestoreMocks.runTransaction).not.toHaveBeenCalled();
  });
});
