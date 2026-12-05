import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Printer, TrendingUp } from "lucide-react";
import { AppSelect } from "../../app/AppSelect";
import { PageHeader } from "../../app/PageHeader";
import { getFirebaseClient } from "../../lib/firebase/client";
import { useAuth } from "../auth/AuthProvider";
import { downloadInternshipCsvReport, exportAccountData } from "../account/accountService";
import { NotificationPageLayout } from "../notifications/NotificationPageLayout";

type ReportPeriod = "week" | "month" | "internship";

export function ReportsPage() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<ReportPeriod>("month");
  const [selectedInternshipId, setSelectedInternshipId] = useState("all");
  const [error, setError] = useState("");

  const reportQuery = useQuery({
    queryKey: ["account-report", user?.uid],
    enabled: Boolean(user),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      return exportAccountData(await client.getFirestore(), user.uid);
    }
  });

  const data = reportQuery.data;
  const internships = data?.internships ?? [];
  const selectedInternship = selectedInternshipId === "all"
    ? internships
    : internships.filter((internship) => internship.id === selectedInternshipId);

  const today = data?.exportedAt.slice(0, 10) ?? new Date().toISOString().slice(0, 10);
  const periodStart = period === "week"
    ? shiftDate(today, -((new Date(`${today}T00:00:00.000Z`).getUTCDay() + 6) % 7))
    : period === "month"
      ? `${today.slice(0, 7)}-01`
      : "";
  const withinPeriod = (date: string) => period === "internship" || (!periodStart || (date >= periodStart && date <= today));

  const totals = selectedInternship.reduce((summary, internship) => {
    const taskRows = period === "internship"
      ? internship.tasks
      : internship.tasks.filter((task) => {
        if (task.data.status === "done") {
          return withinPeriod(String(task.data.actualCompletedDate ?? getTimestampDate(task.data.completedAt) ?? ""));
        }
        return withinPeriod(String(task.data.dueDate ?? task.data.startDate ?? ""));
      });
    summary.tasks += taskRows.length;
    summary.completedTasks += taskRows.filter((task) => task.data.status === "done").length;
    summary.dailyLogs += internship.dailyLogs.filter((entry) => withinPeriod(String(entry.data.businessDate ?? entry.id))).length;
    summary.attendanceDays += internship.attendanceDays.filter((day) => withinPeriod(day.id)).length;
    summary.skills += internship.skills.length;
    summary.goals += internship.goals.length;
    summary.learningActivities += internship.learningActivities.filter((activity) => withinPeriod(String(activity.data.activityDate ?? today))).length;
    return summary;
  }, {
    tasks: 0,
    completedTasks: 0,
    dailyLogs: 0,
    attendanceDays: 0,
    skills: 0,
    goals: 0,
    learningActivities: 0
  });

  async function downloadCsv() {
    if (!data) return;
    try {
      downloadInternshipCsvReport(data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The CSV report could not be exported.");
    }
  }

  function printReport() {
    setError("");
    window.print();
  }

  return (
    <NotificationPageLayout title="Reports" hidePageTitle area="reports">
      <div className="reports-page" id="reports-print-area">
        <PageHeader
          eyebrow="PROGRESS REPORTS"
          title="Internship reports"
          description="Generated from saved internship records. Historical corrections and late entries remain visible in the source data."
          actions={<div className="reports-actions">
            <button type="button" onClick={downloadCsv} disabled={!data}><Download size={15} /> CSV summary</button>
            <button type="button" onClick={printReport} disabled={!data}><Printer size={15} /> Print / PDF</button>
          </div>}
        />

        {error && <p className="reports-error" role="alert">{error}</p>}

        <div className="reports-filters">
          <div>
            <label htmlFor="reports-period">Period</label>
            <AppSelect id="reports-period" aria-label="Period" value={period} onChange={(event) => setPeriod(event.target.value as ReportPeriod)}>
              <option value="week">This week</option>
              <option value="month">This month</option>
              <option value="internship">Whole internship</option>
            </AppSelect>
          </div>
          <div>
            <label htmlFor="reports-internship">Internship</label>
            <AppSelect id="reports-internship" aria-label="Internship" value={selectedInternshipId} onChange={(event) => setSelectedInternshipId(event.target.value)}>
              <option value="all">All internships</option>
              {internships.map((internship) => (
                <option key={internship.id} value={internship.id}>
                  {String(internship.data.position ?? "Internship")} · {String(internship.data.company ?? "")}
                </option>
              ))}
            </AppSelect>
          </div>
        </div>

        {reportQuery.isLoading ? (
          <p role="status" className="reports-status">Generating report…</p>
        ) : reportQuery.error ? (
          <div className="reports-load-error" role="alert">
            <p className="reports-error">{reportQuery.error instanceof Error ? reportQuery.error.message : "The report could not be loaded."}</p>
            <button type="button" disabled={reportQuery.isFetching} onClick={() => void reportQuery.refetch()}>
              {reportQuery.isFetching ? "Retrying…" : "Try again"}
            </button>
          </div>
        ) : (
          <>
            <section className="reports-metrics" aria-label="Report summary">
              {[
                ["Tasks", totals.tasks],
                ["Completed tasks", totals.completedTasks],
                ["Journal entries", totals.dailyLogs],
                ["Attendance days", totals.attendanceDays],
                ["Late journal entries", selectedInternship.reduce((sum, internship) => sum + internship.dailyLogs.filter((entry) =>
                  entry.data.isLate === true && withinPeriod(String(entry.data.businessDate ?? entry.id))
                ).length, 0)],
                ["Skills (all records)", totals.skills],
                ["Learning activities", totals.learningActivities],
                ["Goals (all records)", totals.goals]
              ].map(([label, value]) => (
                <article className="app-panel" key={String(label)}><TrendingUp size={16} /><span>{label}</span><strong>{value}</strong></article>
              ))}
            </section>

            <section className="reports-list">
              <h2>Internship record summary</h2>
              <p className="reports-status">Skills and goals include archived records. Skills, goals, leave requests, and overtime approval counts are all-time totals, regardless of the selected date range.</p>
              {selectedInternship.length ? selectedInternship.map((internship) => (
                (() => {
                  const periodTasks = period === "internship" ? internship.tasks : internship.tasks.filter((task) => {
                    if (task.data.status === "done") {
                      return withinPeriod(String(task.data.actualCompletedDate ?? getTimestampDate(task.data.completedAt) ?? ""));
                    }
                    return withinPeriod(String(task.data.dueDate ?? task.data.startDate ?? ""));
                  });
                  const periodLogs = internship.dailyLogs.filter((entry) => withinPeriod(String(entry.data.businessDate ?? entry.id)));
                  const periodAttendance = internship.attendanceDays.filter((day) => withinPeriod(day.id));
                  const periodLearning = internship.learningActivities.filter((activity) => withinPeriod(String(activity.data.activityDate ?? today)));
                  return (
                <article className="app-panel" key={internship.id}>
                  <h3>{String(internship.data.position ?? "Internship")} · {String(internship.data.company ?? "")}</h3>
                  <dl>
                    <div><dt>Status</dt><dd>{String(internship.data.status ?? "")}</dd></div>
                    <div><dt>Start</dt><dd>{String(internship.data.startDate ?? "")}</dd></div>
                    <div><dt>End / expected end</dt><dd>{String(internship.data.actualEndDate ?? internship.data.endDate ?? "")}</dd></div>
                    <div><dt>Tasks</dt><dd>{periodTasks.length} total · {periodTasks.filter((task) => task.data.status === "done").length} completed</dd></div>
                    <div><dt>Journal</dt><dd>{periodLogs.length} entries</dd></div>
                    <div><dt>Attendance</dt><dd>{periodAttendance.length} dates recorded</dd></div>
                    <div><dt>Overtime</dt><dd>{periodAttendance.reduce((sum, day) => sum + (Number(day.data.overtimeMinutes) || 0), 0)} minutes</dd></div>
                    <div><dt>Leave</dt><dd>{periodAttendance.filter((day) => day.data.dayType === "leave").length} dates · {internship.leaveRequests.length} requests</dd></div>
                    <div><dt>Learning</dt><dd>{periodLearning.length} activities</dd></div>
                    <div><dt>Goals</dt><dd>{internship.goals.length} tracked</dd></div>
                    <div><dt>Skills</dt><dd>{internship.skills.length} tracked</dd></div>
                    <div><dt>Overtime approval</dt><dd>{internship.overtimeRequests.filter((request) => request.data.approvalStatus === "approved").length} approved · {internship.overtimeRequests.filter((request) => request.data.approvalStatus === "requested").length} requested</dd></div>
                  </dl>
                </article>
                  );
                })()
              )) : <p>No internship records available.</p>}
            </section>
          </>
        )}
      </div>
    </NotificationPageLayout>
  );
}

function shiftDate(date: string, amount: number): string {
  const parsed = new Date(`${date}T00:00:00.000Z`);
  parsed.setUTCDate(parsed.getUTCDate() + amount);
  return parsed.toISOString().slice(0, 10);
}

function getTimestampDate(value: unknown): string {
  if (!value || typeof value !== "object" || !("toDate" in value)) return "";
  const timestamp = value as { toDate: () => Date };
  const date = timestamp.toDate();
  return Number.isNaN(date.valueOf()) ? "" : date.toISOString().slice(0, 10);
}
