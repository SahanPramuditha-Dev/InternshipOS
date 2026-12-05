import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { ArrowRight, ArrowUpRight, BriefcaseBusiness, CalendarDays, CheckCircle2, Clock3, GraduationCap, ListChecks, Pencil, Plus, Sparkles, Target, Users } from "lucide-react";
import { AppSelect } from "../../app/AppSelect";
import { getFirebaseClient } from "../../lib/firebase/client";
import {
  listDashboardGoals,
  listDashboardSkills,
  listDashboardEvents,
  getLatestSupervisorFeedback,
  type DashboardEvent,
  type DashboardGoal,
  type DashboardSkill,
  type SupervisorFeedback
} from "../productivity/dashboardService";
import {
  deleteInternshipWorkspaceRecord,
  listInternshipWorkspaceRecords,
  saveInternshipWorkspaceRecord,
  type InternshipContact,
  type InternshipMilestone,
  type InternshipObjective,
  type InternshipResponsibility,
  type InternshipReview,
  type ScheduleException,
  type LeaveRequest,
  type OvertimeRequest,
  type WorkspaceCollection,
  type WorkspaceRecord
} from "./internshipWorkspaceService";
import type { Internship } from "../internship/internshipService";
import { listTasks, type Activity, type AttendanceDay, type DailyLog, type Task } from "../productivity/productivityService";

type WorkspaceTab = "overview" | "objectives" | "responsibilities" | "people" | "schedule" | "timeline";
type RecordCollection = WorkspaceCollection;
interface TimelineRow {
  id: string;
  title: string;
  date: string;
  kind: string;
  notes: string;
  goalId: string | null;
  milestone: InternshipMilestone | null;
  href: string | null;
}

interface WorkspaceRecords {
  objectives: InternshipObjective[];
  responsibilities: InternshipResponsibility[];
  contacts: InternshipContact[];
  milestones: InternshipMilestone[];
  scheduleExceptions: ScheduleException[];
  reviews: InternshipReview[];
  leaveRequests: LeaveRequest[];
  overtimeRequests: OvertimeRequest[];
  nextCursors: Partial<Record<RecordCollection, QueryDocumentSnapshot | null>>;
  goals: DashboardGoal[];
  skills: DashboardSkill[];
  tasks: Task[];
  events: DashboardEvent[];
  feedback: SupervisorFeedback | null;
}

interface WorkspaceSummary {
  activities: Activity[];
  logs: DailyLog[];
  tasks: Task[];
  attendanceDays: AttendanceDay[];
}

const tabs: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "objectives", label: "Objectives" },
  { id: "responsibilities", label: "Responsibilities" },
  { id: "people", label: "People" },
  { id: "schedule", label: "Schedule" },
  { id: "timeline", label: "Timeline" }
];

