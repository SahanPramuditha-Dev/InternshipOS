import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Firestore } from "firebase/firestore";
import { saveLeaveRequest, saveOvertimeRequest } from "./internshipWorkspaceService";

const firestoreMocks = vi.hoisted(() => ({
  collection: vi.fn(),
  doc: vi.fn(),
  runTransaction: vi.fn(),
  serverTimestamp: vi.fn()
}));

vi.mock("firebase/firestore", () => firestoreMocks);

beforeEach(() => {
  vi.clearAllMocks();
  firestoreMocks.collection.mockImplementation((_firestore, ...segments: string[]) => segments.join("/"));
  firestoreMocks.doc.mockImplementation((collection: string, id?: string) => `${collection}/${id ?? "new-record"}`);
  firestoreMocks.serverTimestamp.mockReturnValue("server timestamp");
});

function configureCreateTransaction() {
  const set = vi.fn();
  firestoreMocks.runTransaction.mockImplementation(async (_firestore, callback) => callback({ set }));
  return set;
}

describe("leave and overtime request workflows", () => {
  it("saves a validated leave request with its full date range and approval status", async () => {
    const set = configureCreateTransaction();

    await saveLeaveRequest({} as Firestore, "user-1", "internship-1", {
      startDate: "2026-12-10",
      endDate: "2026-12-12",
      leaveType: "annual",
      halfDay: false,
      status: "requested",
      note: "Family commitment"
    });

    expect(set).toHaveBeenCalledWith(
      "users/user-1/internships/internship-1/leaveRequests/new-record",
      expect.objectContaining({
        startDate: "2026-12-10",
        endDate: "2026-12-12",
        leaveType: "annual",
        halfDay: false,
        status: "requested",
        revision: 1
      })
    );
  });

  it("saves overtime duration, approval, and compensation decisions", async () => {
    const set = configureCreateTransaction();

    await saveOvertimeRequest({} as Firestore, "user-1", "internship-1", {
      date: "2026-12-08",
      minutes: 90,
      reason: "Release support",
      source: "supervisorRequested",
      approvalStatus: "approved",
      compensationStatus: "pending"
    });

    expect(set).toHaveBeenCalledWith(
      "users/user-1/internships/internship-1/overtimeRequests/new-record",
      expect.objectContaining({
        date: "2026-12-08",
        minutes: 90,
        source: "supervisorRequested",
        approvalStatus: "approved",
        compensationStatus: "pending",
        revision: 1
      })
    );
  });

  it("rejects invalid leave ranges and overtime durations before writing", async () => {
    await expect(saveLeaveRequest({} as Firestore, "user-1", "internship-1", {
      startDate: "2026-12-12",
      endDate: "2026-12-10",
      leaveType: "annual",
      halfDay: false,
      status: "requested",
      note: ""
    })).rejects.toThrow(/leave dates/i);

    await expect(saveOvertimeRequest({} as Firestore, "user-1", "internship-1", {
      date: "2026-12-08",
      minutes: 1441,
      reason: "Release support",
      source: "voluntary",
      approvalStatus: "requested",
      compensationStatus: "none"
    })).rejects.toThrow(/overtime date/i);
    expect(firestoreMocks.runTransaction).not.toHaveBeenCalled();
  });

  it("rejects an overtime request update when its revision is stale", async () => {
    const update = vi.fn();
    firestoreMocks.runTransaction.mockImplementation(async (_firestore, callback) => callback({
      get: vi.fn().mockResolvedValue({
        exists: () => true,
        data: () => ({ revision: 3 })
      }),
      set: vi.fn(),
      update
    }));

    await expect(saveOvertimeRequest({} as Firestore, "user-1", "internship-1", {
      id: "request-1",
      revision: 2,
      date: "2026-12-08",
      minutes: 90,
      reason: "Release support",
      source: "supervisorRequested",
      approvalStatus: "approved",
      compensationStatus: "pending"
    })).rejects.toThrow(/changed elsewhere/i);
    expect(update).not.toHaveBeenCalled();
  });
});
