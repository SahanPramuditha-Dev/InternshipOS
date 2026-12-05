import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Search, Trophy, X } from "lucide-react";
import { PageHeader } from "../../app/PageHeader";
import { getFirebaseClient } from "../../lib/firebase/client";
import { useAuth } from "../auth/AuthProvider";
import type { Internship } from "../internship/internshipService";
import { listInternships } from "../internship/internshipService";
import { getUserProfile } from "../auth/profile";
import { NotificationPageLayout } from "../notifications/NotificationPageLayout";
import { listDailyLogs, listTasks } from "../productivity/productivityService";
import {
  listAchievements,
  listKnowledgeNotes,
  saveAchievement,
  saveKnowledgeNote,
  setKnowledgeNoteArchived,
  type Achievement,
  type KnowledgeNote
} from "./developmentService";

type DevelopmentMode = "knowledge" | "achievements";

export function DevelopmentRoute({ mode }: { mode: DevelopmentMode }) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["development-internship", user?.uid],
    enabled: Boolean(user),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      const [profile, internships] = await Promise.all([
        getUserProfile(firestore, user.uid),
        listInternships(firestore, user.uid, null)
      ]);
      const internship = internships.items.find((item) => item.id === profile.activeInternshipId)
        ?? internships.items.find((item) => item.status === "active")
        ?? internships.items[0];
      if (!internship) throw new Error("Create an internship before using this workspace.");
      return { internship, timezone: profile.timezone };
    }
  });
  const title = mode === "knowledge" ? "Knowledge Vault" : "Achievements";
  if (query.isLoading) {
    return <NotificationPageLayout title={title} area="internship"><p className="development-state" role="status">Loading internship…</p></NotificationPageLayout>;
  }
  if (query.error) {
    return (
      <NotificationPageLayout title={title} area="internship">
        <section className="development-state development-error-state" role="alert">
          <p>{query.error instanceof Error ? query.error.message : "The workspace could not be loaded."}</p>
          <button type="button" onClick={() => void query.refetch()}>Retry</button>
        </section>
      </NotificationPageLayout>
    );
  }
  if (!query.data) return null;
  return <DevelopmentPage mode={mode} internship={query.data.internship} timezone={query.data.timezone} />;
}

