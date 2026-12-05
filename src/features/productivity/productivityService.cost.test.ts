import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Firestore } from "firebase/firestore";
import { getTaskSummary } from "./productivityService";

const firestoreMocks = vi.hoisted(() => ({
  collection: vi.fn(),
  where: vi.fn(),
  query: vi.fn(),
  getCountFromServer: vi.fn(),
  getDocs: vi.fn()
}));

vi.mock("firebase/firestore", () => firestoreMocks);

describe("getTaskSummary read costs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firestoreMocks.collection.mockReturnValue("tasks");
    firestoreMocks.where.mockImplementation((field, operator, value) => ({ field, operator, value }));
    firestoreMocks.query.mockImplementation((collection, ...constraints) => ({ collection, constraints }));
  });

  it("counts overdue tasks with an aggregate query instead of reading task documents", async () => {
    firestoreMocks.getCountFromServer
      .mockResolvedValueOnce({ data: () => ({ count: 12 }) })
      .mockResolvedValueOnce({ data: () => ({ count: 2 }) })
      .mockResolvedValueOnce({ data: () => ({ count: 3 }) })
      .mockResolvedValueOnce({ data: () => ({ count: 4 }) });

    await expect(getTaskSummary({} as Firestore, "user-1", "internship-1", "2026-12-05"))
      .resolves.toEqual({ total: 12, completed: 2, inProgress: 3, overdue: 4 });

    expect(firestoreMocks.getCountFromServer).toHaveBeenCalledTimes(4);
    expect(firestoreMocks.getDocs).not.toHaveBeenCalled();
    expect(firestoreMocks.query).toHaveBeenNthCalledWith(
      4,
      "tasks",
      { field: "deletedAt", operator: "==", value: null },
      { field: "status", operator: "in", value: ["todo", "inProgress", "blocked", "review"] },
      { field: "dueDate", operator: "<", value: "2026-12-05" }
    );
  });
});
