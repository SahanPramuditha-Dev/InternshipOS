interface QuietHours {
  enabled: boolean;
  start: string;
  end: string;
}

export function isWithinQuietHours(
  now: Date,
  timezone: string,
  value: unknown
): boolean {
  if (!isRecord(value) || value.enabled === false) return false;
  if (value.enabled !== true) throw new Error("Saved quiet hours are invalid.");
  if (typeof value.start !== "string" || typeof value.end !== "string") {
    throw new Error("Saved quiet hours are invalid.");
  }
  const quietHours: QuietHours = {
    enabled: true,
    start: value.start,
    end: value.end
  };
  const start = parseTime(quietHours.start);
  const end = parseTime(quietHours.end);
  if (!Number.isFinite(now.getTime())) throw new Error("Reminder time is invalid.");

  const parts = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  const current = hour * 60 + minute;

  if (start === end) return false;
  return start < end
    ? current >= start && current < end
    : current >= start || current < end;
}

export function isTaskReminderResolved(task: { status?: unknown; deletedAt?: unknown }): boolean {
  return task.status === "done" || task.status === "cancelled" || task.deletedAt != null;
}

function parseTime(value: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) throw new Error("Saved quiet hours contain an invalid time.");
  return Number(match[1]) * 60 + Number(match[2]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
