export type DashboardPeriod = "thisWeek" | "lastWeek" | "thisMonth" | "lastMonth" | "custom";

export interface CumulativeHoursDatum {
  date: string;
  actualMinutes: number;
  expectedMinutes: number;
}

export function buildCumulativeHoursData({
  dates,
  actualMinutesByDate,
  internshipStartDate,
  lifecycleEndDate,
  scheduledWeekdays,
  workingHoursPerDay
}: {
  dates: string[];
  actualMinutesByDate: ReadonlyMap<string, number>;
  internshipStartDate: string;
  lifecycleEndDate: string;
  scheduledWeekdays: number[];
  workingHoursPerDay: number;
}): CumulativeHoursDatum[] {
  let actualMinutes = 0;
  let expectedMinutes = 0;

  return dates.map((date) => {
    const withinLifecycle = date >= internshipStartDate && date <= lifecycleEndDate;
    if (withinLifecycle) {
      actualMinutes += Math.max(0, actualMinutesByDate.get(date) ?? 0);
    }

    const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
    if (withinLifecycle && scheduledWeekdays.includes(weekday)) {
      expectedMinutes += Math.max(0, workingHoursPerDay) * 60;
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
