import { describe, expect, it } from "vitest";
import { createNotificationEmail } from "../../../functions/src/notificationEmail";

describe("notification email records", () => {
  it("creates a stable private outbox record from verified recipient and notification content", () => {
    const input = {
      userId: "user-1",
      notificationId: "internship-placement-1-2",
      recipient: "verified@example.com",
      title: "Internship started",
      message: "Your internship is now active."
    };

    const first = createNotificationEmail(input);
    const repeated = createNotificationEmail(input);
    const otherUser = createNotificationEmail({ ...input, userId: "user-2" });

    expect(first).toEqual(repeated);
    expect(first.id).not.toBe(otherUser.id);
    expect(first.data).toEqual({
      notificationUserId: "user-1",
      notificationId: input.notificationId,
      to: input.recipient,
      message: {
        subject: "InternshipOS: Internship started",
        text: input.message
      }
    });
  });
});