export function DevelopmentPage({
  mode,
  internship,
  timezone
}: {
  mode: DevelopmentMode;
  internship: Internship;
  timezone: string;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<KnowledgeNote | null>(null);
  const [editingAchievement, setEditingAchievement] = useState<Achievement | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const dialogTitleId = useId();
  const dialogRef = useRef<HTMLElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const today = dateInTimeZone(new Date(), timezone);
  const referenceStartDate = shiftDate(today, -30);

  const notesQuery = useQuery({
    queryKey: ["knowledge-notes", user?.uid, internship.id],
    enabled: mode === "knowledge" && Boolean(user),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      return listKnowledgeNotes(await client.getFirestore(), user.uid, internship.id);
    }
  });
  const achievementsQuery = useQuery({
    queryKey: ["achievements", user?.uid, internship.id],
    enabled: mode === "achievements" && Boolean(user),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      return listAchievements(await client.getFirestore(), user.uid, internship.id);
    }
  });
  const referencesQuery = useQuery({
    queryKey: ["development-references", user?.uid, internship.id, referenceStartDate, today],
    enabled: Boolean(user),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      const [tasks, journalEntries] = await Promise.all([
        listTasks(firestore, user.uid, internship.id),
        listDailyLogs(firestore, user.uid, internship.id, referenceStartDate, today)
      ]);
      return {
        tasks: tasks.filter((task) => task.archivedAt === null && task.status !== "cancelled"),
        journalEntries
      };
    }
  });

  useEffect(() => {
    if (!formOpen) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const focusableSelector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])';
    document.body.style.overflow = "hidden";
    (dialog.querySelector<HTMLElement>("[data-dialog-initial-focus]")
      ?? dialog.querySelector<HTMLElement>(focusableSelector))?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeForm();
      } else if (event.key === "Tab") {
        const focusable = dialog?.querySelectorAll<HTMLElement>(focusableSelector);
        const first = focusable?.[0];
        const last = focusable?.[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      const target = returnFocusRef.current?.isConnected ? returnFocusRef.current : previousFocus;
      if (target?.isConnected) target.focus();
    };
  }, [formOpen]);

  function openForm(trigger: HTMLElement, note: KnowledgeNote | null = null, achievement: Achievement | null = null) {
    returnFocusRef.current = trigger;
    setEditingNote(note);
    setEditingAchievement(achievement);
    setError("");
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingNote(null);
    setEditingAchievement(null);
    setError("");
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || saving) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setSaving(true);
    setError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      const firestore = await client.getFirestore();
      if (mode === "knowledge") {
        await saveKnowledgeNote(firestore, user.uid, internship.id, {
          title: String(data.get("title") ?? ""),
          body: String(data.get("body") ?? ""),
          tags: String(data.get("tags") ?? "").split(",").map((tag) => tag.trim()).filter(Boolean),
          sourceUrl: String(data.get("sourceUrl") ?? ""),
          taskIds: data.getAll("taskIds").map(String),
          journalDates: data.getAll("journalDates").map(String)
        }, editingNote ?? undefined);
        await queryClient.invalidateQueries({ queryKey: ["knowledge-notes", user.uid, internship.id] });
      } else {
        await saveAchievement(firestore, user.uid, internship.id, {
          title: String(data.get("title") ?? ""),
          date: String(data.get("date") ?? ""),
          description: String(data.get("description") ?? ""),
          evidenceIds: String(data.get("evidenceIds") ?? "").split(/[\n,]/).map((id) => id.trim()).filter(Boolean),
          taskIds: data.getAll("taskIds").map(String)
        }, editingAchievement ?? undefined);
        await queryClient.invalidateQueries({ queryKey: ["achievements", user.uid, internship.id] });
      }
      closeForm();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The record could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function archiveNote(note: KnowledgeNote) {
    if (!user) return;
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      await setKnowledgeNoteArchived(await client.getFirestore(), user.uid, internship.id, note, !note.archived);
      await queryClient.invalidateQueries({ queryKey: ["knowledge-notes", user.uid, internship.id] });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The note could not be updated.");
    }
  }

  const notes = notesQuery.data ?? [];
  const achievements = achievementsQuery.data ?? [];
  const references = referencesQuery.data;
  const taskLabels = new Map((references?.tasks ?? []).map((task) => [task.id, task.title]));
  const internshipContext = [internship.position, internship.company].filter(Boolean).join(" · ") || "Current internship";
  const title = mode === "knowledge" ? "Knowledge Vault" : "Achievements";
  const hasRecords = mode === "knowledge" ? notes.length > 0 : achievements.length > 0;
  const description = mode === "knowledge"
    ? "Keep useful notes connected to the tasks and journal entries that informed them."
    : "Record your progress and connect achievements to tasks and supporting evidence.";

  return (
    <NotificationPageLayout title={title} area="internship" contextDetail={internshipContext} hidePageTitle>
      <div className="development-page">
        <PageHeader
          eyebrow={mode === "knowledge" ? "REUSABLE NOTES" : "PROOF OF PROGRESS"}
          title={title}
          description={description}
          actions={hasRecords ? (
            <button
              className="development-primary"
              type="button"
              onClick={(event) => openForm(event.currentTarget)}
            >
              {mode === "knowledge" ? "New note" : "Record achievement"}
            </button>
          ) : undefined}
        />
        {error && !formOpen && <p role="alert" className="development-error">{error}</p>}
        {mode === "knowledge" ? (
          notesQuery.isPending ? (
            <p className="development-state" role="status">Loading knowledge notes…</p>
          ) : notesQuery.error ? (
            <section className="development-state development-error-state" role="alert">
              <p>Knowledge notes could not be loaded: {notesQuery.error instanceof Error ? notesQuery.error.message : "Try again."}</p>
              <button type="button" onClick={() => void notesQuery.refetch()}>Retry</button>
            </section>
          ) : notes.length ? (
            <div className="development-list">
              {notes.map((note) => (
                <article key={note.id}>
                  <div className="development-record-heading">
                    <BookOpen size={17} aria-hidden="true" />
                    <strong>{note.title}</strong>
                    {note.archived && <span className="development-badge">Archived</span>}
                  </div>
                  <p>{note.body}</p>
                  {note.tags.length > 0 && <small>{note.tags.join(" · ")}</small>}
                  {note.sourceUrl && <a href={note.sourceUrl} target="_blank" rel="noreferrer">Open source</a>}
                  <ReferenceSummary label="Linked tasks" values={note.taskIds.map((id) => taskLabels.get(id) ?? `Task ${id}`)} />
                  <ReferenceSummary label="Journal days" values={note.journalDates.map(formatJournalDate)} />
                  <div className="development-actions">
                    <button type="button" onClick={(event) => openForm(event.currentTarget, note)}>Edit</button>
                    <button type="button" onClick={() => void archiveNote(note)}>{note.archived ? "Restore" : "Archive"}</button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <DevelopmentEmptyState
              icon={<BookOpen size={20} aria-hidden="true" />}
              title="No knowledge notes yet"
              description="Save reusable commands, procedures, links, and troubleshooting notes. You can connect notes to tasks and recent journal entries."
              action="Create a note"
              onAction={(trigger) => openForm(trigger)}
            />
          )
        ) : achievementsQuery.isPending ? (
          <p className="development-state" role="status">Loading achievements…</p>
        ) : achievementsQuery.error ? (
          <section className="development-state development-error-state" role="alert">
            <p>Achievements could not be loaded: {achievementsQuery.error instanceof Error ? achievementsQuery.error.message : "Try again."}</p>
            <button type="button" onClick={() => void achievementsQuery.refetch()}>Retry</button>
          </section>
        ) : achievements.length ? (
          <div className="development-list">
            {achievements.map((achievement) => (
              <article key={achievement.id}>
                <div className="development-record-heading">
                  <Trophy size={17} aria-hidden="true" />
                  <strong>{achievement.title}</strong>
                  <time dateTime={achievement.date}>{formatJournalDate(achievement.date)}</time>
                </div>
                {achievement.description && <p>{achievement.description}</p>}
                <ReferenceSummary label="Linked tasks" values={achievement.taskIds.map((id) => taskLabels.get(id) ?? `Task ${id}`)} />
                <ReferenceSummary label="Evidence records" values={achievement.evidenceIds} />
                <div className="development-actions">
                  <button type="button" onClick={(event) => openForm(event.currentTarget, null, achievement)}>Edit</button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <DevelopmentEmptyState
            icon={<Trophy size={20} aria-hidden="true" />}
            title="Your progress starts here"
            description="Record an accomplishment, then link it to the tasks and evidence that show how you got there."
            action="Record an achievement"
            onAction={(trigger) => openForm(trigger)}
          />
        )}

        {formOpen && (
          <div
            className="development-dialog-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeForm();
            }}
          >
            <section
              ref={dialogRef}
              className={`development-dialog${mode === "knowledge" ? " development-dialog--knowledge" : ""}`}
              role="dialog"
              aria-modal="true"
              aria-labelledby={dialogTitleId}
              tabIndex={-1}
            >
              <form onSubmit={submitForm}>
                <header className="development-dialog__header">
                  <div>
                    <p className="development-dialog__eyebrow">
                      {mode === "knowledge" ? "KNOWLEDGE VAULT" : "PROOF OF PROGRESS"}
                    </p>
                    <h2 id={dialogTitleId}>
                      {mode === "knowledge"
                        ? editingNote ? "Edit knowledge note" : "New knowledge note"
                        : editingAchievement ? "Edit achievement" : "Record achievement"}
                    </h2>
                    <p className="development-dialog__description">
                      {mode === "knowledge"
                        ? "Capture reusable context and connect it to the work behind it."
                        : "Record the outcome and link the work or evidence that supports it."}
                    </p>
                  </div>
                  <button className="development-dialog__close" type="button" aria-label="Close dialog" onClick={closeForm} disabled={saving}>
                    <X size={18} aria-hidden="true" />
                  </button>
                </header>
                <div className="development-dialog__content">
                  {error && <p className="development-error" role="alert">{error}</p>}
                  <label>Title<input data-dialog-initial-focus name="title" required maxLength={160} defaultValue={mode === "knowledge" ? editingNote?.title : editingAchievement?.title} /></label>
                  {mode === "knowledge" ? (
                    <>
                      <label>Note<textarea name="body" required maxLength={20000} rows={6} defaultValue={editingNote?.body} /></label>
                      <div className="development-dialog__field">
                        <label htmlFor="knowledge-tags">Tags</label>
                        <p id="knowledge-tags-hint" className="development-field-hint">Separate tags with commas to make this note easier to find.</p>
                        <input id="knowledge-tags" name="tags" aria-describedby="knowledge-tags-hint" maxLength={400} defaultValue={editingNote?.tags.join(", ")} placeholder="e.g. deployment, troubleshooting" />
                      </div>
                      <div className="development-dialog__field">
                        <label htmlFor="knowledge-source-url">Source URL</label>
                        <p id="knowledge-source-url-hint" className="development-field-hint">Optional link to documentation or the original source.</p>
                        <input id="knowledge-source-url" name="sourceUrl" type="url" aria-describedby="knowledge-source-url-hint" maxLength={2048} defaultValue={editingNote?.sourceUrl} placeholder="https://" />
                      </div>
                      <ReferencePicker
                        name="taskIds"
                        legend="Related tasks"
                        description="Connect this note to work from the current internship."
                        items={(references?.tasks ?? []).map((task) => ({ value: task.id, label: task.title }))}
                        selected={editingNote?.taskIds ?? []}
                        loading={referencesQuery.isPending}
                        error={referencesQuery.error}
                        onRetry={() => void referencesQuery.refetch()}
                        emptyMessage="No active tasks are available to link."
                      />
                      <ReferencePicker
                        name="journalDates"
                        legend="Related journal days"
                        description="Connect the journal entries that provide useful context."
                        items={(references?.journalEntries ?? []).map((entry) => ({
                          value: entry.businessDate,
                          label: `${formatJournalDate(entry.businessDate)}${entry.title ? ` · ${entry.title}` : ""}`
                        }))}
                        selected={editingNote?.journalDates ?? []}
                        loading={referencesQuery.isPending}
                        error={referencesQuery.error}
                        onRetry={() => void referencesQuery.refetch()}
                        emptyMessage="No journal entries from the last 31 days are available."
                      />
                    </>
                  ) : (
                    <>
                      <label>Date<input name="date" type="date" required defaultValue={editingAchievement?.date ?? today} /></label>
                      <label>Description<textarea name="description" maxLength={3000} rows={4} defaultValue={editingAchievement?.description} /></label>
                      <ReferencePicker
                        name="taskIds"
                        legend="Related tasks"
                        description="Connect work from the current internship."
                        items={(references?.tasks ?? []).map((task) => ({ value: task.id, label: task.title }))}
                        selected={editingAchievement?.taskIds ?? []}
                        loading={referencesQuery.isPending}
                        error={referencesQuery.error}
                        onRetry={() => void referencesQuery.refetch()}
                        emptyMessage="No active tasks are available to link."
                      />
                      <label>
                        Evidence record IDs
                        <span className="development-field-hint">Optional. Enter existing evidence IDs, separated by commas or new lines. This does not upload or copy files.</span>
                        <textarea name="evidenceIds" rows={2} maxLength={2600} defaultValue={editingAchievement?.evidenceIds.join("\n")} />
                      </label>
                    </>
                  )}
                </div>
                <div className="development-actions development-dialog__footer">
                  <button type="button" onClick={closeForm} disabled={saving}>Cancel</button>
                  <button className="development-primary" type="submit" disabled={saving}>
                    {saving ? "Saving…" : "Save"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
      </div>
    </NotificationPageLayout>
  );
}

function ReferencePicker({
  name,
  legend,
  description,
  items,
  selected,
  loading,
  error,
  onRetry,
  emptyMessage
}: {
  name: string;
  legend: string;
  description: string;
  items: Array<{ value: string; label: string }>;
  selected: string[];
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
  emptyMessage: string;
}) {
  const [search, setSearch] = useState("");
  const [selectedValues, setSelectedValues] = useState(() => new Set(selected));
  const knownValues = new Set(items.map((item) => item.value));
  const preservedItems = [...new Set(selected)]
    .filter((value) => !knownValues.has(value))
    .map((value) => ({
      value,
      label: name === "journalDates" ? formatReferenceDate(value) : `Existing task (${value})`
    }));
  const availableItems = [...items, ...preservedItems];
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const matchingItems = availableItems.filter((item) => item.label.toLocaleLowerCase().includes(normalizedSearch));
  return (
    <fieldset className="development-reference-group">
      <legend>{legend}</legend>
      <p>{description}</p>
      {loading && <span role="status">Loading related records…</span>}
      {error && (
        <span className="development-reference-error" role="alert">
          Related records could not be loaded. <button type="button" onClick={onRetry}>Retry</button>
        </span>
      )}
      {availableItems.length ? (
        <>
          {availableItems.length > 1 && (
            <label className="development-reference-search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label={`Search ${legend.toLocaleLowerCase()}`}
                placeholder={`Filter ${legend.toLocaleLowerCase()}`}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          )}
          <div className="development-reference-summary-line" aria-live="polite">
            <span>{selectedValues.size} selected</span>
            <span>{matchingItems.length} of {availableItems.length} shown</span>
          </div>
          <div className="development-reference-options">
            {availableItems.map((item) => (
              <label key={item.value} hidden={!item.label.toLocaleLowerCase().includes(normalizedSearch)}>
                <input
                  type="checkbox"
                  name={name}
                  value={item.value}
                  checked={selectedValues.has(item.value)}
                  onChange={(event) => {
                    setSelectedValues((current) => {
                      const next = new Set(current);
                      if (event.target.checked) next.add(item.value);
                      else next.delete(item.value);
                      return next;
                    });
                  }}
                />
                <span>{item.label}</span>
              </label>
            ))}
            {!matchingItems.length && <span className="development-reference-no-results" role="status">No records match this filter.</span>}
          </div>
        </>
      ) : !loading && !error ? (
        <span>{emptyMessage}</span>
      ) : null}
    </fieldset>
  );
}

function ReferenceSummary({ label, values }: { label: string; values: string[] }) {
  if (!values.length) return null;
  return (
    <div className="development-reference-summary">
      <span>{label}</span>
      <p>{values.join(" · ")}</p>
    </div>
  );
}

function DevelopmentEmptyState({
  icon,
  title,
  description,
  action,
  onAction
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action: string;
  onAction: (trigger: HTMLButtonElement) => void;
}) {
  return (
    <section className="development-empty-state">
      <span className="development-empty-state__icon">{icon}</span>
      <h2>{title}</h2>
      <p>{description}</p>
      <button className="development-primary" type="button" onClick={(event) => onAction(event.currentTarget)}>{action}</button>
    </section>
  );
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

function shiftDate(date: string, days: number): string {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function formatJournalDate(date: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" })
    .format(new Date(`${date}T00:00:00.000Z`));
}

function formatReferenceDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) return date;
  return formatJournalDate(date);
}
