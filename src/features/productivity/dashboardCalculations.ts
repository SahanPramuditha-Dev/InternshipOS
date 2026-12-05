export type DashboardPeriod = "thisWeek" | "lastWeek" | "thisMonth" | "lastMonth" | "custom";

export interface CumulativeHoursDatum {
  date: string;
  actualMinutes: number;
  expectedMinutes: number;
}

export interface ScheduleSnapshot {
  effectiveFrom: string;
  scheduledWeekdays: number[];
  workingHoursPerDay: number;
}

export interface ScheduleExceptionForDate {
  date: string;
  type: "holiday" | "leave" | "nonWorkingDay" | "specialWorkingDay";
}

export interface ScheduledWorkdayProgress {
  elapsed: number;
  total: number;
  percent: number;
}

export function getScheduledWorkdayProgress(
  startDate: string,
  endDate: string,
  today: string,
  scheduledWeekdays: number[]
): ScheduledWorkdayProgress {
  const total = countScheduledDays(startDate, endDate, scheduledWeekdays);
  const elapsedEndDate = today < startDate ? null : today > endDate ? endDate : today;
  const elapsed = elapsedEndDate
    ? countScheduledDays(startDate, elapsedEndDate, scheduledWeekdays)
    : 0;

  return {
    elapsed,
    total,
    percent: total > 0 ? Math.round(elapsed / total * 100) : 0
  };
}

export type ScheduledDayType = "work" | "leave" | "holiday" | "nonWorkingDay";

export function resolveScheduledDayType(
  date: string,
  current: { scheduledWeekdays: number[] },
  snapshots: ScheduleSnapshot[],
  exceptions: ScheduleExceptionForDate[] = []
): ScheduledDayType {
  const exception = exceptions.find((item) => item.date === date);
  if (exception) {
    if (exception.type === "leave") return "leave";
    if (exception.type === "holiday") return "holiday";
    if (exception.type === "specialWorkingDay") return "work";
    return "nonWorkingDay";
  }

  const schedule = resolveScheduleForDate(
    date,
    { scheduledWeekdays: current.scheduledWeekdays, workingHoursPerDay: 0 },
    snapshots
  );
  const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  return schedule.scheduledWeekdays.includes(weekday) ? "work" : "nonWorkingDay";
}

export function resolveScheduleForDate(
  date: string,
  current: { scheduledWeekdays: number[]; workingHoursPerDay: number },
  snapshots: ScheduleSnapshot[]
): { scheduledWeekdays: number[]; workingHoursPerDay: number } {
  const applicable = snapshots
    .filter((snapshot) => snapshot.effectiveFrom <= date)
    .sort((left, right) => right.effectiveFrom.localeCompare(left.effectiveFrom))[0];
  return applicable
    ? {
        scheduledWeekdays: applicable.scheduledWeekdays,
        workingHoursPerDay: applicable.workingHoursPerDay
      }
    : current;
}

export function buildCumulativeHoursData({
  dates,
  actualMinutesByDate,
  internshipStartDate,
  lifecycleEndDate,
  scheduledWeekdays,
  workingHoursPerDay,
  scheduleSnapshots = []
}: {
  dates: string[];
  actualMinutesByDate: ReadonlyMap<string, number>;
  internshipStartDate: string;
  lifecycleEndDate: string;
  scheduledWeekdays: number[];
  workingHoursPerDay: number;
  scheduleSnapshots?: ScheduleSnapshot[];
}): CumulativeHoursDatum[] {
  let actualMinutes = 0;
  let expectedMinutes = 0;

  return dates.map((date) => {
    const withinLifecycle = date >= internshipStartDate && date <= lifecycleEndDate;
    if (withinLifecycle) {
      actualMinutes += Math.max(0, actualMinutesByDate.get(date) ?? 0);
    }

    const schedule = resolveScheduleForDate(
      date,
      { scheduledWeekdays, workingHoursPerDay },
      scheduleSnapshots
    );
    const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
    if (withinLifecycle && schedule.scheduledWeekdays.includes(weekday)) {
      expectedMinutes += Math.max(0, schedule.workingHoursPerDay) * 60;
    }

    return { date, actualMinutes, expectedMinutes };
  });
}

export function getDashboardDateRange(
  today: string,
  period: DashboardPeriod,
  custom: { start: string; end: string }
): { start: string; end: string } {
  if (period === "custom" && isDateOnly(custom.start) && isDateOnly(custom.end) && custom.start <= custom.end) {
    return {
      start: custom.start < shiftDate(custom.end, -30) ? shiftDate(custom.end, -30) : custom.start,
      end: custom.end
    };
  }
  const thisWeekStart = startOfWeek(today);
  if (period === "lastWeek") return { start: shiftDate(thisWeekStart, -7), end: shiftDate(thisWeekStart, -1) };
  if (period === "thisMonth") return { start: `${today.slice(0, 7)}-01`, end: today };
  if (period === "lastMonth") {
    const lastMonthEnd = shiftDate(`${today.slice(0, 7)}-01`, -1);
    return { start: `${lastMonthEnd.slice(0, 7)}-01`, end: lastMonthEnd };
  }
  return { start: thisWeekStart, end: today };
}

export function startOfWeek(date: string): string {
  const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  return shiftDate(date, -((weekday + 6) % 7));
}

function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function shiftDate(date: string, amount: number): string {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + amount);
  return shifted.toISOString().slice(0, 10);
}

function countScheduledDays(startDate: string, endDate: string, scheduledWeekdays: number[]): number {
  if (endDate < startDate) return 0;
  let count = 0;
  const dayCount = Math.round(
    (new Date(`${endDate}T00:00:00.000Z`).getTime() - new Date(`${startDate}T00:00:00.000Z`).getTime())
    / 86_400_000
  );
  for (let index = 0; index <= dayCount; index += 1) {
    const weekday = new Date(`${shiftDate(startDate, index)}T00:00:00.000Z`).getUTCDay();
    if (scheduledWeekdays.includes(weekday)) count += 1;
  }
  return count;
}