export function InternshipWorkspace({
  uid,
  internship,
  timezone,
  summary,
  onEdit
}: {
  uid: string;
  internship: Internship;
  timezone: string;
  summary?: WorkspaceSummary;
  onEdit: () => void;
}) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<WorkspaceTab>("overview");
  const [formCollection, setFormCollection] = useState<RecordCollection | null>(null);
  const [editing, setEditing] = useState<WorkspaceRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadingMore, setLoadingMore] = useState<RecordCollection | null>(null);
  const [removeRequest, setRemoveRequest] = useState<{ collection: RecordCollection; record: WorkspaceRecord } | null>(null);
  const [removing, setRemoving] = useState(false);
  const removeDialogRef = useRef<HTMLDialogElement>(null);
  const recordsQuery = useQuery({
    queryKey: ["internship-workspace-details", uid, internship.id],
    queryFn: async (): Promise<WorkspaceRecords> => {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      const firestore = await client.getFirestore();
      const currentDate = dateOnly(new Date(), internship.timezone || timezone);
      const eventEnd = shiftDate(currentDate, 60);
      const eventStart = internship.startDate > shiftDate(currentDate, -365)
        ? internship.startDate
        : shiftDate(currentDate, -365);
      const [objectives, responsibilities, contacts, milestones, scheduleExceptions, reviews, leaveRequests, overtimeRequests, goals, skills, tasks, events, feedback] = await Promise.all([
        listInternshipWorkspaceRecords<InternshipObjective>(firestore, uid, internship.id, "objectives"),
        listInternshipWorkspaceRecords<InternshipResponsibility>(firestore, uid, internship.id, "responsibilities"),
        listInternshipWorkspaceRecords<InternshipContact>(firestore, uid, internship.id, "contacts"),
        listInternshipWorkspaceRecords<InternshipMilestone>(firestore, uid, internship.id, "milestones"),
        listInternshipWorkspaceRecords<ScheduleException>(firestore, uid, internship.id, "scheduleExceptions"),
        listInternshipWorkspaceRecords<InternshipReview>(firestore, uid, internship.id, "reviews"),
        listInternshipWorkspaceRecords<LeaveRequest>(firestore, uid, internship.id, "leaveRequests"),
        listInternshipWorkspaceRecords<OvertimeRequest>(firestore, uid, internship.id, "overtimeRequests"),
        listDashboardGoals(firestore, uid, internship.id),
        listDashboardSkills(firestore, uid, internship.id),
        listTasks(firestore, uid, internship.id),
        eventStart <= eventEnd ? listDashboardEvents(firestore, uid, internship.id, eventStart, eventEnd) : Promise.resolve([]),
        getLatestSupervisorFeedback(firestore, uid, internship.id)
      ]);
      return {
        objectives: objectives.items,
        responsibilities: responsibilities.items,
        contacts: contacts.items,
        milestones: milestones.items,
        scheduleExceptions: scheduleExceptions.items,
        reviews: reviews.items,
        leaveRequests: leaveRequests.items,
        overtimeRequests: overtimeRequests.items,
        nextCursors: {
          objectives: objectives.nextCursor,
          responsibilities: responsibilities.nextCursor,
          contacts: contacts.nextCursor,
          milestones: milestones.nextCursor,
          scheduleExceptions: scheduleExceptions.nextCursor,
          leaveRequests: leaveRequests.nextCursor,
          overtimeRequests: overtimeRequests.nextCursor,
          reviews: reviews.nextCursor
        },
        goals, skills, tasks, events, feedback
      };
    },
    staleTime: 30_000
  });

  async function submitRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formCollection) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const id = editing?.id ?? "";
    const revision = editing?.revision ?? 0;
    let record: WorkspaceRecord;
    if (formCollection === "objectives") {
      const status = String(data.get("status") ?? "notStarted") as InternshipObjective["status"];
      const progress = Number(data.get("progress") ?? 0);
      record = {
        id, revision, title: String(data.get("title") ?? ""), description: String(data.get("description") ?? ""),
        category: String(data.get("category") ?? ""), priority: String(data.get("priority") ?? "medium") as InternshipObjective["priority"],
        startDate: String(data.get("startDate") ?? ""), targetDate: String(data.get("targetDate") ?? ""),
        status, progress: status === "completed" ? 100 : progress,
        relatedSkillIds: data.getAll("relatedSkillIds").map(String),
        relatedGoalIds: data.getAll("relatedGoalIds").map(String),
        relatedTaskIds: data.getAll("relatedTaskIds").map(String),
        relatedJournalDates: parseDateList(String(data.get("relatedJournalDates") ?? ""))
      };
    } else if (formCollection === "responsibilities") {
      record = {
        id, revision, title: String(data.get("title") ?? ""), description: String(data.get("description") ?? ""),
        category: String(data.get("category") ?? ""), expectedOutcome: String(data.get("expectedOutcome") ?? ""),
        actualAccomplishment: String(data.get("actualAccomplishment") ?? ""),
        startDate: String(data.get("startDate") ?? ""), status: String(data.get("status") ?? "active") as InternshipResponsibility["status"],
        relatedTaskIds: data.getAll("relatedTaskIds").map(String),
        relatedAchievementIds: data.getAll("relatedAchievementIds").map(String)
      };
    } else if (formCollection === "contacts") {
      record = {
        id, revision, name: String(data.get("name") ?? ""), position: String(data.get("position") ?? ""),
        department: String(data.get("department") ?? ""), email: String(data.get("email") ?? ""),
        phone: String(data.get("phone") ?? ""), notes: String(data.get("notes") ?? "")
      };
    } else if (formCollection === "milestones") {
      record = {
        id, revision, title: String(data.get("title") ?? ""), date: String(data.get("date") ?? ""),
        type: String(data.get("type") ?? "milestone") as InternshipMilestone["type"],
        notes: String(data.get("notes") ?? ""), goalId: String(data.get("goalId") ?? "") || null
      };
    } else if (formCollection === "scheduleExceptions") {
      record = {
        id, revision, date: String(data.get("date") ?? ""),
        type: String(data.get("type") ?? "holiday") as ScheduleException["type"],
        note: String(data.get("note") ?? ""),
        leaveType: String(data.get("leaveType") ?? "annual") as ScheduleException["leaveType"],
        approvalStatus: String(data.get("approvalStatus") ?? "requested") as ScheduleException["approvalStatus"],
        halfDay: data.get("halfDay") === "on"
      };
    } else if (formCollection === "leaveRequests") {
      record = {
        id, revision,
        startDate: String(data.get("startDate") ?? ""),
        endDate: String(data.get("endDate") ?? ""),
        leaveType: String(data.get("leaveType") ?? "annual") as LeaveRequest["leaveType"],
        status: String(data.get("status") ?? "requested") as LeaveRequest["status"],
        halfDay: data.get("halfDay") === "on",
        note: String(data.get("note") ?? "")
      };
    } else if (formCollection === "overtimeRequests") {
      record = {
        id, revision,
        date: String(data.get("date") ?? ""),
        minutes: Number(data.get("minutes") ?? 0),
        reason: String(data.get("reason") ?? ""),
        source: String(data.get("source") ?? "voluntary") as OvertimeRequest["source"],
        approvalStatus: String(data.get("approvalStatus") ?? "requested") as OvertimeRequest["approvalStatus"],
        compensationStatus: String(data.get("compensationStatus") ?? "pending") as OvertimeRequest["compensationStatus"]
      };
    } else {
      record = {
        id, revision, date: String(data.get("date") ?? ""),
        type: String(data.get("type") ?? "checkIn") as InternshipReview["type"],
        from: String(data.get("from") ?? ""),
        comment: String(data.get("comment") ?? ""),
        nextSteps: String(data.get("nextSteps") ?? ""),
        relatedGoalIds: data.getAll("relatedGoalIds").map(String)
      };
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      await saveInternshipWorkspaceRecord(await client.getFirestore(), uid, internship.id, formCollection, record);
      await queryClient.invalidateQueries({ queryKey: ["internship-workspace-details", uid, internship.id] });
      setNotice(`${formCollection === "scheduleExceptions" ? "Schedule exception" : formCollection === "reviews" ? "Review" : formCollection.slice(0, -1)} saved.`);
      setFormCollection(null);
      setEditing(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The internship record could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function removeRecord() {
    if (!removeRequest || removing) return;
    const { collection, record } = removeRequest;
    setRemoving(true);
    setError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      await deleteInternshipWorkspaceRecord(await client.getFirestore(), uid, internship.id, collection, record.id);
      await queryClient.invalidateQueries({ queryKey: ["internship-workspace-details", uid, internship.id] });
      setNotice("Record removed.");
      setRemoveRequest(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The internship record could not be removed.");
    } finally {
      setRemoving(false);
    }
  }

  async function loadMore(collection: RecordCollection) {
    const cursor = recordsQuery.data?.nextCursors[collection];
    if (!cursor || loadingMore) return;
    setLoadingMore(collection);
    setError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      const page = await listInternshipWorkspaceRecords<WorkspaceRecord>(
        await client.getFirestore(), uid, internship.id, collection, cursor
      );
      queryClient.setQueryData<WorkspaceRecords>(["internship-workspace-details", uid, internship.id], (current) => {
        if (!current) return current;
        const items = [...current[collection], ...page.items] as WorkspaceRecord[];
        return { ...current, [collection]: items, nextCursors: { ...current.nextCursors, [collection]: page.nextCursor } };
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "More records could not be loaded.");
    } finally {
      setLoadingMore(null);
    }
  }

  const records = recordsQuery.data;
  const statusLabel = internship.status === "notStarted" ? "Upcoming"
    : internship.status === "active" ? "Active"
      : internship.status === "completed" ? "Completed"
        : internship.status === "cancelled" ? "Cancelled" : "Archived";
  const today = new Date();
  const todayDate = dateOnly(today, timezone);
  const calendarDays = Math.max(1, daysBetween(internship.startDate, internship.endDate) + 1);
  const completedAt = timestampToDate(internship.completedAt);
  const actualCompletionDate = internship.actualEndDate
    ?? (completedAt ? dateOnly(completedAt, timezone) : null);
  const progressDate = (internship.status === "completed" || internship.status === "archived")
    ? actualCompletionDate ?? todayDate
    : todayDate;
  const elapsedDays = progressDate < internship.startDate ? 0
    : Math.min(calendarDays, daysBetween(internship.startDate, progressDate) + 1);
  const timeProgress = Math.round(elapsedDays / calendarDays * 100);
  const canEdit = internship.status === "notStarted" || internship.status === "active";
  const journeyNote = internship.status === "completed"
    ? `Completed ${formatDate(actualCompletionDate ?? internship.endDate)}`
    : internship.status === "archived" ? "Placement archived"
      : internship.status === "cancelled" ? "Placement cancelled"
        : `${Math.max(0, calendarDays - elapsedDays)} days remaining`;

  useEffect(() => {
    const dialog = removeDialogRef.current;
    if (!dialog) return;
    if (removeRequest && !dialog.open) dialog.showModal();
    if (!removeRequest && dialog.open) dialog.close();
  }, [removeRequest]);

  return (
    <section className="internship-workspace mt-7" aria-labelledby="internship-workspace-heading">
      <header className="internship-workspace__identity">
        <div className="internship-workspace__identity-main">
          <CompanyMark internship={internship} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`internship-status internship-status--${internship.status}`}>{statusLabel}</span>
              <span className="internship-workspace__type">{internship.type} · {humanArrangement(internship.workArrangement)}</span>
            </div>
            <h2 id="internship-workspace-heading" className="internship-workspace__position">{internship.position}</h2>
            <p className="internship-workspace__company">{internship.company}{internship.department ? ` · ${internship.department}` : ""}</p>
            <p className="internship-workspace__dates"><CalendarDays size={14} aria-hidden="true" />{formatDate(internship.startDate)} – {formatDate(internship.endDate)} <span aria-hidden="true">·</span> {internship.location || "Location not set"}</p>
          </div>
        </div>
        <div className="internship-workspace__journey">
          <div
            className="internship-workspace__journey-ring"
            role="img"
            aria-label={`${timeProgress}% of internship calendar duration elapsed`}
            style={{ "--journey-target": `${timeProgress}%` } as CSSProperties}
          >
            <span>{timeProgress}%</span>
          </div>
          <div>
            <span className="internship-workspace__journey-label">YOUR PLACEMENT</span>
            <strong>{elapsedDays} of {calendarDays} days</strong>
            <small>{journeyNote}</small>
          </div>
        </div>
        {canEdit && <button className="internship-workspace__edit" type="button" onClick={onEdit}><Pencil size={14} aria-hidden="true" /> Edit details</button>}
      </header>

      <nav className="internship-workspace__tabs" role="tablist" aria-label="Internship sections">
        {tabs.map((item) => (
          <button id={`internship-tab-${item.id}`} key={item.id} className={tab === item.id ? "is-active" : ""} type="button" role="tab" aria-controls={`internship-panel-${item.id}`} aria-selected={tab === item.id} tabIndex={tab === item.id ? 0 : -1} onClick={() => { setTab(item.id); setFormCollection(null); setEditing(null); }} onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const index = tabs.findIndex((candidate) => candidate.id === item.id);
            const nextIndex = (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
            const next = tabs[nextIndex];
            setTab(next.id);
            setFormCollection(null);
            setEditing(null);
            document.getElementById(`internship-tab-${next.id}`)?.focus();
          }}>
            {item.label}
          </button>
        ))}
      </nav>
      <label className="internship-workspace__mobile-section-picker">
        <span>Section</span>
        <AppSelect
          aria-label="Internship section"
          value={tab}
          onChange={(event) => {
            const nextTab = tabs.find((item) => item.id === event.currentTarget.value);
            if (!nextTab) return;
            setTab(nextTab.id);
            setFormCollection(null);
            setEditing(null);
          }}
        >
          {tabs.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </AppSelect>
      </label>

      {error && <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{error}</p>}
      {notice && <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900" role="status">{notice}</p>}
      {recordsQuery.isLoading ? <WorkspaceLoading /> : recordsQuery.error ? (
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900" role="alert">
          <p className="font-semibold">Internship details could not be loaded</p>
          <p className="mt-1">{recordsQuery.error instanceof Error ? recordsQuery.error.message : "Check your connection and try again."}</p>
          <button className="mt-3 underline underline-offset-4" type="button" onClick={() => void recordsQuery.refetch()}>Retry</button>
        </div>
      ) : records ? (
        <div id={`internship-panel-${tab}`} className="internship-workspace__content" role="tabpanel" aria-labelledby={`internship-tab-${tab}`}>
          {tab === "overview" && <OverviewPanel
            internship={internship}
            actualCompletionDate={actualCompletionDate}
            progress={timeProgress}
            elapsedDays={elapsedDays}
            totalDays={calendarDays}
            records={records}
            summary={summary}
            today={todayDate}
            onAddObjective={() => { setTab("objectives"); setFormCollection("objectives"); setEditing(null); }}
            onAddMilestone={() => { setTab("timeline"); setFormCollection("milestones"); setEditing(null); }}
          />}
          {tab === "objectives" && <RecordPanel
            title="Internship objectives"
            description="Track intended outcomes independently from elapsed internship time."
            collection="objectives"
            records={records.objectives}
            canEdit={canEdit}
            formCollection={formCollection}
            editing={editing}
            onAdd={() => { setFormCollection("objectives"); setEditing(null); }}
            onEdit={(record) => { setFormCollection("objectives"); setEditing(record); }}
            onRemove={(record) => setRemoveRequest({ collection: "objectives", record })}
            onCancel={() => { setFormCollection(null); setEditing(null); }}
            onSubmit={submitRecord}
            onProgress={async (objective, progress) => {
              const next = { ...objective, progress, status: progress === 100 ? "completed" as const : progress > 0 ? "inProgress" as const : "notStarted" as const };
              await updateRecord("objectives", next);
            }}
            saving={saving}
            goals={records.goals}
            skills={records.skills}
            tasks={records.tasks}
            hasMore={Boolean(records.nextCursors.objectives)}
            loadingMore={loadingMore === "objectives"}
            onLoadMore={() => void loadMore("objectives")}
          />}
          {tab === "responsibilities" && <RecordPanel
            title="Responsibilities"
            description="Keep assigned scope and expected outcomes distinct from completed work."
            collection="responsibilities"
            records={records.responsibilities}
            canEdit={canEdit}
            formCollection={formCollection}
            editing={editing}
            onAdd={() => { setFormCollection("responsibilities"); setEditing(null); }}
            onEdit={(record) => { setFormCollection("responsibilities"); setEditing(record); }}
            onRemove={(record) => setRemoveRequest({ collection: "responsibilities", record })}
            onCancel={() => { setFormCollection(null); setEditing(null); }}
            onSubmit={submitRecord}
            saving={saving}
            tasks={records.tasks}
            hasMore={Boolean(records.nextCursors.responsibilities)}
            loadingMore={loadingMore === "responsibilities"}
            onLoadMore={() => void loadMore("responsibilities")}
          />}
          {tab === "people" && <PeoplePanel
            internship={internship}
            contacts={records.contacts}
            canEdit={canEdit}
            formCollection={formCollection}
            editing={editing}
            onAdd={() => { setFormCollection("contacts"); setEditing(null); }}
            onEdit={(record) => { setFormCollection("contacts"); setEditing(record); }}
            onRemove={(record) => setRemoveRequest({ collection: "contacts", record })}
            onCancel={() => { setFormCollection(null); setEditing(null); }}
            onSubmit={submitRecord}
            saving={saving}
            hasMore={Boolean(records.nextCursors.contacts)}
            loadingMore={loadingMore === "contacts"}
            onLoadMore={() => void loadMore("contacts")}
          />}
          {tab === "schedule" && <>
            <SchedulePanel internship={internship} timezone={timezone} canEdit={canEdit} onEdit={onEdit} />
            <div className="mt-8 border-t border-slate-200 pt-6">
              <RecordPanel title="Schedule exceptions" description="Record planned holidays, leave, non-working days, and one-off working days. These notes do not alter attendance records." collection="scheduleExceptions" records={records.scheduleExceptions} canEdit={canEdit} formCollection={formCollection} editing={editing} onAdd={() => { setFormCollection("scheduleExceptions"); setEditing(null); }} onEdit={(record) => { setFormCollection("scheduleExceptions"); setEditing(record); }} onRemove={(record) => setRemoveRequest({ collection: "scheduleExceptions", record })} onCancel={() => { setFormCollection(null); setEditing(null); }} onSubmit={submitRecord} saving={saving} hasMore={Boolean(records.nextCursors.scheduleExceptions)} loadingMore={loadingMore === "scheduleExceptions"} onLoadMore={() => void loadMore("scheduleExceptions")} />
            </div>
            <div className="mt-8 border-t border-slate-200 pt-6">
              <RecordPanel title="Leave requests" description="Preserve leave dates, approval decisions and half-day records separately from actual attendance." collection="leaveRequests" records={records.leaveRequests} canEdit={canEdit} formCollection={formCollection} editing={editing} onAdd={() => { setFormCollection("leaveRequests"); setEditing(null); }} onEdit={(record) => { setFormCollection("leaveRequests"); setEditing(record); }} onRemove={(record) => setRemoveRequest({ collection: "leaveRequests", record })} onCancel={() => { setFormCollection(null); setEditing(null); }} onSubmit={submitRecord} saving={saving} hasMore={Boolean(records.nextCursors.leaveRequests)} loadingMore={loadingMore === "leaveRequests"} onLoadMore={() => void loadMore("leaveRequests")} />
            </div>
            <div className="mt-8 border-t border-slate-200 pt-6">
              <RecordPanel title="Overtime requests" description="Track duration, origin, approval and compensation without inventing approved overtime." collection="overtimeRequests" records={records.overtimeRequests} canEdit={canEdit} formCollection={formCollection} editing={editing} onAdd={() => { setFormCollection("overtimeRequests"); setEditing(null); }} onEdit={(record) => { setFormCollection("overtimeRequests"); setEditing(record); }} onRemove={(record) => setRemoveRequest({ collection: "overtimeRequests", record })} onCancel={() => { setFormCollection(null); setEditing(null); }} onSubmit={submitRecord} saving={saving} hasMore={Boolean(records.nextCursors.overtimeRequests)} loadingMore={loadingMore === "overtimeRequests"} onLoadMore={() => void loadMore("overtimeRequests")} />
            </div>
          </>}
          {tab === "timeline" && <RecordPanel
            title="Internship timeline"
            description="Add meaningful milestones without duplicating tasks, goals, journal entries or attendance records."
            collection="milestones"
            records={records.milestones}
            canEdit={canEdit}
            formCollection={formCollection}
            editing={editing}
            onAdd={() => { setFormCollection("milestones"); setEditing(null); }}
            onEdit={(record) => { setFormCollection("milestones"); setEditing(record); }}
            onRemove={(record) => setRemoveRequest({ collection: "milestones", record })}
            onCancel={() => { setFormCollection(null); setEditing(null); }}
            onSubmit={submitRecord}
            saving={saving}
            goals={records.goals}
            tasks={records.tasks}
            events={records.events}
            feedback={records.feedback}
            reviews={records.reviews}
            hasMore={Boolean(records.nextCursors.milestones)}
            loadingMore={loadingMore === "milestones"}
            onLoadMore={() => void loadMore("milestones")}
            anchors={[
              { title: "Internship starts", date: internship.startDate, kind: "start" },
              { title: "Expected end date", date: internship.endDate, kind: "end" },
              ...(internship.status === "completed" || internship.status === "archived"
                ? [{ title: "Internship completed", date: actualCompletionDate ?? internship.endDate, kind: "completed" }]
                : [])
            ]}
          />}
          {tab === "timeline" && <div className="mt-8 border-t border-slate-200 pt-6">
            <RecordPanel title="Internship reviews" description="Keep formal check-ins and evaluations associated with this placement." collection="reviews" records={records.reviews} canEdit={canEdit} formCollection={formCollection} editing={editing} onAdd={() => { setFormCollection("reviews"); setEditing(null); }} onEdit={(record) => { setFormCollection("reviews"); setEditing(record); }} onRemove={(record) => setRemoveRequest({ collection: "reviews", record })} onCancel={() => { setFormCollection(null); setEditing(null); }} onSubmit={submitRecord} saving={saving} hasMore={Boolean(records.nextCursors.reviews)} loadingMore={loadingMore === "reviews"} onLoadMore={() => void loadMore("reviews")} goals={records.goals} />
          </div>}
        </div>
      ) : null}
      <dialog
        ref={removeDialogRef}
        className="m-0 h-dvh max-h-dvh w-full max-w-full overflow-y-auto bg-transparent p-0 sm:m-auto sm:h-auto sm:max-h-[calc(100dvh-3rem)] sm:max-w-lg sm:rounded-2xl"
        aria-labelledby="remove-workspace-record-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!removing) setRemoveRequest(null);
        }}
        onClose={() => {
          if (!removing) setRemoveRequest(null);
        }}
      >
        <div className="min-h-full bg-white p-5 sm:min-h-0 sm:rounded-2xl sm:p-6">
          <h3 id="remove-workspace-record-title" className="font-display text-lg font-semibold text-navy">Remove this record?</h3>
          <p className="mt-2 text-sm text-slate-600">“{removeRequest ? recordLabel(removeRequest.record) : ""}” will be removed from this internship. This cannot be undone.</p>
          {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{error}</p>}
          <div className="mt-5 flex flex-col-reverse justify-end gap-2 sm:flex-row">
            <button className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="button" disabled={removing} onClick={() => setRemoveRequest(null)}>Keep record</button>
            <button className="min-h-10 rounded-lg bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 disabled:cursor-wait disabled:opacity-60" type="button" disabled={removing || !removeRequest} onClick={() => void removeRecord()}>{removing ? "Removing…" : "Remove record"}</button>
          </div>
        </div>
      </dialog>
    </section>
  );

  async function updateRecord(collection: RecordCollection, record: WorkspaceRecord) {
    setError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      await saveInternshipWorkspaceRecord(await client.getFirestore(), uid, internship.id, collection, record);
      await queryClient.invalidateQueries({ queryKey: ["internship-workspace-details", uid, internship.id] });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The internship record could not be updated.");
    }
  }
}

