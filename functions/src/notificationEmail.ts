import { createHash } from "node:crypto";

export interface NotificationEmailInput {
  userId: string;
  notificationId: string;
  recipient: string;
  title: string;
  message: string;
}

export function createNotificationEmail(input: NotificationEmailInput) {
  const id = `notification-${createHash("sha256")
    .update(`${input.userId}/${input.notificationId}`)
    .digest("hex")}`;

  return {
    id,
    data: {
      notificationUserId: input.userId,
      notificationId: input.notificationId,
      to: input.recipient,
      message: {
        subject: `InternshipOS: ${input.title}`,
        text: input.message
      }
    }
  };
}
