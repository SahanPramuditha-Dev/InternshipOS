import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CalendarDays, Clock3, MapPin, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { AppSelect } from "../../app/AppSelect";
import { useConfirm } from "../../app/ConfirmProvider";
import { getFirebaseClient } from "../../lib/firebase/client";
import type { Internship } from "../internship/internshipService";
import {
  buildCalendarItems,
  createCalendarEvent,
  deleteCalendarEvent,
  listCalendarSourceData,
  updateCalendarEvent,
  type CalendarEvent,
  type CalendarEventCategory,
  type CalendarEventInput,
  type CalendarItem
} from "./calendarService";
import {
  formatCalendarRange,
  getCalendarDateRange,
  getCalendarDays,
  shiftCalendarDate,
  type CalendarView
} from "./calendarDates";

const categoryOptions = [
  { value: "tasks", label: "Tasks" },
  { value: "attendance", label: "Attendance" },
  { value: "meetings", label: "Meetings & reviews" },
  { value: "milestones", label: "Milestones" },
  { value: "goals", label: "Goals" },
  { value: "leave", label: "Leave" },
  { value: "holidays", label: "Holidays" },
  { value: "internship", label: "Internship dates" },
  { value: "learning", label: "Learning" },
  { value: "personal", label: "Personal" },
  { value: "other", label: "Other" }
] as const;

const views: CalendarView[] = ["month", "week", "day", "agenda"];