function OverviewPanel({
  internship, actualCompletionDate, progress, elapsedDays, totalDays, records, summary, today, onAddObjective, onAddMilestone
}: {
  internship: Internship;
  actualCompletionDate: string | null;
  progress: number;
  elapsedDays: number;
  totalDays: number;
  records: WorkspaceRecords;
  summary?: WorkspaceSummary;
  today: string;
  onAddObjective: () => void;
  onAddMilestone: () => void;
}) {
  const activities = summary?.activities ?? [];
  const tasks = summary?.tasks ?? [];
  const completedTasks = tasks.filter((task) => task.status === "done").length;
  const completedObjectives = records.objectives.filter((item) => item.status === "completed").length;
  const upcomingMilestones = records.milestones.filter((milestone) => milestone.date >= today).sort((left, right) => left.date.localeCompare(right.date)).slice(0, 3);
  const latestActivity = [...activities].sort((a, b) => b.workDate.localeCompare(a.workDate)).slice(0, 3);
  const latestLog = summary?.logs.at(-1);
  const weekNumber = Math.max(1, Math.ceil(elapsedDays / 7));
  const overviewMessage = internship.status === "completed"
    ? "Your placement story, all in one place."
    : internship.status === "notStarted" || elapsedDays === 0
      ? "Your next chapter is getting ready."
      : internship.status === "cancelled" ? "Your placement record is here when you need it."
        : internship.status === "archived" ? "A record of the work you’ve done."
          : `Week ${weekNumber} is underway.`;
  return (
    <div className="internship-workspace__overview">
      <section className="internship-workspace__welcome">
        <span className="internship-workspace__welcome-icon"><Sparkles size={17} aria-hidden="true" /></span>
        <div>
          <p className="internship-workspace__welcome-kicker">YOUR PROGRESS, AT A GLANCE</p>
          <h3>{overviewMessage}</h3>
          <p>Keep your work, learning, and reflections connected as you go.</p>
        </div>
        {!activities.length && internship.status !== "completed" && <Link to="/journal" className="internship-workspace__welcome-action">Log your first update <ArrowRight size={15} aria-hidden="true" /></Link>}
      </section>
      <div className="internship-workspace__metrics">
        <Metric icon={<CalendarDays size={16} aria-hidden="true" />} label="Time elapsed" value={`${elapsedDays} / ${totalDays} days`} note={`${progress}% of calendar duration`} />
        <Metric icon={<Clock3 size={16} aria-hidden="true" />} label="Work hours" value={activities.length ? formatDuration(activities) : "—"} note={activities.length ? "Saved activity intervals · last 7 days" : "No activity intervals in this period"} />
        <Metric icon={<ListChecks size={16} aria-hidden="true" />} label="Tasks completed" value={summary ? `${completedTasks} / ${tasks.length}` : "—"} note={tasks.length >= 100 ? "100 loaded · more may exist" : "From saved internship tasks"} />
      </div>
      <details className="internship-workspace__secondary-metrics">
        <summary>More placement metrics <span>{completedObjectives} objectives · {records.skills.length} skills</span></summary>
        <div className="internship-workspace__metrics">
          <Metric icon={<Target size={16} aria-hidden="true" />} label="Objectives" value={`${completedObjectives} / ${records.objectives.length}`} note="Completed objectives · total defined" />
          <Metric icon={<CheckCircle2 size={16} aria-hidden="true" />} label="Attendance" value={summary ? `${summary.attendanceDays.length}` : "—"} note="Saved day records · recent 7 days" />
          <Metric icon={<GraduationCap size={16} aria-hidden="true" />} label="Skills tracked" value={`${records.skills.length}`} note="Actual skill records for this internship" />
        </div>
      </details>
      <section className="internship-workspace__milestones" aria-labelledby="internship-up-next-title">
        <div className="internship-workspace__milestones-heading">
          <div><p>LOOKING AHEAD</p><h3 id="internship-up-next-title">Up next</h3></div>
          <span>{upcomingMilestones.length ? `${upcomingMilestones.length} upcoming` : "Your next step"}</span>
        </div>
        {upcomingMilestones.length ? <ol className="internship-workspace__milestone-list">
          {upcomingMilestones.map((milestone, index) => <li key={milestone.id} className="internship-workspace__milestone" style={{ "--milestone-order": index } as CSSProperties}>
            <span className="internship-workspace__milestone-marker" aria-hidden="true"><span /></span>
            <span className="internship-workspace__milestone-date">{formatDate(milestone.date)}</span>
            <strong>{milestone.title}</strong>
            <small>{milestone.type}</small>
          </li>)}
        </ol> : <div className="internship-workspace__milestones-empty">
          <span>No milestones added yet. Add a review, project checkpoint, or goal date to make the next step visible.</span>
          <button type="button" onClick={onAddMilestone}><Plus size={14} aria-hidden="true" /> Add a milestone</button>
        </div>}
      </section>
      <div className="internship-workspace__overview-grid">
        <section>
          <SectionHeading title="Placement details" />
          <dl className="internship-workspace__details">
            <Detail label="Company" value={internship.company} />
            <Detail label="Position" value={internship.position} />
            <Detail label="Department" value={internship.department || "Not set"} />
            <Detail label="Location" value={internship.location || "Not set"} />
            <Detail label="Type" value={internship.type} />
            <Detail label="Work arrangement" value={humanArrangement(internship.workArrangement)} />
            <Detail label="Expected end" value={formatDate(internship.endDate)} />
            <Detail label="Original planned end" value={formatDate(internship.plannedEndDate)} />
            <Detail label="Actual completion" value={actualCompletionDate ? formatDate(actualCompletionDate) : "Not completed"} />
            <Detail label="Schedule" value={`${internship.scheduledWeekdays.length} days · ${internship.workingHoursPerDay}h/day`} />
          </dl>
        </section>
        <section>
          <SectionHeading title="Progress and records" />
          <nav className="internship-workspace__record-links" aria-label="Related application records">
            <Link to="/journal"><span><strong>Journal</strong><small>{latestLog ? `Latest · ${formatDate(latestLog.businessDate)}` : "No recent entries"}</small></span><ArrowUpRight size={16} aria-hidden="true" /></Link>
            <Link to="/tasks"><span><strong>Tasks</strong><small>{tasks.length ? `${completedTasks} completed · ${tasks.length - completedTasks} remaining` : "No tasks loaded"}</small></span><ArrowUpRight size={16} aria-hidden="true" /></Link>
            <Link to="/attendance"><span><strong>Attendance</strong><small>{summary ? `${summary.attendanceDays.length} recorded days in recent view` : "Open attendance records"}</small></span><ArrowUpRight size={16} aria-hidden="true" /></Link>
            <Link to="/goals"><span><strong>Skills &amp; goals</strong><small>{records.skills.length} skills · {records.goals.filter((goal) => ["active", "not_started", "in_progress", "at_risk"].includes(goal.status)).length} active goals</small></span><ArrowUpRight size={16} aria-hidden="true" /></Link>
          </nav>
          {latestActivity.length > 0 && (
            <div className="mt-5">
              <h3 className="text-xs font-semibold text-slate-700">Recent activity</h3>
              <ul className="mt-2 grid gap-2">
                {latestActivity.map((activity) => <li key={activity.id}><Link className="flex justify-between gap-3 text-xs hover:text-blue-800" to={`/journal?date=${activity.workDate}`}><span className="truncate">{activity.title}</span><span className="shrink-0 text-slate-500">{formatDate(activity.workDate)}</span></Link></li>)}
              </ul>
            </div>
          )}
        </section>
      </div>
      <section>
        <SectionHeading title="Active objectives" />
        {records.objectives.length ? (
          <ul className="grid gap-2 md:grid-cols-2">
            {records.objectives.slice(0, 4).map((objective) => <li className="internship-workspace__mini-objective" key={objective.id}>
              <div className="flex justify-between gap-3"><strong>{objective.title}</strong><span>{objective.progress}%</span></div>
              <div className="mt-2 h-1.5 overflow-hidden rounded bg-slate-100"><div className="h-full rounded bg-blue-700" style={{ width: `${objective.progress}%` }} /></div>
              <small>{objective.status === "completed" ? "Completed" : `Target ${formatDate(objective.targetDate)}`}</small>
            </li>)}
          </ul>
        ) : (
          <div className="internship-workspace__empty-objectives">
            <span aria-hidden="true"><Target size={19} /></span>
            <div>
              <strong>Give this placement a direction</strong>
              <p>Set one outcome you’d like to work toward. You can update it as you learn.</p>
            </div>
            <button type="button" onClick={onAddObjective}><Plus size={15} aria-hidden="true" /> Add an objective</button>
          </div>
        )}
      </section>
    </div>
  );
}

