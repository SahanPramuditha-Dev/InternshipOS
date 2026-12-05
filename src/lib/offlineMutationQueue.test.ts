import { beforeEach, describe, expect, it } from "vitest";
import {
  enqueueOfflineMutation,
  readOfflineMutations,
  removeOfflineMutation,
  removeOfflineMutationPayload
} from "./offlineMutationQueue";

const scope = { userId: "user-1", internshipId: "internship-1" };

describe("offline mutation queue", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("persists queued mutations so they can be read after a reload", () => {
    const queued = enqueueOfflineMutation("taskStatus", { taskId: "task-1", status: "done" }, scope);

    expect(readOfflineMutations(scope)).toEqual([queued]);
    expect(JSON.parse(window.localStorage.getItem("internshipos.offline-mutations") ?? "[]"))
      .toEqual([queued]);
  });

  it("replaces duplicate pending mutations without growing the queue", () => {
    const payload = { taskId: "task-1", status: "done" };

    enqueueOfflineMutation("taskStatus", payload, scope);
    const latest = enqueueOfflineMutation("taskStatus", payload, scope);

    expect(readOfflineMutations(scope)).toEqual([latest]);
  });

  it("removes one completed mutation without dropping other work", () => {
    const completed = enqueueOfflineMutation("taskStatus", { taskId: "task-1", status: "done" }, scope);
    const pending = enqueueOfflineMutation("taskStatus", { taskId: "task-2", status: "done" }, scope);

    removeOfflineMutation(completed.id, scope);

    expect(readOfflineMutations(scope)).toEqual([pending]);
  });

  it("removes a matching payload after a successful retry", () => {
    const payload = { businessDate: "2026-12-05", timezone: "Asia/Colombo" };
    enqueueOfflineMutation("attendanceToggle", payload, scope);
    enqueueOfflineMutation("attendanceToggle", { ...payload, businessDate: "2026-12-06" }, scope);

    removeOfflineMutationPayload("attendanceToggle", payload, scope);

    expect(readOfflineMutations(scope)).toHaveLength(1);
    expect(readOfflineMutations(scope)[0].payload).toEqual({ ...payload, businessDate: "2026-12-06" });
  });

  it("only exposes mutations to the user and internship that created them", () => {
    const otherUserScope = { userId: "user-2", internshipId: "internship-1" };
    const otherInternshipScope = { userId: "user-1", internshipId: "internship-2" };
    const first = enqueueOfflineMutation("taskStatus", { taskId: "task-1", status: "done" }, scope);
    const second = enqueueOfflineMutation("taskStatus", { taskId: "task-2", status: "done" }, otherUserScope);
    const third = enqueueOfflineMutation("taskStatus", { taskId: "task-3", status: "done" }, otherInternshipScope);

    expect(readOfflineMutations(scope)).toEqual([first]);
    expect(readOfflineMutations(otherUserScope)).toEqual([second]);
    expect(readOfflineMutations(otherInternshipScope)).toEqual([third]);

    removeOfflineMutationPayload("taskStatus", first.payload, scope);
    expect(readOfflineMutations(otherUserScope)).toEqual([second]);
    expect(readOfflineMutations(otherInternshipScope)).toEqual([third]);
  });

  it("does not expose legacy unscoped mutations for automatic replay", () => {
    window.localStorage.setItem("internshipos.offline-mutations", JSON.stringify([{
      id: "legacy",
      kind: "taskStatus",
      payload: { taskId: "task-1", status: "done" },
      createdAt: new Date().toISOString()
    }]));

    expect(readOfflineMutations(scope)).toEqual([]);
    enqueueOfflineMutation("taskStatus", { taskId: "task-2", status: "done" }, scope);
    expect(JSON.parse(window.localStorage.getItem("internshipos.offline-mutations") ?? "[]"))
      .toHaveLength(2);
  });
});