export function CalendarWorkspace({
  userId,
  internship,
  today,
  timezone
}: {
  userId: string;
  internship: Internship;
  today: string;
  timezone: string;
}) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [selectedDate, setSelectedDate] = useState(today);
  const [view, setView] = useState<CalendarView>(() => readPreferredView(userId));
  const [search, setSearch] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>(categoryOptions.map(({ value }) => value));
  const [activeItem, setActiveItem] = useState<CalendarItem | null>(null);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [actionError, setActionError] = useState("");
  const [saving, setSaving] = useState(false);
  const range = useMemo(() => getCalendarDateRange(view, selectedDate), [view, selectedDate]);
  const calendarQuery = useQuery({
    queryKey: ["calendar", userId, internship.id, range.start, range.end],
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      return listCalendarSourceData(await client.getFirestore(), userId, internship, range.start, range.end);
    },
    staleTime: 2 * 60_000
  });
  const allItems = useMemo(
    () => calendarQuery.data ? buildCalendarItems(calendarQuery.data, internship, range.start, range.end) : [],
    [calendarQuery.data, internship, range.start, range.end]
  );
  const items = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return allItems.filter((item) => selectedCategories.includes(item.category)
      && (!query || `${item.title} ${item.description} ${item.status}`.toLocaleLowerCase().includes(query)));
  }, [allItems, search, selectedCategories]);
  const days = useMemo(() => getCalendarDays(range), [range]);

  useEffect(() => {
    if (!activeItem && !createOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const overlay = document.querySelector<HTMLElement>(".calendar-overlay");
    const focusableSelector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])';
    (overlay?.querySelector<HTMLElement>("[data-dialog-initial-focus]")
      ?? overlay?.querySelector<HTMLElement>(focusableSelector))?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (createOpen) {
          setCreateOpen(false);
          setEditingEvent(null);
          setActionError("");
        } else {
          setActiveItem(null);
        }
      } else if (event.key === "Tab" && overlay) {
        const focusable = overlay.querySelectorAll<HTMLElement>(focusableSelector);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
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
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [activeItem, createOpen]);

  function chooseView(nextView: CalendarView) {
    setView(nextView);
    window.localStorage.setItem(`internshipos.calendar.view.${userId}`, nextView);
  }

  function openCreate(date = selectedDate) {
    setSelectedDate(date);
    setEditingEvent(null);
    setActionError("");
    setCreateOpen(true);
  }

  async function saveEvent(event: CalendarEventInput) {
    setSaving(true);
    setActionError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      if (editingEvent) {
        await updateCalendarEvent(firestore, userId, internship.id, { ...editingEvent, ...event });
      } else {
        await createCalendarEvent(firestore, userId, internship.id, event);
      }
      await queryClient.invalidateQueries({ queryKey: ["calendar", userId, internship.id] });
      setCreateOpen(false);
      setEditingEvent(null);
      setActiveItem(null);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "The event could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function removeEvent(event: CalendarEvent) {
    if (!await confirm({
      title: "Delete calendar event?",
      message: `“${event.title}” will be removed from your personal calendar.`,
      confirmLabel: "Delete event",
      tone: "danger"
    })) return;
    setActionError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      await deleteCalendarEvent(await client.getFirestore(), userId, internship.id, event.id);
      await queryClient.invalidateQueries({ queryKey: ["calendar", userId, internship.id] });
      setActiveItem(null);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "The event could not be deleted.");
    }
  }

  function changeMonth(direction: -1 | 1) {
    setSelectedDate(shiftCalendarDate(view, selectedDate, direction));
  }

  const openCount = items.filter((item) => item.date >= today && item.status !== "done" && item.status !== "completed").length;

  return (
    <section className={`calendar-workspace calendar-workspace--${view}`} aria-label="Calendar and schedule">
      <div className="calendar-toolbar">
        <div className="calendar-toolbar__date-controls">
          <div className="calendar-toolbar__nav" role="group" aria-label="Calendar date navigation">
            <button type="button" className="calendar-icon-button" aria-label="Previous period" onClick={() => changeMonth(-1)}><ArrowLeft size={16} aria-hidden="true" /></button>
            <button type="button" className="calendar-icon-button" aria-label="Next period" onClick={() => changeMonth(1)}><ArrowRight size={16} aria-hidden="true" /></button>
          </div>
          <button type="button" className="calendar-today-button" onClick={() => setSelectedDate(today)}>Today</button>
          <h2 className="calendar-range-title" aria-live="polite">{formatCalendarRange(view, selectedDate)}</h2>
        </div>
        <div className="calendar-toolbar__actions">
          <div className="calendar-view-switch" role="group" aria-label="Calendar view">
            {views.map((option) => <button key={option} type="button" aria-pressed={view === option} onClick={() => chooseView(option)}>{option}</button>)}
          </div>
          <button type="button" className="calendar-create-button" onClick={() => openCreate()}><Plus size={16} aria-hidden="true" /> Create event</button>
        </div>
      </div>

      <div className="calendar-tools">
        <label className="calendar-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Search calendar</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search events, tasks, goals…" />
        </label>
        <details className="calendar-filter">
          <summary>Categories <span>{selectedCategories.length}/{categoryOptions.length}</span></summary>
          <div className="calendar-filter__panel">
            <div className="calendar-filter__actions">
              <button type="button" onClick={() => setSelectedCategories(categoryOptions.map(({ value }) => value))}>Select all</button>
              <button type="button" onClick={() => setSelectedCategories([])}>Clear</button>
            </div>
            {categoryOptions.map(({ value, label }) => <label key={value}><input type="checkbox" checked={selectedCategories.includes(value)} onChange={(event) => setSelectedCategories((current) => event.target.checked ? [...current, value] : current.filter((category) => category !== value))} /><CategoryDot category={value} />{label}</label>)}
          </div>
        </details>
        <p className="calendar-count"><strong>{openCount}</strong> upcoming items <span>·</span> {items.length} shown</p>
      </div>

      {actionError && <p className="calendar-error" role="alert">{actionError}</p>}
      {calendarQuery.isLoading ? (
        <div className="calendar-loading" role="status" aria-label="Loading calendar">
          <span /><span /><span /><span /><span /><span /><span />
        </div>
      ) : calendarQuery.isError ? (
        <div className="calendar-state calendar-state--error" role="alert">
          <CalendarDays size={24} aria-hidden="true" />
          <h3>Calendar couldn’t load</h3>
          <p>{calendarQuery.error instanceof Error ? calendarQuery.error.message : "Your schedule is temporarily unavailable."}</p>
          <button type="button" onClick={() => void calendarQuery.refetch()}>Retry</button>
        </div>
      ) : items.length === 0 && (view === "agenda" || view === "day") ? (
        <div className={`calendar-state${view === "day" ? " calendar-state--day-empty" : ""}`}>
          <CalendarDays size={24} aria-hidden="true" />
          <h3>{search || selectedCategories.length !== categoryOptions.length ? "No matching events" : view === "day" ? "Nothing planned for this day" : "Your schedule is clear"}</h3>
          <p>{search || selectedCategories.length !== categoryOptions.length ? "Try changing the search or category filters." : view === "day" ? "Your day is open. Add a personal event whenever you need to keep something in view." : "Deadlines, workdays, and saved events will appear here as they’re added."}</p>
          <button type="button" onClick={() => openCreate()}><Plus size={15} aria-hidden="true" /> Add an event</button>
        </div>
      ) : view === "month" ? (
        <MonthView days={days} selectedDate={selectedDate} today={today} items={items} onDate={(date) => { setSelectedDate(date); chooseView("day"); }} onEvent={setActiveItem} onMore={(date) => { setSelectedDate(date); chooseView("day"); }} onCreate={openCreate} />
      ) : view === "agenda" ? (
        <AgendaView items={items} today={today} onEvent={setActiveItem} onCreate={openCreate} onJumpToToday={() => setSelectedDate(today)} />
      ) : (
        <TimeGridView view={view} days={days} today={today} items={items} workdays={internship.scheduledWeekdays} workStart={internship.startTime} workEnd={internship.endTime} onEvent={setActiveItem} onCreate={openCreate} onSelectDate={(date) => { setSelectedDate(date); chooseView("day"); }} />
      )}

      {activeItem && <EventDetails
        item={activeItem}
        onClose={() => setActiveItem(null)}
        onEdit={() => {
          if (!activeItem.userEvent) return;
          setEditingEvent(activeItem.userEvent);
          setCreateOpen(true);
          setActiveItem(null);
        }}
        onDelete={() => activeItem.userEvent && void removeEvent(activeItem.userEvent)}
      />}
      {createOpen && <EventEditor
        event={editingEvent}
        selectedDate={selectedDate}
        timezone={timezone}
        saving={saving}
        error={actionError}
        onClose={() => { setCreateOpen(false); setEditingEvent(null); setActionError(""); }}
        onSave={(event) => void saveEvent(event)}
      />}
    </section>
  );
}

