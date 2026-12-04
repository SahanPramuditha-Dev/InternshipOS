export interface ScheduledWorkdayProgress {
  elapsed: number;
  total: number;
}

export function getScheduledWorkdayProgress(
  startDate: string,
  endDate: string,
  scheduledWeekdays: number[],
  timeZone: string,
  now: Date = new Date()
): ScheduledWorkdayProgress {
  if (!isDateOnly(startDate) || !isDateOnly(endDate) || endDate < startDate) {
    throw new Error("Internship dates are invalid.");
  }
  if (scheduledWeekdays.length === 0 || scheduledWeekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
    throw new Error("Internship schedule is invalid.");
  }

  const today = dateInTimeZone(now, timeZone);
  const throughDate = today < endDate ? today : endDate;
  return {
    elapsed: countWorkdays(startDate, throughDate, scheduledWeekdays),
    total: countWorkdays(startDate, endDate, scheduledWeekdays)
  };
}

function dateInTimeZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  const year = values.get("year");
  const month = values.get("month");
  const day = values.get("day");
  if (!year || !month || !day) throw new Error("Could not determine today's date in your timezone.");
  return `${year}-${month}-${day}`;
}

function countWorkdays(startDate: string, endDate: string, weekdays: number[]): number {
  if (endDate < startDate) return 0;
  let count = 0;
  for (let day = Date.parse(`${startDate}T00:00:00.000Z`); day <= Date.parse(`${endDate}T00:00:00.000Z`); day += 86_400_000) {
    if (weekdays.includes(new Date(day).getUTCDay())) count += 1;
  }
  return count;
}

function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}
