import { useEffect, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Bell, Check, CircleAlert, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { AppSelect } from "../../app/AppSelect";
import { useConfirm } from "../../app/ConfirmProvider";
import { getFirebaseClient } from "../../lib/firebase/client";
import { useAuth } from "../auth/AuthProvider";
import { getUserProfile } from "../auth/profile";
import { NotificationPageLayout } from "./NotificationPageLayout";
import {
  archiveNotification,
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  snoozeNotification,
  type NotificationCategory,
  type NotificationFilter,
  type NotificationRecord
} from "./notificationService";

const filters: Array<{ value: NotificationFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "unread", label: "Unread" },
  { value: "read", label: "Read" },
  { value: "important", label: "Important" },
  { value: "archived", label: "Archived" }
];

const categoryLabels: Record<NotificationCategory, string> = {
  tasks: "Tasks",
  attendance: "Attendance",
  goals: "Goals",
  journal: "Journal",
  learning: "Learning",
  meetings: "Meetings",
  internship: "Internship",
  system: "System"
};

export function NotificationCenterPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [category, setCategory] = useState<NotificationCategory | "all">("all");
  const [search, setSearch] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyNotificationId, setBusyNotificationId] = useState("");

  const profileQuery = useQuery({
    queryKey: ["profile", user?.uid],
    enabled: Boolean(user),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      return getUserProfile(await client.getFirestore(), user.uid);
    },
    staleTime: 5 * 60_000
  });
  const timezone = profileQuery.data?.timezone;

  const query = useInfiniteQuery({
    queryKey: ["notifications", user?.uid, filter],
    enabled: Boolean(user),
    initialPageParam: null as QueryDocumentSnapshot | null,
    staleTime: 30_000,
    queryFn: async ({ pageParam }) => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      return listNotifications(firestore, user.uid, filter, pageParam);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor
  });

  const notifications = query.data?.pages.flatMap((page) => page.items) ?? [];
  useEffect(() => {
    const snoozedUntil = notifications
      .map((notification) => notification.snoozeUntil?.toMillis())
      .filter((value): value is number => typeof value === "number")
      .filter((value) => value > Date.now())
      .sort((left, right) => left - right)[0];
    if (!snoozedUntil) return;
    const timer = window.setTimeout(() => {
      void queryClient.invalidateQueries({ queryKey: ["notifications", user?.uid] });
    }, Math.min(snoozedUntil - Date.now() + 25, 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [notifications, queryClient, user?.uid]);
  const visibleNotifications = notifications.filter((notification) => {
    if (notification.snoozeUntil && notification.snoozeUntil.toMillis() > Date.now()) return false;
    if (category !== "all" && notification.category !== category) return false;
    const searchText = search.trim().toLocaleLowerCase();
    return !searchText
      || notification.title.toLocaleLowerCase().includes(searchText)
      || notification.message.toLocaleLowerCase().includes(searchText);
  });

  async function runAction(notification: NotificationRecord, action: "read" | "archive" | "delete" | "snooze") {
    if (!user) return;
    if (action === "delete" && !await confirm({
      title: "Delete notification?",
      message: "This notification will be permanently deleted.",
      confirmLabel: "Delete notification",
      tone: "danger"
    })) return;
    setBusyNotificationId(notification.id);
    setActionError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      const firestore = await client.getFirestore();
      if (action === "read") await markNotificationRead(firestore, user.uid, notification.id);
      if (action === "archive") await archiveNotification(firestore, user.uid, notification.id);
      if (action === "delete") await deleteNotification(firestore, user.uid, notification.id);
      if (action === "snooze") await snoozeNotification(firestore, user.uid, notification.id, new Date(Date.now() + 60 * 60 * 1000));
      await queryClient.invalidateQueries({ queryKey: ["notifications", user.uid] });
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "The notification could not be updated.");
    } finally {
      setBusyNotificationId("");
    }
  }

  async function markAllRead() {
    if (!user) return;
    setActionError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      await markAllNotificationsRead(await client.getFirestore(), user.uid);
      await queryClient.invalidateQueries({ queryKey: ["notifications", user.uid] });
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Unread notifications could not be marked as read.");
    }
  }

  async function openNotification(notification: NotificationRecord) {
    if (!user) return;
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      await markNotificationRead(await client.getFirestore(), user.uid, notification.id);
      await queryClient.invalidateQueries({ queryKey: ["notifications", user.uid] });
      navigate(notification.actionUrl);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "The notification could not be opened.");
    }
  }

  return (
    <NotificationPageLayout title="Notification Center" area="notifications" contentWidth="wide">
      <p className="page-description mt-2">Your private, in-app updates. Times are shown in {timezone ?? "your profile timezone"}.</p>
      {profileQuery.error && <p className="mt-3 break-words rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-800 [overflow-wrap:anywhere]" role="alert">Your timezone could not be loaded: {profileQuery.error instanceof Error ? profileQuery.error.message : "Try again."}</p>}

      <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <label className="grid flex-1 gap-1 text-xs font-semibold text-slate-600">
          Search loaded notifications
          <input
            className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search title or message"
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          Category
          <AppSelect
            className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            value={category}
            onChange={(event) => setCategory(event.target.value as NotificationCategory | "all")}
          >
            <option value="all">All categories</option>
            {Object.entries(categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </AppSelect>
        </label>
      </div>
      <p className="mt-2 text-xs text-slate-500">Search covers notifications loaded so far. Load older records to include them.</p>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="Notification filters">
          {filters.map((item) => (
            <button
              key={item.value}
              className={`min-h-9 rounded-lg px-3 text-sm font-medium ${filter === item.value ? "bg-white text-navy shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
              type="button"
              aria-pressed={filter === item.value}
              onClick={() => setFilter(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <button
          className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-white disabled:opacity-50"
          type="button"
          disabled={query.isPending || filter === "archived"}
          onClick={() => void markAllRead()}
        >
          <Check size={15} aria-hidden="true" /> Mark all as read
        </button>
      </div>

      {actionError && <p className="mt-4 break-words rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-800 [overflow-wrap:anywhere]" role="alert">{actionError}</p>}
      {query.isPending ? (
        <div className="mt-5 grid gap-3" role="status" aria-label="Loading notifications">
          {[1, 2, 3].map((item) => <div key={item} className="loading-skeleton h-28 rounded-xl" />)}
        </div>
      ) : query.error ? (
        <div className="mt-5 min-w-0 break-words rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900 [overflow-wrap:anywhere]" role="alert">
          <p className="font-semibold">Notifications could not be loaded</p>
          <p className="mt-1">{query.error instanceof Error ? query.error.message : "Check your connection and try again."}</p>
          <button className="mt-3 underline underline-offset-4" type="button" onClick={() => void query.refetch()}>Try again</button>
        </div>
      ) : visibleNotifications.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-xl bg-blue-50 text-blue-800"><Bell size={20} aria-hidden="true" /></span>
          <h2 className="mt-4 font-display text-lg font-semibold text-navy">{notifications.length ? "No matching notifications" : "You're all caught up"}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
            {notifications.length ? "Try changing the search or category filters." : "Internship lifecycle updates will appear here when they are generated."}
          </p>
        </div>
      ) : (
        <ul className="mt-5 grid gap-3">
          {visibleNotifications.map((notification) => (
            <li key={notification.id}>
              <article className={`rounded-2xl border bg-white p-4 sm:p-5 ${notification.readAt ? "border-slate-200" : "border-blue-100 shadow-sm"}`}>
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl ${notification.priority === "important" ? "bg-amber-50 text-amber-800" : "bg-blue-50 text-blue-800"}`}>
                    {notification.priority === "important" ? <CircleAlert size={17} aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-navy">{notification.title}</h2>
                      {!notification.readAt && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-800">Unread</span>}
                      {notification.priority === "important" && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">Important</span>}
                    </div>
                    <p className="mt-1 text-sm leading-6 text-slate-600">{notification.message}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      {categoryLabels[notification.category]} · {formatTimestamp(notification.createdAt.toDate(), timezone)}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button className="min-h-9 rounded-lg bg-accent-action px-3 text-xs font-semibold text-accent-contrast hover:bg-accent-action-hover disabled:opacity-60" type="button" disabled={busyNotificationId === notification.id} onClick={() => void openNotification(notification)}>
                        Open
                      </button>
                      {!notification.readAt && (
                        <button className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="button" disabled={busyNotificationId === notification.id} onClick={() => void runAction(notification, "read")}>
                          <Check className="mr-1 inline" size={13} aria-hidden="true" /> Mark read
                        </button>
                      )}
                      {filter !== "archived" && (
                        <button className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="button" disabled={busyNotificationId === notification.id} onClick={() => void runAction(notification, "archive")}>
                          <Archive className="mr-1 inline" size={13} aria-hidden="true" /> Archive
                        </button>
                      )}
                      {filter !== "archived" && (
                        <button className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="button" disabled={busyNotificationId === notification.id} onClick={() => void runAction(notification, "snooze")}>
                          Snooze 1 hour
                        </button>
                      )}
                      <button className="min-h-9 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-50 disabled:opacity-60" type="button" disabled={busyNotificationId === notification.id} onClick={() => void runAction(notification, "delete")}>
                        <Trash2 className="mr-1 inline" size={13} aria-hidden="true" /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
      {query.hasNextPage && (
        <button
          className="mt-5 min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-white disabled:opacity-60"
          type="button"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? "Loading…" : "Load older notifications"}
        </button>
      )}
    </NotificationPageLayout>
  );
}

function formatTimestamp(date: Date, timezone: string | undefined): string {
  if (!timezone) return "Loading timezone…";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone
  }).format(date);
}