function RecordPanel({
  title, description, collection, records, canEdit, formCollection, editing, onAdd, onEdit, onRemove, onCancel, onSubmit, saving,
  goals = [], skills = [], anchors = [], tasks = [], events = [], feedback = null, reviews = [],
  hasMore = false, loadingMore = false, onLoadMore, onProgress
}: {
  title: string;
  description: string;
  collection: RecordCollection;
  records: WorkspaceRecord[];
  canEdit: boolean;
  formCollection: RecordCollection | null;
  editing: WorkspaceRecord | null;
  onAdd: () => void;
  onEdit: (record: WorkspaceRecord) => void;
  onRemove: (record: WorkspaceRecord) => void;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  saving: boolean;
  goals?: DashboardGoal[];
  skills?: DashboardSkill[];
  tasks?: Task[];
  events?: DashboardEvent[];
  feedback?: SupervisorFeedback | null;
  reviews?: InternshipReview[];
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  anchors?: Array<{ title: string; date: string; kind: string }>;
  onProgress?: (record: InternshipObjective, progress: number) => void;
}) {
  const [objectiveFilter, setObjectiveFilter] = useState<"all" | InternshipObjective["status"]>("all");
  const [responsibilityFilter, setResponsibilityFilter] = useState<"all" | InternshipResponsibility["status"]>("all");
  const timelineRows: TimelineRow[] = collection === "milestones"
    ? [
      ...anchors.map((item): TimelineRow => ({ ...item, id: item.kind, notes: "", goalId: null, milestone: null, href: null })),
      ...records.map((item): TimelineRow => {
        const milestone = item as InternshipMilestone;
        return { id: milestone.id, title: milestone.title, date: milestone.date, kind: milestone.type, notes: milestone.notes, goalId: milestone.goalId, milestone, href: null };
      }),
      ...events.map((event): TimelineRow => ({ id: `event-${event.id}`, title: event.title, date: event.date, kind: event.type, notes: "", goalId: null, milestone: null, href: "/dashboard" })),
      ...(feedback ? [{
        id: `feedback-${feedback.id}`,
        title: `Feedback from ${feedback.from}`,
        date: feedback.date,
        kind: "feedback",
        notes: feedback.comment,
        goalId: null,
        milestone: null,
        href: "/dashboard"
      }] : []),
      ...reviews.map((review): TimelineRow => ({
        id: `review-${review.id}`,
        title: review.type === "checkIn" ? "Check-in review" : `${review.type} review`,
        date: review.date,
        kind: "review",
        notes: review.comment,
        goalId: null,
        milestone: null,
        href: null
      }))
    ].sort((a, b) => a.date.localeCompare(b.date))
    : [];
  const visibleRecords = collection === "objectives"
    ? records.filter((record) => objectiveFilter === "all" || (record as InternshipObjective).status === objectiveFilter)
    : collection === "responsibilities"
      ? records.filter((record) => responsibilityFilter === "all" || (record as InternshipResponsibility).status === responsibilityFilter)
      : records;
  const showForm = formCollection === collection;
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h3 className="font-display text-lg font-semibold text-navy">{title}</h3><p className="mt-1 text-sm text-slate-600">{description}</p></div>
        {canEdit && <button className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-accent-action px-3 text-xs font-semibold text-accent-contrast hover:bg-accent-action-hover" type="button" onClick={onAdd}><Plus size={15} aria-hidden="true" /> Add {collection === "milestones" ? "milestone" : collection === "responsibilities" ? "responsibility" : collection === "scheduleExceptions" ? "exception" : collection === "reviews" ? "review" : "objective"}</button>}
      </div>
      {hasMore && <p className="text-xs text-slate-500">Showing the latest 50 records. Load more to see earlier records.</p>}
      {showForm && <WorkspaceRecordForm collection={collection} initial={editing} goals={goals} skills={skills} tasks={tasks} onCancel={onCancel} onSubmit={onSubmit} saving={saving} />}
      {collection === "objectives" && <div className="flex flex-wrap gap-2" role="group" aria-label="Filter objectives">
        {(["all", "notStarted", "inProgress", "onHold", "completed"] as const).map((status) => (
          <button key={status} className={`min-h-9 rounded-full border px-3 text-xs font-semibold ${objectiveFilter === status ? "border-blue-700 bg-blue-50 text-blue-900" : "border-slate-200 text-slate-600"}`} type="button" aria-pressed={objectiveFilter === status} onClick={() => setObjectiveFilter(status)}>
            {status === "all" ? "All" : status === "notStarted" ? "Not started" : status === "inProgress" ? "In progress" : status === "onHold" ? "On hold" : "Completed"}
          </button>
        ))}
      </div>}
      {collection === "responsibilities" && <div className="flex flex-wrap gap-2" role="group" aria-label="Filter responsibilities">
        {(["all", "active", "paused", "completed"] as const).map((status) => (
          <button key={status} className={`min-h-9 rounded-full border px-3 text-xs font-semibold ${responsibilityFilter === status ? "border-blue-700 bg-blue-50 text-blue-900" : "border-slate-200 text-slate-600"}`} type="button" aria-pressed={responsibilityFilter === status} onClick={() => setResponsibilityFilter(status)}>
            {status === "all" ? "All" : status === "active" ? "Active" : status === "paused" ? "Paused" : "Completed"}
          </button>
        ))}
      </div>}
      {(collection === "milestones" ? timelineRows.length : visibleRecords.length) === 0 ? <EmptyRecord
        text={collection === "objectives" && objectiveFilter !== "all" ? "No objectives match this filter." : collection === "responsibilities" && responsibilityFilter !== "all" ? "No responsibilities match this filter." : `No ${title.toLowerCase()} added yet.`}
        actionLabel={canEdit ? `Add ${collection === "responsibilities" ? "responsibility" : collection === "scheduleExceptions" ? "exception" : collection === "reviews" ? "review" : collection === "milestones" ? "milestone" : "objective"}` : undefined}
        onAction={canEdit ? onAdd : undefined}
      /> : (
        <ol className={collection === "milestones" ? "internship-workspace__timeline" : "grid gap-3 md:grid-cols-2"}>
          {collection === "milestones" ? timelineRows.map((row) => (
            <li key={row.id} className="internship-workspace__timeline-item">
              <time dateTime={row.date}>{formatDate(row.date)}</time>
              <div><strong>{row.title}</strong><span className="internship-workspace__tag">{row.kind}</span>{row.notes && <p>{row.notes}</p>}{row.goalId && <Link to="/dashboard">Linked goal <ArrowUpRight size={12} aria-hidden="true" /></Link>}{row.href && <Link to={row.href}>Open original record <ArrowUpRight size={12} aria-hidden="true" /></Link>}
                {row.milestone && canEdit && <TimelineRecordActions milestone={row.milestone} onEdit={onEdit} onRemove={onRemove} />}
              </div>
            </li>
          )) : visibleRecords.map((record) => {
            if (collection === "objectives") {
              const objective = record as InternshipObjective;
              return <li key={objective.id} className="internship-workspace__record">
                <div className="flex items-start justify-between gap-3"><div><h4>{objective.title}</h4><p>{objective.description || objective.category || "Objective"}</p></div><span className="internship-workspace__tag">{objective.status}</span></div>
                <div className="mt-3 flex items-center gap-3">
                  <ObjectiveProgressControl objective={objective} canEdit={canEdit} onProgress={onProgress} />
                </div>
                <small>{formatDate(objective.startDate)} – {formatDate(objective.targetDate)} · {objective.priority} priority</small>
                <div className="mt-3 flex flex-wrap gap-2">
                  {objective.relatedSkillIds.map((id) => {
                    const skill = skills.find((item) => item.id === id);
                    return skill ? <span className="internship-workspace__tag" key={id}>{skill.name}</span> : null;
                  })}
                  {objective.relatedGoalIds.map((id) => {
                    const goal = goals.find((item) => item.id === id);
                    return goal ? <Link className="internship-workspace__tag" key={id} to="/dashboard">{goal.title}</Link> : null;
                  })}
                  {objective.relatedJournalDates.map((date) => <Link className="internship-workspace__tag" key={date} to={`/journal?date=${date}`}>Journal · {formatDate(date)}</Link>)}
                  {objective.relatedTaskIds.map((id) => {
                    const task = tasks.find((item) => item.id === id);
                    return task ? <Link className="internship-workspace__tag" key={id} to="/tasks">{task.title}</Link> : null;
                  })}
                </div>
                {canEdit && <RecordActions onEdit={() => onEdit(objective)} onRemove={() => onRemove(objective)} />}
              </li>;
            }
            if (collection === "scheduleExceptions") {
              const exception = record as ScheduleException;
              return <li key={exception.id} className="internship-workspace__record">
                <div className="flex items-start justify-between gap-3"><h4>{formatDate(exception.date)}</h4><span className="internship-workspace__tag">{scheduleExceptionLabel(exception.type)}</span></div>
                <p>{exception.note || "No notes added."}</p>
                {canEdit && <RecordActions onEdit={() => onEdit(exception)} onRemove={() => onRemove(exception)} />}
              </li>;
            }
            if (collection === "leaveRequests") {
              const leave = record as LeaveRequest;
              return <li key={leave.id} className="internship-workspace__record">
                <div className="flex items-start justify-between gap-3"><h4>{formatDate(leave.startDate)} – {formatDate(leave.endDate)}</h4><span className="internship-workspace__tag">{leave.status}</span></div>
                <p>{leave.leaveType} leave{leave.halfDay ? " · Half day" : ""}</p>
                {leave.note && <p>{leave.note}</p>}
                {canEdit && <RecordActions onEdit={() => onEdit(leave)} onRemove={() => onRemove(leave)} />}
              </li>;
            }
            if (collection === "overtimeRequests") {
              const overtime = record as OvertimeRequest;
              return <li key={overtime.id} className="internship-workspace__record">
                <div className="flex items-start justify-between gap-3"><h4>{formatDate(overtime.date)} · {overtime.minutes} minutes</h4><span className="internship-workspace__tag">{overtime.approvalStatus}</span></div>
                <p>{overtime.reason}</p>
                <p>{overtime.source === "supervisorRequested" ? "Supervisor requested" : "Voluntary"} · Compensation: {overtime.compensationStatus}</p>
                {canEdit && <RecordActions onEdit={() => onEdit(overtime)} onRemove={() => onRemove(overtime)} />}
              </li>;
            }
            if (collection === "reviews") {
              const review = record as InternshipReview;
              return <li key={review.id} className="internship-workspace__record">
                <div className="flex items-start justify-between gap-3"><h4>{review.type === "checkIn" ? "Check-in" : review.type} review</h4><span className="internship-workspace__tag">{formatDate(review.date)}</span></div>
                <p><strong>From:</strong> {review.from || "Not specified"}</p><p>{review.comment}</p>
                {review.nextSteps && <p><strong>Next steps:</strong> {review.nextSteps}</p>}
                {canEdit && <RecordActions onEdit={() => onEdit(review)} onRemove={() => onRemove(review)} />}
              </li>;
            }
            const responsibility = record as InternshipResponsibility;
            return <li key={responsibility.id} className="internship-workspace__record">
              <div className="flex items-start justify-between gap-3"><div><h4>{responsibility.title}</h4><p>{responsibility.description || responsibility.category || "Expected responsibility"}</p></div><span className="internship-workspace__tag">{responsibility.status}</span></div>
              <p className="mt-3 text-xs"><strong>Expected outcome:</strong> {responsibility.expectedOutcome || "Not defined yet"}</p>
              <p className="mt-2 text-xs"><strong>Actual accomplishment:</strong> {responsibility.actualAccomplishment || "Not recorded yet"}</p>
              <small>Assigned {formatDate(responsibility.startDate)}</small>
              <div className="mt-3 flex flex-wrap gap-2">{responsibility.relatedTaskIds.map((id) => {
                const task = tasks.find((item) => item.id === id);
                return task ? <Link className="internship-workspace__tag" key={id} to="/tasks">{task.title}</Link> : null;
              })}</div>
              {canEdit && <RecordActions onEdit={() => onEdit(responsibility)} onRemove={() => onRemove(responsibility)} />}
            </li>;
          })}
        </ol>
      )}
      {hasMore && onLoadMore && <button className="min-h-10 justify-self-start rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="button" disabled={loadingMore} onClick={onLoadMore}>{loadingMore ? "Loading…" : "Load more"}</button>}
    </div>
  );
}

function PeoplePanel({
  internship, contacts, canEdit, formCollection, editing, onAdd, onEdit, onRemove, onCancel, onSubmit, saving,
  hasMore, loadingMore, onLoadMore
}: {
  internship: Internship;
  contacts: InternshipContact[];
  canEdit: boolean;
  formCollection: RecordCollection | null;
  editing: WorkspaceRecord | null;
  onAdd: () => void;
  onEdit: (record: WorkspaceRecord) => void;
  onRemove: (record: WorkspaceRecord) => void;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  saving: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
}) {
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="font-display text-lg font-semibold text-navy">People around your placement</h3><p className="mt-1 text-sm text-slate-600">Supervisor and coordinator details come from your internship profile.</p></div>{canEdit && <button className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-accent-action px-3 text-xs font-semibold text-accent-contrast" type="button" onClick={onAdd}><Plus size={15} aria-hidden="true" /> Add contact</button>}</div>
      {formCollection === "contacts" && <WorkspaceRecordForm collection="contacts" initial={editing} goals={[]} skills={[]} tasks={[]} onCancel={onCancel} onSubmit={onSubmit} saving={saving} />}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <ContactCard title="Workplace supervisor" contact={internship.supervisor} />
        <ContactCard title="University coordinator" contact={internship.universityCoordinator} />
        {contacts.map((contact) => <article className="internship-workspace__record" key={contact.id}>
          <h4>{contact.name}</h4><p>{contact.position}{contact.department ? ` · ${contact.department}` : ""}</p>
          {contact.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>}
          {contact.phone && <p>{contact.phone}</p>}
          {contact.notes && <small>{contact.notes}</small>}
          {canEdit && <RecordActions onEdit={() => onEdit(contact)} onRemove={() => onRemove(contact)} />}
        </article>)}
      </div>
      {hasMore && <button className="min-h-10 justify-self-start rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="button" disabled={loadingMore} onClick={onLoadMore}>{loadingMore ? "Loading…" : "Load more contacts"}</button>}
    </div>
  );
}

function SchedulePanel({ internship, timezone, canEdit, onEdit }: { internship: Internship; timezone: string; canEdit: boolean; onEdit: () => void }) {
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="font-display text-lg font-semibold text-navy">Working schedule</h3><p className="mt-1 text-sm text-slate-600">Attendance uses this internship's scheduled weekdays and expected daily hours.</p></div>{canEdit && <button className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50" type="button" onClick={onEdit}><Pencil size={14} aria-hidden="true" /> Edit schedule</button>}</div>
      <div className="grid gap-3 md:grid-cols-3">
        <ScheduleValue icon={<CalendarDays size={17} />} label="Working days" value={internship.scheduledWeekdays.map((day) => dayNames[day]).join(", ")} />
        <ScheduleValue icon={<Clock3 size={17} />} label="Expected hours" value={`${internship.workingHoursPerDay} hours per workday · ${internship.scheduledWeekdays.length * internship.workingHoursPerDay} weekly`} />
        <ScheduleValue icon={<Clock3 size={17} />} label="Daily hours and planned break" value={`${internship.startTime}–${internship.endTime} · ${internship.breakDurationMinutes} min break`} />
        <ScheduleValue icon={<BriefcaseBusiness size={17} />} label="Timezone" value={timezone} />
      </div>
      <p className="text-xs leading-5 text-slate-500">Attendance records actual worked, leave, holiday and non-working days in <Link className="font-semibold text-blue-800 hover:underline" to="/attendance">Attendance</Link>. Schedule exceptions below are planning notes and do not alter attendance records.</p>
    </div>
  );
}

function WorkspaceRecordForm({
  collection, initial, goals, skills, tasks, onCancel, onSubmit, saving
}: {
  collection: RecordCollection;
  initial: WorkspaceRecord | null;
  goals: DashboardGoal[];
  skills: DashboardSkill[];
  tasks: Task[];
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  saving: boolean;
}) {
  const objective = collection === "objectives" ? initial as InternshipObjective | null : null;
  const responsibility = collection === "responsibilities" ? initial as InternshipResponsibility | null : null;
  const contact = collection === "contacts" ? initial as InternshipContact | null : null;
  const milestone = collection === "milestones" ? initial as InternshipMilestone | null : null;
  const exception = collection === "scheduleExceptions" ? initial as ScheduleException | null : null;
  const leaveRequest = collection === "leaveRequests" ? initial as LeaveRequest | null : null;
  const overtimeRequest = collection === "overtimeRequests" ? initial as OvertimeRequest | null : null;
  const review = collection === "reviews" ? initial as InternshipReview | null : null;
  const title = collection === "objectives" ? "Objective"
    : collection === "responsibilities" ? "Responsibility"
      : collection === "contacts" ? "Contact"
        : collection === "milestones" ? "Milestone"
          : collection === "scheduleExceptions" ? "Schedule exception"
            : collection === "leaveRequests" ? "Leave request"
              : collection === "overtimeRequests" ? "Overtime request" : "Review";
  return (
    <form className="internship-workspace__form" onSubmit={onSubmit}>
      <h4>{initial ? `Edit ${title.toLowerCase()}` : `Add ${title.toLowerCase()}`}</h4>
      {collection !== "leaveRequests" && collection !== "overtimeRequests" && collection !== "scheduleExceptions" && collection !== "reviews" && (
        <label>{collection === "contacts" ? "Name" : "Title"}<input name={collection === "contacts" ? "name" : "title"} defaultValue={objective?.title ?? responsibility?.title ?? contact?.name ?? milestone?.title ?? ""} maxLength={collection === "contacts" ? 120 : 160} required /></label>
      )}
      {collection === "objectives" && <>
        <label>Description<textarea name="description" rows={2} defaultValue={objective?.description ?? ""} maxLength={2000} /></label>
        <div className="grid gap-3 sm:grid-cols-2"><label>Category<input name="category" defaultValue={objective?.category ?? ""} maxLength={80} /></label><label>Priority<AppSelect name="priority" defaultValue={objective?.priority ?? "medium"}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></AppSelect></label></div>
        <div className="grid gap-3 sm:grid-cols-2"><label>Start date<input type="date" name="startDate" defaultValue={objective?.startDate ?? dateOnly(new Date(), "UTC")} required /></label><label>Target date<input type="date" name="targetDate" defaultValue={objective?.targetDate ?? ""} required /></label></div>
        <div className="grid gap-3 sm:grid-cols-3"><label>Status<AppSelect name="status" defaultValue={objective?.status ?? "notStarted"}><option value="notStarted">Not started</option><option value="inProgress">In progress</option><option value="onHold">On hold</option><option value="completed">Completed</option></AppSelect></label><label>Progress (%)<input type="number" name="progress" min={0} max={100} step={5} defaultValue={objective?.progress ?? 0} /></label><label>Supporting journal dates<input name="relatedJournalDates" placeholder="YYYY-MM-DD, ..." defaultValue={objective?.relatedJournalDates.join(", ") ?? ""} /></label></div>
        <label>Related skills<select name="relatedSkillIds" multiple defaultValue={objective?.relatedSkillIds ?? []}>{skills.map((skill) => <option key={skill.id} value={skill.id}>{skill.name}</option>)}</select></label>
        <label>Related goals<select name="relatedGoalIds" multiple defaultValue={objective?.relatedGoalIds ?? []}>{goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</select></label>
        <label>Supporting tasks<select name="relatedTaskIds" multiple defaultValue={objective?.relatedTaskIds ?? []}>{tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
      </>}
      {collection === "responsibilities" && <>
        <label>Description<textarea name="description" rows={2} defaultValue={responsibility?.description ?? ""} maxLength={2000} /></label>
        <div className="grid gap-3 sm:grid-cols-2"><label>Category<input name="category" defaultValue={responsibility?.category ?? ""} maxLength={80} /></label><label>Start date<input name="startDate" type="date" defaultValue={responsibility?.startDate ?? dateOnly(new Date(), "UTC")} required /></label></div>
        <label>Expected outcome<textarea name="expectedOutcome" rows={2} defaultValue={responsibility?.expectedOutcome ?? ""} maxLength={1000} /></label>
        <label>Actual accomplishment<textarea name="actualAccomplishment" rows={2} defaultValue={responsibility?.actualAccomplishment ?? ""} maxLength={2000} placeholder="What was completed or demonstrated?" /></label>
        <div className="grid gap-3 sm:grid-cols-2"><label>Status<AppSelect name="status" defaultValue={responsibility?.status ?? "active"}><option value="active">Active</option><option value="paused">Paused</option><option value="completed">Completed</option></AppSelect></label><label>Supporting tasks<select name="relatedTaskIds" multiple defaultValue={responsibility?.relatedTaskIds ?? []}>{tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label></div>
      </>}
      {collection === "contacts" && <>
        <div className="grid gap-3 sm:grid-cols-2"><label>Position<input name="position" defaultValue={contact?.position ?? ""} maxLength={120} /></label><label>Department<input name="department" defaultValue={contact?.department ?? ""} maxLength={120} /></label><label>Email<input name="email" type="email" defaultValue={contact?.email ?? ""} maxLength={254} /></label><label>Phone (optional)<input name="phone" type="tel" defaultValue={contact?.phone ?? ""} maxLength={40} /></label></div>
        <label>Notes (optional)<textarea name="notes" rows={2} defaultValue={contact?.notes ?? ""} maxLength={1000} /></label>
      </>}
      {collection === "milestones" && <>
        <div className="grid gap-3 sm:grid-cols-2"><label>Date<input name="date" type="date" defaultValue={milestone?.date ?? dateOnly(new Date(), "UTC")} required /></label><label>Type<AppSelect name="type" defaultValue={milestone?.type ?? "milestone"}><option value="milestone">Milestone</option><option value="project">Project event</option><option value="review">Review</option></AppSelect></label></div>
        <label>Link existing goal (optional)<AppSelect name="goalId" defaultValue={milestone?.goalId ?? ""}><option value="">No linked goal</option>{goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</AppSelect></label>
        <label>Notes<textarea name="notes" rows={2} defaultValue={milestone?.notes ?? ""} maxLength={2000} /></label>
      </>}
      {collection === "scheduleExceptions" && <>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Date<input name="date" type="date" defaultValue={exception?.date ?? dateOnly(new Date(), "UTC")} required /></label>
          <label>Exception type<AppSelect name="type" defaultValue={exception?.type ?? "holiday"}><option value="holiday">Holiday</option><option value="leave">Leave</option><option value="nonWorkingDay">Non-working day</option><option value="specialWorkingDay">Special working day</option></AppSelect></label>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label>Leave type<AppSelect name="leaveType" defaultValue={exception?.leaveType ?? "annual"}><option value="annual">Annual</option><option value="sick">Sick</option><option value="emergency">Emergency</option><option value="university">University</option><option value="unplanned">Unplanned</option></AppSelect></label>
          <label>Approval<AppSelect name="approvalStatus" defaultValue={exception?.approvalStatus ?? "requested"}><option value="requested">Requested</option><option value="approved">Approved</option><option value="unapproved">Not approved</option></AppSelect></label>
          <label>Half day<input name="halfDay" type="checkbox" defaultChecked={exception?.halfDay ?? false} /></label>
        </div>
        <label>Notes (optional)<textarea name="note" rows={2} defaultValue={exception?.note ?? ""} maxLength={1000} /></label>
      </>}
      {collection === "leaveRequests" && <>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Start date<input name="startDate" type="date" defaultValue={leaveRequest?.startDate ?? dateOnly(new Date(), "UTC")} required /></label>
          <label>End date<input name="endDate" type="date" defaultValue={leaveRequest?.endDate ?? leaveRequest?.startDate ?? dateOnly(new Date(), "UTC")} required /></label>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label>Leave type<AppSelect name="leaveType" defaultValue={leaveRequest?.leaveType ?? "annual"}><option value="annual">Annual</option><option value="sick">Sick</option><option value="emergency">Emergency</option><option value="university">University</option><option value="unplanned">Unplanned</option></AppSelect></label>
          <label>Status<AppSelect name="status" defaultValue={leaveRequest?.status ?? "requested"}><option value="requested">Requested</option><option value="approved">Approved</option><option value="unapproved">Not approved</option></AppSelect></label>
          <label>Half day<input name="halfDay" type="checkbox" defaultChecked={leaveRequest?.halfDay ?? false} /></label>
        </div>
        <label>Note<textarea name="note" rows={2} defaultValue={leaveRequest?.note ?? ""} maxLength={1000} /></label>
      </>}
      {collection === "overtimeRequests" && <>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Date<input name="date" type="date" defaultValue={overtimeRequest?.date ?? dateOnly(new Date(), "UTC")} required /></label>
          <label>Duration (minutes)<input name="minutes" type="number" min={1} max={1440} defaultValue={overtimeRequest?.minutes ?? 60} required /></label>
        </div>
        <label>Reason<textarea name="reason" rows={2} defaultValue={overtimeRequest?.reason ?? ""} maxLength={1000} required /></label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label>Source<AppSelect name="source" defaultValue={overtimeRequest?.source ?? "voluntary"}><option value="voluntary">Voluntary</option><option value="supervisorRequested">Supervisor requested</option></AppSelect></label>
          <label>Approval<AppSelect name="approvalStatus" defaultValue={overtimeRequest?.approvalStatus ?? "requested"}><option value="requested">Requested</option><option value="approved">Approved</option><option value="unapproved">Not approved</option></AppSelect></label>
          <label>Compensation<AppSelect name="compensationStatus" defaultValue={overtimeRequest?.compensationStatus ?? "pending"}><option value="none">Not applicable</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="paid">Paid</option></AppSelect></label>
        </div>
      </>}
      {collection === "reviews" && <>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Date<input name="date" type="date" defaultValue={review?.date ?? dateOnly(new Date(), "UTC")} required /></label>
          <label>Review type<AppSelect name="type" defaultValue={review?.type ?? "checkIn"}><option value="checkIn">Check-in</option><option value="midpoint">Midpoint</option><option value="final">Final</option><option value="other">Other</option></AppSelect></label>
        </div>
        <label>From (optional)<input name="from" defaultValue={review?.from ?? ""} maxLength={120} /></label>
        <label>Feedback<textarea name="comment" rows={3} defaultValue={review?.comment ?? ""} maxLength={3000} /></label>
        <label>Next steps<textarea name="nextSteps" rows={2} defaultValue={review?.nextSteps ?? ""} maxLength={2000} /></label>
        <label>Related goals<select name="relatedGoalIds" multiple defaultValue={review?.relatedGoalIds ?? []}>{goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</select></label>
      </>}
      <div className="flex justify-end gap-2"><button className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold" type="button" onClick={onCancel}>Cancel</button><button className="min-h-10 rounded-lg bg-accent-action px-3 text-xs font-semibold text-accent-contrast disabled:opacity-60" type="submit" disabled={saving}>{saving ? "Saving…" : "Save"}</button></div>
    </form>
  );
}

function ContactCard({ title, contact }: { title: string; contact: Internship["supervisor"] }) {
  return (
    <article className="internship-workspace__record">
      <div className="flex items-center gap-2"><Users size={15} className="text-blue-800" aria-hidden="true" /><h4>{title}</h4></div>
      {contact.name ? <><p>{contact.name}</p>{contact.position && <small>{contact.position}</small>}{contact.department && <small>{contact.department}</small>}{contact.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>}{contact.phone && <small>{contact.phone}</small>}</> : <p className="text-slate-500">Not added yet · optional</p>}
    </article>
  );
}

function CompanyMark({ internship }: { internship: Internship }) {
  const [imageFailed, setImageFailed] = useState(false);
  return internship.logoURL && !imageFailed
    ? <img className="internship-workspace__company-mark" src={internship.logoURL} alt={`${internship.company} logo`} onError={() => setImageFailed(true)} />
    : <span className="internship-workspace__company-mark" aria-label={`${internship.company} initials`}>{internship.company.trim().slice(0, 2).toUpperCase()}</span>;
}

function Metric({ icon, label, value, note }: { icon: ReactNode; label: string; value: string; note: string }) {
  return <article className="internship-workspace__metric">
    <div className="internship-workspace__metric-heading"><span>{label}</span><span className="internship-workspace__metric-icon">{icon}</span></div>
    <strong>{value}</strong>
    <small>{note}</small>
  </article>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>;
}

function SectionHeading({ title }: { title: string }) {
  return <h3 className="font-display text-base font-semibold text-navy">{title}</h3>;
}

function ScheduleValue({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return <article className="internship-workspace__schedule-value"><span>{icon}</span><div><small>{label}</small><strong>{value}</strong></div></article>;
}

function RecordActions({ onEdit, onRemove }: { onEdit: () => void; onRemove: () => void }) {
  return <div className="mt-3 flex gap-3"><button className="text-xs font-semibold text-blue-800 hover:underline" type="button" onClick={onEdit}>Edit</button><button className="text-xs font-semibold text-rose-800 hover:underline" type="button" onClick={onRemove}>Remove</button></div>;
}

function TimelineRecordActions({ milestone, onEdit, onRemove }: { milestone: InternshipMilestone; onEdit: (record: WorkspaceRecord) => void; onRemove: (record: WorkspaceRecord) => void }) {
  return <RecordActions onEdit={() => onEdit(milestone)} onRemove={() => onRemove(milestone)} />;
}

function ObjectiveProgressControl({
  objective,
  canEdit,
  onProgress
}: {
  objective: InternshipObjective;
  canEdit: boolean;
  onProgress?: (record: InternshipObjective, progress: number) => void;
}) {
  const [progress, setProgress] = useState(objective.progress);
  useEffect(() => setProgress(objective.progress), [objective.progress]);
  function save() {
    if (progress !== objective.progress) onProgress?.(objective, progress);
  }
  return <>
    <input
      aria-label={`Progress for ${objective.title}`}
      className="min-w-0 flex-1 accent-blue-700"
      type="range"
      min="0"
      max="100"
      step="5"
      value={progress}
      disabled={!canEdit || !onProgress}
      onChange={(event) => setProgress(Number(event.currentTarget.value))}
      onBlur={save}
    />
    <span className="w-10 text-right text-xs tabular-nums">{progress}%</span>
  </>;
}

function EmptyRecord({ text, actionLabel, onAction }: { text: string; actionLabel?: string; onAction?: () => void }) {
  return <div className="grid justify-items-center gap-3 rounded-xl border border-dashed border-slate-300 p-6 text-center">
    <p className="text-sm text-slate-500">{text}</p>
    {actionLabel && onAction && <button className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50" type="button" onClick={onAction}>{actionLabel}</button>}
  </div>;
}

function WorkspaceLoading() {
  return <div className="mt-5 grid gap-3 sm:grid-cols-2" role="status" aria-label="Loading internship details"><div className="loading-skeleton h-28 rounded-xl" /><div className="loading-skeleton h-28 rounded-xl" /></div>;
}

function humanArrangement(value: Internship["workArrangement"]): string {
  return value === "onsite" ? "On-site" : value === "hybrid" ? "Hybrid" : "Remote";
}

function recordLabel(record: WorkspaceRecord): string {
  if ("title" in record) return record.title;
  if ("name" in record) return record.name;
  if ("leaveType" in record && "startDate" in record && "endDate" in record) return `${record.leaveType} leave · ${record.startDate}–${record.endDate}`;
  if ("minutes" in record && "date" in record) return `Overtime · ${record.date} · ${record.minutes} minutes`;
  return `${"type" in record ? record.type : "record"} · ${record.date}`;
}

function scheduleExceptionLabel(type: ScheduleException["type"]): string {
  return type === "specialWorkingDay" ? "Special working day"
    : type === "nonWorkingDay" ? "Non-working day"
      : type === "holiday" ? "Holiday" : "Leave";
}

function formatDuration(activities: Activity[]): string {
  const total = activities.reduce((sum, item) => sum + Math.max(0, item.endAt.toMillis() - item.startAt.toMillis()), 0);
  const minutes = Math.round(total / 60_000);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function dateOnly(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
}

function timestampToDate(value: unknown): Date | null {
  if (typeof value !== "object" || value === null || !("toDate" in value) || typeof value.toDate !== "function") return null;
  return value.toDate();
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${value}T00:00:00.000Z`));
}

function daysBetween(start: string, end: string): number {
  return Math.round((Date.parse(`${end}T00:00:00.000Z`) - Date.parse(`${start}T00:00:00.000Z`)) / 86_400_000);
}

function shiftDate(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function parseDateList(value: string): string[] {
  return Array.from(new Set(value.split(",").map((item) => item.trim()).filter(Boolean)));
}
