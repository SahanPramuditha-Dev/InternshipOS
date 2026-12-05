import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Firestore, QueryDocumentSnapshot } from "firebase/firestore";
import { listDashboardGoalPage } from "./dashboardService";

const firestoreMocks = vi.hoisted(() => ({
  collection: vi.fn(),
  orderBy: vi.fn(),
  startAfter: vi.fn(),
  limit: vi.fn(),
  query: vi.fn(),
  getDocs: vi.fn()
}));

vi.mock("firebase/firestore", () => firestoreMocks);

function goalDocument(id: string) {
  return {
    id,
    data: () => ({
      title: `Goal ${id}`,
      description: "",
      targetDate: null,
      status: "active",
      milestones: [],
      revision: 1,
      schemaVersion: 1
    })
  };
}

describe("listDashboardGoalPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firestoreMocks.collection.mockReturnValue("goals");
    firestoreMocks.orderBy.mockReturnValue("ordered-by-target");
    firestoreMocks.startAfter.mockReturnValue("after-cursor");
    firestoreMocks.limit.mockReturnValue("page-limit");
    firestoreMocks.query.mockImplementation((_collection, ...constraints) => constraints);
  });

  it("returns a cursor only when a full page is available", async () => {
    const docs = Array.from({ length: 25 }, (_, index) => goalDocument(`goal-${index}`));
    firestoreMocks.getDocs.mockResolvedValue({ docs });

    const page = await listDashboardGoalPage({} as Firestore, "user-1", "internship-1", null);

    expect(page.items).toHaveLength(25);
    expect(page.nextCursor).toBe(docs[24]);
    expect(firestoreMocks.query).toHaveBeenCalledWith("goals", "ordered-by-target", "page-limit");
    expect(firestoreMocks.limit).toHaveBeenCalledWith(25);
  });

  it("uses the last document as the next-page cursor and ends on a short page", async () => {
    const cursor = { id: "last-seen" } as QueryDocumentSnapshot;
    firestoreMocks.getDocs.mockResolvedValue({ docs: [goalDocument("goal-next")] });

    const page = await listDashboardGoalPage({} as Firestore, "user-1", "internship-1", cursor);

    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBeNull();
    expect(firestoreMocks.startAfter).toHaveBeenCalledWith(cursor);
    expect(firestoreMocks.query).toHaveBeenCalledWith(
      "goals",
      "ordered-by-target",
      "after-cursor",
      "page-limit"
    );
  });
});
