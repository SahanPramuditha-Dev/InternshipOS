import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { isTaskReminderResolved, isWithinQuietHours } from "./notificationScheduling.js";

describe("notification scheduling rules", () => {
  const overnightQuietHours = { enabled: true, start: "22:00", end: "08:00" };

  it("applies quiet hours that cross midnight in the user's timezone", () => {
    assert.equal(
      isWithinQuietHours(new Date("2026-12-05T17:30:00.000Z"), "Asia/Colombo", overnightQuietHours),
      true
    );
    assert.equal(
      isWithinQuietHours(new Date("2026-12-05T02:29:00.000Z"), "Asia/Colombo", overnightQuietHours),
      true
    );
  });

  it("treats the quiet-hours end as exclusive and the start as inclusive", () => {
    assert.equal(
      isWithinQuietHours(new Date("2026-12-05T02:30:00.000Z"), "Asia/Colombo", overnightQuietHours),
      false
    );
    assert.equal(
      isWithinQuietHours(new Date("2026-12-05T16:30:00.000Z"), "Asia/Colombo", overnightQuietHours),
      true
    );
  });

  it("does not suppress notifications when quiet hours are disabled", () => {
    assert.equal(
      isWithinQuietHours(new Date("2026-12-05T17:30:00.000Z"), "Asia/Colombo", {
        ...overnightQuietHours,
        enabled: false
      }),
      false
    );
  });

  it("resolves overdue-task notifications on completion, cancellation, or deletion", () => {
    assert.equal(isTaskReminderResolved({ status: "done", deletedAt: null }), true);
    assert.equal(isTaskReminderResolved({ status: "cancelled", deletedAt: null }), true);
    assert.equal(isTaskReminderResolved({ status: "todo", deletedAt: "timestamp" }), true);
    assert.equal(isTaskReminderResolved({ status: "inProgress", deletedAt: null }), false);
  });

  it("reports invalid enabled quiet-hour settings instead of silently sending", () => {
    assert.throws(
      () => isWithinQuietHours(new Date(), "UTC", { enabled: true, start: "25:00", end: "08:00" }),
      /invalid time/i
    );
  });
});
