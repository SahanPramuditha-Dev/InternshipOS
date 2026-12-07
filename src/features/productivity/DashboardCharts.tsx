import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import type { CumulativeHoursDatum } from "./dashboardCalculations";

export interface HoursChartDatum {
  date: string;
  minutes: number;
}

export interface TaskTrendDatum {
  date: string;
  completed: number;
}

export function CumulativeHoursChart({ data }: { data: CumulativeHoursDatum[] }) {
  const navigate = useNavigate();
  const compactAxis = data.length > 10;
  const reduceMotion = usePrefersReducedMotion();
  const totals = data[data.length - 1] ?? { actualMinutes: 0, expectedMinutes: 0 };

  return (
    <>
      <div className="cumulative-hours-summary" aria-label="Cumulative hours summary">
        <div><span>Actually logged</span><strong>{formatDuration(totals.actualMinutes)}</strong></div>
        <div><span>Planned by schedule</span><strong>{formatDuration(totals.expectedMinutes)}</strong></div>
        <p>Planned hours follow scheduled workdays; logged hours come from saved activity intervals.</p>
      </div>
      <div className="dashboard-chart cumulative-hours-chart" role="img" aria-label="Cumulative activity hours compared with scheduled hours. Select a date to open its journal.">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 16, right: 16, bottom: 4, left: 0 }} onClick={(event) => {
            const date = event?.activeLabel;
            if (typeof date === "string") navigate(`/journal?date=${encodeURIComponent(date)}`);
          }}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
            <XAxis dataKey="date" interval="preserveStartEnd" minTickGap={24} tickFormatter={(value) => formatAxisDate(String(value), compactAxis)} tickLine={false} axisLine={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
            <YAxis tickFormatter={formatHours} tickLine={false} axisLine={false} width={40} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
            <Tooltip
              labelFormatter={(value) => formatFullDate(String(value))}
              formatter={(value, name) => [formatDuration(Number(value)), name]}
              contentStyle={tooltipStyle}
            />
            <Line type="stepAfter" dataKey="actualMinutes" name="Actual logged" stroke="var(--accent)" strokeWidth={3} dot={{ r: 3, fill: "var(--surface)", stroke: "var(--accent)", strokeWidth: 2 }} activeDot={{ r: 5, fill: "var(--accent)" }} isAnimationActive={!reduceMotion} animationDuration={720} />
            <Line type="stepAfter" dataKey="expectedMinutes" name="Planned by schedule" stroke="var(--chart-target)" strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{ r: 5 }} isAnimationActive={!reduceMotion} animationDuration={720} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="chart-legend" aria-label="Chart legend">
        <span><i className="chart-legend__swatch chart-legend__swatch--line" />Actual logged</span>
        <span><i className="chart-legend__swatch chart-legend__swatch--target" />Planned by schedule</span>
      </div>
      <details className="chart-day-breakdown">
        <summary>Daily breakdown <span>{data.length} days</span></summary>
        <div className="chart-day-links" aria-label="Open journal records by date">
          {data.map((item) => <Link key={item.date} to={`/journal?date=${encodeURIComponent(item.date)}`} aria-label={`Open journal for ${formatFullDate(item.date)}: ${formatDuration(item.actualMinutes)} actual, ${formatDuration(item.expectedMinutes)} planned`} title={formatFullDate(item.date)}>
            <span>{formatAxisDate(item.date, compactAxis)}</span><strong>{formatDuration(item.actualMinutes)} / {formatDuration(item.expectedMinutes)}</strong>
          </Link>)}
        </div>
      </details>
      <p className="chart-caption">Attendance time is tracked separately and isn’t included in logged activity.</p>
    </>
  );
}