function MonthView({
  days,
  selectedDate,
  today,
  items,
  onDate,
  onEvent,
  onMore,
  onCreate
}: {
  days: string[];
  selectedDate: string;
  today: string;
  items: CalendarItem[];
  onDate: (date: string) => void;
  onEvent: (item: CalendarItem) => void;
  onMore: (date: string) => void;
  onCreate: (date: string) => void;
}) {
  return (
    <div className="calendar-month" role="grid" aria-label="Monthly calendar">
      <div className="calendar-month__weekdays" role="row">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <div role="columnheader" key={day}>{day}</div>)}</div>
      <div className="calendar-month__days">
        {days.map((date) => {
          const dateItems = items.filter((item) => item.date === date);
          const outsideMonth = date.slice(0, 7) !== selectedDate.slice(0, 7);
          return <div key={date} role="gridcell" className={`calendar-month__day${outsideMonth ? " is-outside" : ""}${date === today ? " is-today" : ""}${date === selectedDate ? " is-selected" : ""}`}>
            <button type="button" className="calendar-month__date" aria-label={`${formatDay(date)}${date === today ? ", today" : ""}${date === selectedDate ? ", selected" : ""}`} onClick={() => onDate(date)}>{Number(date.slice(8, 10))}</button>
            <button type="button" className="calendar-month__quick-add" aria-label={`Add event on ${formatDay(date)}`} onClick={() => onCreate(date)}><Plus size={13} aria-hidden="true" /></button>
            <div className="calendar-month__items">
              {dateItems.slice(0, 2).map((item) => <EventPill key={item.id} item={item} onClick={() => onEvent(item)} compact />)}
              {dateItems.length > 2 && <button className="calendar-more" type="button" onClick={() => onMore(date)}>+{dateItems.length - 2} more</button>}
            </div>
          </div>;
        })}
      </div>
    </div>
  );
}

