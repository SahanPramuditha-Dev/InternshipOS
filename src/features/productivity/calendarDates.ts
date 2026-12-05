export type CalendarView = "month" | "week" | "day" | "agenda";

export interface CalendarDateRange {
  start: string;
  end: string;
}

export function getCalendarDateRange(view: CalendarView, selectedDate: string): CalendarDateRange {
  const date = parseUtcDate(selectedDate);
  if (view === "day") return { start: selectedDate, end: selectedDate };
  if (view === "week") {
    const start = shiftUtcDate(selectedDate, -((date.getUTCDay() + 6) % 7));
    return { start, end: shiftUtcDate(start, 6) };
  }
  if (view === "agenda") return { start: selectedDate, end: shiftUtcDate(selectedDate, 29) };

  const firstOfMonth = `${selectedDate.slice(0, 7)}-01`;
  const lastOfMonth = formatUtcDate(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)));
  const firstWeekday = parseUtcDate(firstOfMonth).getUTCDay();
  const start = shiftUtcDate(firstOfMonth, -((firstWeekday + 6) % 7));
  const lastWeekday = parseUtcDate(lastOfMonth).getUTCDay();
  const end = shiftUtcDate(lastOfMonth, (7 - ((lastWeekday + 6) % 7) - 1 + 7) % 7);
  return { start, end };
}

export function shiftCalendarDate(view: CalendarView, selectedDate: string, direction: -1 | 1): string {
  if (view === "month") {
    const current = parseUtcDate(selectedDate);
    current.setUTCDate(1);
    current.setUTCMonth(current.getUTCMonth() + direction);
    return formatUtcDate(current);
  }
  return shiftUtcDate(selectedDate, direction * (view === "week" ? 7 : view === "agenda" ? 30 : 1));
}

export function shiftUtcDate(date: string, days: number): string {
  const shifted = parseUtcDate(date);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return formatUtcDate(shifted);
}

export function formatUtcDate(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function getCalendarDays(range: CalendarDateRange): string[] {
  const days: string[] = [];
  for (let date = range.start; date <= range.end; date = shiftUtcDate(date, 1)) days.push(date);
  return days;
}

export function formatCalendarRange(view: CalendarView, selectedDate: string, locale?: string): string {
  const date = parseUtcDate(selectedDate);
  if (view === "month") {
    return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
  }
  if (view === "day") {
    return new Intl.DateTimeFormat(locale, { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
  }
  const range = getCalendarDateRange(view, selectedDate);
  const start = parseUtcDate(range.start);
  const end = parseUtcDate(range.end);
  const startLabel = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" }).format(start);
  const endLabel = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(end);
  return `${startLabel} – ${endLabel}`;
}

function parseUtcDate(value: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.valueOf()) || formatUtcDate(date) !== value) {
    throw new Error("Choose a valid calendar date.");
  }
  return date;
}