export function WeeklyHoursChart({ data, targetMinutes }: { data: HoursChartDatum[]; targetMinutes: number }) {
  const navigate = useNavigate();
  const compactAxis = data.length > 10;
  const reduceMotion = usePrefersReducedMotion();
  return (
    <>
      <div className="dashboard-chart" role="img" aria-label="Recorded work time by day. Select a bar to open that day's journal.">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 16, right: 12, bottom: 4, left: 0 }} onClick={(event) => {
            const date = event?.activeLabel;
            if (typeof date === "string") navigate(`/journal?date=${encodeURIComponent(date)}`);
          }}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
            <XAxis dataKey="date" interval="preserveStartEnd" minTickGap={24} tickFormatter={(value) => formatAxisDate(String(value), compactAxis)} tickLine={false} axisLine={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
            <YAxis domain={[0, (max: number) => Math.max(max, targetMinutes)]} tickFormatter={formatHours} tickLine={false} axisLine={false} width={40} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
            <Tooltip
              cursor={{ fill: "var(--surface-hover)" }}
              labelFormatter={(value) => formatFullDate(String(value))}
              formatter={(value) => [formatDuration(Number(value)), "Recorded time"]}
              contentStyle={tooltipStyle}
            />
            <Bar dataKey="minutes" name="Recorded time" fill="var(--accent)" radius={[5, 5, 0, 0]} maxBarSize={38} isAnimationActive={!reduceMotion} animationDuration={720} />
            {targetMinutes > 0 && <ReferenceLine y={targetMinutes} stroke="var(--chart-target)" strokeWidth={1.5} strokeDasharray="5 4" />}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="chart-legend" aria-label="Chart legend">
        <span><i className="chart-legend__swatch chart-legend__swatch--bar" />Recorded time</span>
        {targetMinutes > 0 && <span><i className="chart-legend__swatch chart-legend__swatch--target" />Daily target · {formatDuration(targetMinutes)}</span>}
      </div>
      <div className="chart-day-links" aria-label="Open journal records by date">
        {data.map((item) => <Link key={item.date} to={`/journal?date=${encodeURIComponent(item.date)}`} aria-label={`Open journal for ${formatFullDate(item.date)}: ${formatDuration(item.minutes)} recorded`} title={formatFullDate(item.date)}>
          <span>{formatAxisDate(item.date, compactAxis)}</span><strong>{formatDuration(item.minutes)}</strong>
        </Link>)}
      </div>
      <p className="chart-caption">Select a bar or date to open its journal entry.</p>
    </>
  );
}

export function TaskTrendChart({ data }: { data: TaskTrendDatum[] }) {
  const navigate = useNavigate();
  const compactAxis = data.length > 10;
  const reduceMotion = usePrefersReducedMotion();
  return (
    <>
      <div className="dashboard-chart" role="img" aria-label="Tasks marked complete by date">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 16, right: 16, bottom: 4, left: 0 }} onClick={(event) => {
            const date = event?.activeLabel;
            if (typeof date === "string") navigate(`/tasks?completedOn=${encodeURIComponent(date)}`);
          }}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
            <XAxis dataKey="date" interval="preserveStartEnd" minTickGap={24} tickFormatter={(value) => formatAxisDate(String(value), compactAxis)} tickLine={false} axisLine={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={34} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
            <Tooltip
              labelFormatter={(value) => formatFullDate(String(value))}
              formatter={(value) => [Number(value), "Tasks completed"]}
              contentStyle={tooltipStyle}
            />
            <Line type="monotone" dataKey="completed" name="Tasks completed" stroke="var(--accent)" strokeWidth={3} dot={{ r: 3.5, fill: "var(--surface)", stroke: "var(--accent)", strokeWidth: 2 }} activeDot={{ r: 5, fill: "var(--accent)" }} isAnimationActive={!reduceMotion} animationDuration={720} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="chart-legend" aria-label="Chart legend">
        <span><i className="chart-legend__swatch chart-legend__swatch--line" />Tasks completed</span>
      </div>
      <div className="chart-day-links" aria-label="Open completed tasks by date">
        {data.map((item) => <Link key={item.date} to={`/tasks?completedOn=${encodeURIComponent(item.date)}`} aria-label={`Open tasks completed on ${formatFullDate(item.date)}: ${item.completed}`} title={formatFullDate(item.date)}>
          <span>{formatAxisDate(item.date, compactAxis)}</span><strong>{item.completed} done</strong>
        </Link>)}
      </div>
      <p className="chart-caption">Completion dates use your internship timezone. Select a point or date to open task records.</p>
    </>
  );
}

const tooltipStyle = {
  border: "1px solid var(--border)",
  borderRadius: 10,
  background: "var(--surface)",
  color: "var(--text-primary)",
  fontSize: 11,
  boxShadow: "0 8px 24px rgb(0 0 0 / 10%)"
};

function usePrefersReducedMotion(): boolean {
  const [reducedMotion, setReducedMotion] = useState(() => typeof window !== "undefined"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReducedMotion(mediaQuery.matches);
    updatePreference();
    mediaQuery.addEventListener("change", updatePreference);
    return () => mediaQuery.removeEventListener("change", updatePreference);
  }, []);
  return reducedMotion;
}

function formatAxisDate(value: string, compact = false): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  return compact
    ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" }).format(date)
    : new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" }).format(date);
}

function formatFullDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" })
    .format(new Date(`${value}T00:00:00.000Z`));
}

function formatHours(value: number): string {
  const hours = value / 60;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
}

function formatDuration(minutes: number): string {
  const roundedMinutes = Math.round(minutes);
  const hours = Math.floor(roundedMinutes / 60);
  const remainingMinutes = roundedMinutes % 60;
  if (hours === 0) return `${remainingMinutes}m`;
  return remainingMinutes === 0 ? `${hours}h` : `${hours}h ${remainingMinutes}m`;
}