function TimeGridView({
  view,
  days,
  today,
  items,
  workdays,
  workStart,
  workEnd,
  onEvent,
  onCreate,
  onSelectDate
}: {
  view: "week" | "day";
  days: string[];
  today: string;
  items: CalendarItem[];
  workdays: number[];
  workStart: string;
  workEnd: string;
  onEvent: (item: CalendarItem) => void;
  onCreate: (date: string) => void;
  onSelectDate: (date: string) => void;
}) {
  const timeRange = getVisibleHourRange(items, workStart, workEnd);
  const hourLabels = Array.from({ length: timeRange.end - timeRange.start }, (_, index) => index + timeRange.start);
  const rowCount = hourLabels.length;
  return (
    <div className={`calendar-time-scroll${view === "day" ? " is-day-view" : ""}`} role="region" aria-label={`${view} schedule`} tabIndex={0}>
      <div className="calendar-time-grid" style={{ gridTemplateColumns: `54px repeat(${days.length}, minmax(124px, 1fr))`, gridTemplateRows: `3.2rem auto repeat(${rowCount}, 54px)` }}>
        <div className="calendar-time-grid__corner" />
        {days.map((date) => <div className={`calendar-time-grid__day-heading${date === today ? " is-today" : ""}${isWorkday(date, workdays) ? "" : " is-non-working"}`} key={`head-${date}`}>
          <button type="button" className="calendar-time-grid__select-day" aria-label={`View ${formatDay(date)}`} onClick={() => onSelectDate(date)}>
            <span>{new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00.000Z`))}</span>
            <strong>{Number(date.slice(8, 10))}</strong>
          </button>
          <button type="button" className="calendar-time-grid__add" aria-label={`Add event on ${formatDay(date)}`} onClick={() => onCreate(date)}><Plus size={13} aria-hidden="true" /></button>
        </div>)}
        <div className="calendar-time-grid__all-day-label">All day</div>
        {days.map((date) => <div className={`calendar-time-grid__all-day${isWorkday(date, workdays) ? "" : " is-non-working"}`} key={`all-${date}`}>
          {items.filter((item) => item.date === date && item.allDay).map((item) => <EventPill key={item.id} item={item} onClick={() => onEvent(item)} compact />)}
        </div>)}
        {hourLabels.map((hour) => <div className="calendar-time-grid__hour-label" key={`hour-${hour}`}>{formatHour(hour)}</div>)}
        {days.map((date) => <div className={`calendar-time-grid__day${isWorkday(date, workdays) ? "" : " is-non-working"}`} key={`day-${date}`} style={{ gridRow: `3 / span ${rowCount}`, minHeight: `${rowCount * 54}px` }}>
          {items.filter((item) => item.date === date && !item.allDay && item.startTime).map((item) => {
            const startHour = Number(item.startTime.slice(0, 2));
            const startMinute = Number(item.startTime.slice(3, 5));
            const endHour = Number(item.endTime.slice(0, 2));
            const endMinute = Number(item.endTime.slice(3, 5));
            const rawTop = startHour * 60 + startMinute - timeRange.start * 60;
            const rawBottom = endHour * 60 + endMinute - timeRange.start * 60;
            const top = Math.max(0, rawTop);
            const bottom = Math.min(rowCount * 60, Math.max(rawBottom, rawTop + 60));
            return <button key={item.id} type="button" className={`calendar-timed-event category-${item.category}`} style={{
              top: `${top * .9}px`,
              height: `${Math.max(50, (bottom - top) * .9 - 4)}px`
            }} onClick={() => onEvent(item)}>
              <strong>{item.title}</strong><span>{item.startTime}–{item.endTime}</span>
            </button>;
          })}
          {hourLabels.map((hour, index) => <div className="calendar-time-grid__slot" style={{ top: `${index * 54}px` }} key={`${date}-${hour}`} aria-hidden="true" />)}
        </div>)}
      </div>
    </div>
  );
}

function AgendaView({
  items,
  today,
  onEvent,
  onCreate,
  onJumpToToday
}: {
  items: CalendarItem[];
  today: string;
  onEvent: (item: CalendarItem) => void;
  onCreate: (date: string) => void;
  onJumpToToday: () => void;
}) {
  const [showAllLater, setShowAllLater] = useState(false);
  const grouped = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const key = item.date === today ? "Today"
      : item.date === addDays(today, 1) ? "Tomorrow"
        : item.date <= addDays(today, 7) ? "This week"
          : item.date <= addDays(today, 14) ? "Next week" : "Later";
    grouped.set(key, [...(grouped.get(key) ?? []), item]);
  }
  const todayCount = items.filter((item) => item.date === today).length;
  const order = ["Today", "Tomorrow", "This week", "Next week", "Later"];
  return <>
    <div className="calendar-agenda__today">
      <span className="calendar-agenda__today-mark" aria-hidden="true" />
      <div><small>TODAY</small><strong>{formatDay(today)}</strong><span>{todayCount ? `${todayCount} ${todayCount === 1 ? "item" : "items"} on your schedule` : "No events scheduled"}</span></div>
      <button type="button" onClick={onJumpToToday}>Jump to today <ArrowRight size={13} aria-hidden="true" /></button>
    </div>
    <div className="calendar-agenda">
      {order.flatMap((label) => {
        const group = grouped.get(label);
        if (!group?.length) return [];
        const visibleItems = label === "Later" && !showAllLater ? group.slice(0, 5) : group;
        return [<section key={label} className={`calendar-agenda__group${label === "Tomorrow" ? " is-next" : ""}`}>
          <h3>{label}<span>{group.length}</span></h3>
          {visibleItems.map((item) => <AgendaItem key={item.id} item={item} onClick={() => onEvent(item)} />)}
          {label === "Later" && group.length > 5 && <button className="calendar-agenda__more" type="button" aria-expanded={showAllLater} onClick={() => setShowAllLater((shown) => !shown)}>{showAllLater ? "Show fewer" : `Show ${group.length - 5} more`}<ArrowRight size={12} aria-hidden="true" /></button>}
        </section>];
      })}
      <button className="calendar-agenda__quick-add" type="button" onClick={() => onCreate(items[items.length - 1]?.date ?? today)}><Plus size={15} aria-hidden="true" /> Add an event</button>
    </div>
  </>;
}

function AgendaItem({ item, onClick }: { item: CalendarItem; onClick: () => void }) {
  return <button type="button" className={`calendar-agenda__item category-${item.category}`} onClick={onClick}>
    <time>{formatDay(item.date)}<span>{item.allDay ? "All day" : `${item.startTime}–${item.endTime}`}</span></time>
    <CategoryDot category={item.category} />
    <span className="calendar-agenda__text"><strong>{item.title}</strong><small>{categoryLabel(item.category)}{item.description ? ` · ${item.description}` : ""}</small></span>
    {item.priority && <span className={`calendar-priority priority-${item.priority}`}>{item.priority}</span>}
  </button>;
}

function EventPill({ item, onClick, compact = false }: { item: CalendarItem; onClick: () => void; compact?: boolean }) {
  return <button type="button" className={`calendar-event-pill category-${item.category}${compact ? " is-compact" : ""}`} onClick={onClick}>
    <CategoryDot category={item.category} />
    <span>{!item.allDay && item.startTime ? `${item.startTime} ` : ""}{item.title}</span>
  </button>;
}

function EventDetails({
  item,
  onClose,
  onEdit,
  onDelete
}: {
  item: CalendarItem;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return <div className="calendar-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="calendar-dialog calendar-details" role="dialog" aria-modal="true" aria-labelledby="calendar-detail-title">
      <div className="calendar-dialog__top"><CategoryDot category={item.category} /><span>{categoryLabel(item.category)}</span><button type="button" aria-label="Close event details" onClick={onClose}><X size={18} aria-hidden="true" /></button></div>
      <div className="calendar-dialog__content">
        <h2 id="calendar-detail-title">{item.title}</h2>
        <p className="calendar-dialog__date"><CalendarDays size={16} aria-hidden="true" />{formatDay(item.date)}{item.endDate !== item.date ? ` – ${formatDay(item.endDate)}` : ""}</p>
        {item.allDay
          ? <p className="calendar-dialog__date"><Clock3 size={16} aria-hidden="true" />All day</p>
          : item.startTime && <p className="calendar-dialog__date"><Clock3 size={16} aria-hidden="true" />{item.startTime} – {item.endTime}</p>}
        {item.description && <p className="calendar-dialog__description">{item.description}</p>}
        {item.userEvent?.location && <p className="calendar-dialog__date"><MapPin size={16} aria-hidden="true" />{item.userEvent.location}</p>}
        {item.userEvent?.meetingUrl && <a className="calendar-dialog__link" href={item.userEvent.meetingUrl} target="_blank" rel="noreferrer">Open meeting link</a>}
        {(item.status || item.priority) && <p className="calendar-dialog__meta">{item.status && `Status: ${item.status}`}{item.priority && ` · Priority: ${item.priority}`}</p>}
      </div>
      <div className="calendar-dialog__actions">
        {item.userEvent ? <>
          <button type="button" onClick={onEdit}><Pencil size={14} aria-hidden="true" /> Edit</button>
          <button type="button" className="is-danger" onClick={onDelete}><Trash2 size={14} aria-hidden="true" /> Delete</button>
        </> : item.link ? <a href={item.link}>Open original record <ArrowRight size={14} aria-hidden="true" /></a> : <span>Connected record</span>}
      </div>
    </section>
  </div>;
}

function EventEditor({
  event,
  selectedDate,
  timezone,
  saving,
  error,
  onClose,
  onSave
}: {
  event: CalendarEvent | null;
  selectedDate: string;
  timezone: string;
  saving: boolean;
  error: string;
  onClose: () => void;
  onSave: (event: CalendarEventInput) => void;
}) {
  const [allDay, setAllDay] = useState(event?.allDay ?? false);
  return <div className="calendar-overlay" onMouseDown={(pointer) => { if (pointer.target === pointer.currentTarget && !saving) onClose(); }}>
    <section className="calendar-dialog calendar-editor" role="dialog" aria-modal="true" aria-labelledby="calendar-editor-title">
      <div className="calendar-editor__heading"><div><p>PERSONAL SCHEDULE</p><h2 id="calendar-editor-title">{event ? "Edit event" : "Create event"}</h2></div><button type="button" aria-label="Close event form" onClick={onClose}><X size={18} aria-hidden="true" /></button></div>
      <form onSubmit={(submit) => {
        submit.preventDefault();
        const data = new FormData(submit.currentTarget);
        const category = String(data.get("category") ?? "");
        if (!isEventCategory(category)) return;
        onSave({
          title: String(data.get("title") ?? ""),
          description: String(data.get("description") ?? ""),
          category,
          startDate: String(data.get("startDate") ?? ""),
          endDate: String(data.get("endDate") ?? ""),
          startTime: allDay ? "" : String(data.get("startTime") ?? ""),
          endTime: allDay ? "" : String(data.get("endTime") ?? ""),
          allDay,
          timezone: String(data.get("timezone") ?? ""),
          location: String(data.get("location") ?? ""),
          meetingUrl: String(data.get("meetingUrl") ?? "")
        });
      }}>
        <div className="calendar-editor__content">
          <label>Event title<input data-dialog-initial-focus name="title" required maxLength={160} defaultValue={event?.title ?? ""} placeholder="e.g. Supervisor check-in" /></label>
          <label>Type<AppSelect name="category" defaultValue={event?.category ?? "meeting"}>{(["meeting", "personal", "learning", "review", "interview", "university", "other"] as const).map((value) => <option key={value} value={value}>{eventTypeLabel(value)}</option>)}</AppSelect></label>
          <div className="calendar-editor__dates">
            <label>Start date<input name="startDate" type="date" required defaultValue={event?.startDate ?? selectedDate} /></label>
            <label>End date<input name="endDate" type="date" required defaultValue={event?.endDate ?? selectedDate} /></label>
          </div>
          <label className="calendar-editor__toggle"><input type="checkbox" checked={allDay} onChange={(change) => setAllDay(change.target.checked)} /> All-day event</label>
          {!allDay && <div className="calendar-editor__dates">
            <label>Start time<input name="startTime" type="time" required defaultValue={event?.startTime ?? internshipDefaultTime("start")} /></label>
            <label>End time<input name="endTime" type="time" required defaultValue={event?.endTime ?? internshipDefaultTime("end")} /></label>
          </div>}
          <label>Timezone<input name="timezone" required maxLength={100} defaultValue={event?.timezone ?? timezone} placeholder="Region/City" /></label>
          <label>Location<input name="location" maxLength={300} defaultValue={event?.location ?? ""} placeholder="Optional" /></label>
          <label>Meeting link<input name="meetingUrl" type="url" maxLength={2048} defaultValue={event?.meetingUrl ?? ""} placeholder="https://" /></label>
          <label>Description<textarea name="description" rows={3} maxLength={3000} defaultValue={event?.description ?? ""} placeholder="Add context or an agenda…" /></label>
          {error && <p className="calendar-error" role="alert">{error}</p>}
        </div>
        <div className="calendar-editor__actions"><button type="button" disabled={saving} onClick={onClose}>Cancel</button><button type="submit" disabled={saving}>{saving ? "Saving…" : event ? "Save changes" : "Create event"}</button></div>
      </form>
    </section>
  </div>;
}

function CategoryDot({ category }: { category: string }) {
  return <i className={`calendar-category-dot category-${category}`} aria-hidden="true" />;
}

function categoryLabel(category: string): string {
  return categoryOptions.find((option) => option.value === category)?.label ?? "Event";
}

function eventTypeLabel(category: CalendarEventCategory): string {
  return category.charAt(0).toUpperCase() + category.slice(1);
}

function isEventCategory(value: string): value is CalendarEventCategory {
  return value === "meeting" || value === "personal" || value === "learning" || value === "review"
    || value === "interview" || value === "university" || value === "other";
}

function formatDay(date: string): string {
  return new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00.000Z`));
}

function formatHour(hour: number): string {
  return `${String(hour % 12 || 12).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

function getVisibleHourRange(items: CalendarItem[], workStart: string, workEnd: string): { start: number; end: number } {
  const startTimes = [timeToMinutes(workStart), ...items.filter((item) => !item.allDay && item.startTime).map((item) => timeToMinutes(item.startTime))].filter((value): value is number => value !== null);
  const endTimes = [timeToMinutes(workEnd), ...items.filter((item) => !item.allDay && item.endTime).map((item) => timeToMinutes(item.endTime))].filter((value): value is number => value !== null);
  const start = Math.max(0, Math.floor((Math.min(8 * 60, ...startTimes) - 60) / 60));
  const end = Math.min(24, Math.ceil((Math.max(18 * 60, ...endTimes) + 60) / 60));
  return { start, end: Math.max(start + 1, end) };
}

function timeToMinutes(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour <= 23 && minute <= 59 ? hour * 60 + minute : null;
}

function isWorkday(date: string, workdays: number[]): boolean {
  return workdays.includes(new Date(`${date}T00:00:00.000Z`).getUTCDay());
}

function addDays(date: string, count: number): string {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + count);
  return shifted.toISOString().slice(0, 10);
}

function readPreferredView(userId: string): CalendarView {
  const value = window.localStorage.getItem(`internshipos.calendar.view.${userId}`);
  if (value === "month" || value === "week" || value === "day" || value === "agenda") return value;
  return typeof window.matchMedia === "function" && window.matchMedia("(max-width: 760px)").matches ? "agenda" : "month";
}

function internshipDefaultTime(which: "start" | "end"): string {
  return which === "start" ? "09:00" : "10:00";
}
