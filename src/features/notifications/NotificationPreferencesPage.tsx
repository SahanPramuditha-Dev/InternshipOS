import { useEffect, useState, type Dispatch, type FormEvent, type ReactNode, type SetStateAction } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Mail, Smartphone } from "lucide-react";
import { AppSelect } from "../../app/AppSelect";
import { getFirebaseClient } from "../../lib/firebase/client";
import { useAuth } from "../auth/AuthProvider";
import { getUserProfile } from "../auth/profile";
import { NotificationPageLayout } from "./NotificationPageLayout";
import {
  defaultNotificationPreferences,
  getNotificationPreferences,
  saveNotificationSettings,
  type NotificationCategory,
  type NotificationPreferences
} from "./notificationService";

const categoryLabels: Record<NotificationCategory, string> = {
  tasks: "Tasks and deadlines",
  attendance: "Attendance and working hours",
  goals: "Goals and milestones",
  journal: "Journal and reflections",
  learning: "Skills and learning",
  meetings: "Meetings and feedback",
  internship: "Internship lifecycle",
  system: "System and account security"
};

const activeNotificationCategories = new Set<NotificationCategory>([
  "tasks", "attendance", "journal", "internship", "system"
]);

const weekdays = [
  { value: 0, label: "Sun" },
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" }
];
const advanceIntervals = [
  { value: 5, label: "5 minutes" },
  { value: 15, label: "15 minutes" },
  { value: 30, label: "30 minutes" },
  { value: 60, label: "1 hour" },
  { value: 1440, label: "1 day" },
  { value: 10080, label: "1 week" }
];

export function NotificationPreferencesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const emailDeliveryConfigured = import.meta.env.VITE_EMAIL_DELIVERY_ENABLED === "true";
  const [preferences, setPreferences] = useState<NotificationPreferences>(defaultNotificationPreferences);
  const [timezone, setTimezone] = useState("UTC");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);

  const query = useQuery({
    queryKey: ["notification-preferences", user?.uid],
    enabled: Boolean(user),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      const profile = await queryClient.fetchQuery({
        queryKey: ["profile", user.uid],
        queryFn: () => getUserProfile(firestore, user.uid),
        staleTime: 5 * 60_000
      });
      const savedPreferences = await getNotificationPreferences(firestore, user.uid);
      return { preferences: savedPreferences, timezone: profile.timezone };
    },
    staleTime: 5 * 60_000
  });

  useEffect(() => {
    if (!query.data) return;
    setPreferences(query.data.preferences);
    setTimezone(query.data.timezone);
  }, [query.data]);

  function setCategory(category: NotificationCategory, enabled: boolean) {
    setSaved(false);
    setPreferences((current) => ({
      ...current,
      categories: { ...current.categories, [category]: enabled }
    }));
  }

  function setWorkingDay(day: number, enabled: boolean) {
    setSaved(false);
    setPreferences((current) => ({
      ...current,
      workingDays: enabled
        ? [...current.workingDays, day].sort()
        : current.workingDays.filter((value) => value !== day)
    }));
  }

  function setAdvanceInterval(minutes: number, enabled: boolean) {
    setSaved(false);
    setPreferences((current) => ({
      ...current,
      advanceIntervalsMinutes: enabled
        ? [...current.advanceIntervalsMinutes, minutes].sort((a, b) => a - b)
        : current.advanceIntervalsMinutes.filter((value) => value !== minutes)
    }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    setSaving(true);
    setSaved(false);
    setSaveError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      await saveNotificationSettings(await client.getFirestore(), user.uid, preferences, timezone);
      queryClient.setQueryData(["notification-preferences", user.uid], { preferences, timezone });
      queryClient.setQueryData(["profile", user.uid], (profile: Awaited<ReturnType<typeof getUserProfile>> | undefined) =>
        profile ? { ...profile, timezone } : profile);
      setSaved(true);
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : "Notification preferences could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  if (query.isPending) {
    return (
      <NotificationPageLayout title="Notification Preferences" area="notifications" contentWidth="wide">
        <div className="loading-skeleton mt-6 h-64 rounded-xl" role="status" aria-label="Loading notification preferences" />
      </NotificationPageLayout>
    );
  }

  if (query.error) {
    return (
      <NotificationPageLayout title="Notification Preferences" area="notifications" contentWidth="wide">
        <div className="mt-6 min-w-0 break-words rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900 [overflow-wrap:anywhere]" role="alert">
          <p className="font-semibold">Preferences could not be loaded</p>
          <p className="mt-1">{query.error instanceof Error ? query.error.message : "Check your connection and try again."}</p>
          <button className="mt-3 underline underline-offset-4" type="button" onClick={() => void query.refetch()}>Try again</button>
        </div>
      </NotificationPageLayout>
    );
  }

  return (
    <NotificationPageLayout title="Notification Preferences" area="notifications" contentWidth="wide">
      <div className="notification-preferences-intro">
        <p className="page-description">Choose which updates you receive and set a schedule that works for you.</p>
      </div>
      <form className="notification-preferences-form mt-5 grid gap-4" onSubmit={(event) => void save(event)}>
        <section className="notification-preferences-form__delivery rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="notification-master-heading">
          <h2 id="notification-master-heading" className="notification-section-title font-display text-lg font-semibold text-navy">Delivery controls</h2>
          <label className="mt-4 flex min-h-12 items-center justify-between gap-4 rounded-xl bg-slate-50 px-4">
            <span>
              <span className="block text-sm font-semibold text-slate-800">Pause optional notifications</span>
              <span className="block text-xs text-slate-500">Account-security notices may remain mandatory.</span>
            </span>
            <input className="size-4 accent-blue-700" type="checkbox" checked={!preferences.enabled} onChange={(event) => {
              setSaved(false);
              setPreferences((current) => ({ ...current, enabled: !event.target.checked }));
            }} />
          </label>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <PreferenceSwitch
              label="In-app notifications"
              checked={preferences.channels.inApp}
              onChange={(checked) => {
                setSaved(false);
                setPreferences((current) => ({ ...current, channels: { ...current.channels, inApp: checked } }));
              }}
            />
            {emailDeliveryConfigured ? (
              <PreferenceSwitch
                label="Email notifications"
                checked={preferences.channels.email}
                onChange={(checked) => {
                  setSaved(false);
                  setPreferences((current) => ({ ...current, channels: { ...current.channels, email: checked } }));
                }}
              />
            ) : (
              <DisabledChannel
                label="Email notifications"
                status="Not configured"
                checked={preferences.channels.email}
                icon={<Mail size={16} aria-hidden="true" />}
              />
            )}
            <DisabledChannel label="Browser push" status="Not available yet" checked={preferences.channels.push} icon={<Smartphone size={16} aria-hidden="true" />} />
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">
            {emailDeliveryConfigured
              ? "Email uses Firebase Trigger Email and goes to your verified account email."
              : "Email requires the Firebase Trigger Email extension and SMTP configuration. Browser push is unavailable; this app does not request permission."}
          </p>
        </section>

        <section className="notification-preferences-form__categories rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="notification-category-heading">
          <h2 id="notification-category-heading" className="notification-section-title font-display text-lg font-semibold text-navy">Categories</h2>
          <div className="mt-3 divide-y divide-slate-100">
            {(Object.keys(categoryLabels) as NotificationCategory[]).map((category) => (
              <label className="flex min-h-12 items-center justify-between gap-4 py-2" key={category}>
                <span className="text-sm text-slate-700">
                  {categoryLabels[category]}
                  {!activeNotificationCategories.has(category) && (
                    <span className="notification-category-status">Not available yet · no notifications are generated</span>
                  )}
                  {category === "system" && <span className="notification-category-status">Required</span>}
                </span>
                <input
                  className="size-4 accent-blue-700"
                  type="checkbox"
                  checked={category === "system" || (activeNotificationCategories.has(category) && preferences.categories[category])}
                  disabled={category === "system" || !activeNotificationCategories.has(category)}
                  onChange={(event) => setCategory(category, event.target.checked)}
                  aria-label={activeNotificationCategories.has(category)
                    ? categoryLabels[category]
                    : `${categoryLabels[category]} (not available yet)`}
                />
              </label>
            ))}
          </div>
        </section>

        <section className="notification-preferences-form__schedule rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="schedule-heading">
          <h2 id="schedule-heading" className="notification-section-title font-display text-lg font-semibold text-navy">Reminder schedule</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Set when scheduled in-app reminders should arrive. Quiet hours apply to scheduled reminders; internship lifecycle notifications are immediate.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
              Timezone
          <input className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" value={timezone} onChange={(event) => { setTimezone(event.target.value); setSaved(false); }} maxLength={100} required />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
              Preferred reminder time
              <input className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" type="time" value={preferences.preferredReminderTime} onChange={(event) => updatePreferences(setPreferences, setSaved, (current) => ({ ...current, preferredReminderTime: event.target.value }))} required />
            </label>
            <TimeWindow
              label="Quiet hours"
              enabled={preferences.quietHours.enabled}
              start={preferences.quietHours.start}
              end={preferences.quietHours.end}
              onChange={(value) => updatePreferences(setPreferences, setSaved, (current) => ({ ...current, quietHours: value }))}
            />
            <fieldset className="rounded-xl border border-slate-200 p-3">
              <legend className="px-1 text-xs font-semibold text-slate-600">Working days</legend>
              <div className="flex flex-wrap gap-2">
                {weekdays.map((day) => (
                  <label className="flex items-center gap-1.5 text-xs text-slate-700" key={day.value}>
                    <input className="size-4 accent-blue-700" type="checkbox" checked={preferences.workingDays.includes(day.value)} onChange={(event) => setWorkingDay(day.value, event.target.checked)} />
                    {day.label}
                  </label>
                ))}
              </div>
              <label className="mt-3 flex items-center gap-2 text-xs text-slate-600">
                <input className="size-4 accent-blue-700" type="checkbox" checked={preferences.weekendReminders} onChange={(event) => updatePreferences(setPreferences, setSaved, (current) => ({ ...current, weekendReminders: event.target.checked }))} />
                Allow weekend reminders
              </label>
            </fieldset>
            <fieldset className="rounded-xl border border-slate-200 p-3 sm:col-span-2">
              <legend className="px-1 text-xs font-semibold text-slate-600">Advance reminder intervals</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {advanceIntervals.map((interval) => (
                  <label className="flex items-center gap-2 text-xs text-slate-700" key={interval.value}>
                    <input className="size-4 accent-blue-700" type="checkbox" checked={preferences.advanceIntervalsMinutes.includes(interval.value)} onChange={(event) => setAdvanceInterval(interval.value, event.target.checked)} />
                    {interval.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <div className="notification-preferences-form__digests mt-4 grid gap-3 sm:grid-cols-2">
            <DigestPreference
              title="Daily digest"
              enabled={preferences.dailyDigest.enabled}
              time={preferences.dailyDigest.time}
              available={false}
              onChange={(value) => updatePreferences(setPreferences, setSaved, (current) => ({
                ...current,
                dailyDigest: { enabled: value.enabled, time: value.time }
              }))}
            />
            <DigestPreference
              title="Weekly digest"
              enabled={preferences.weeklyDigest.enabled}
              time={preferences.weeklyDigest.time}
              day={preferences.weeklyDigest.day}
              available={false}
              onChange={(value) => updatePreferences(setPreferences, setSaved, (current) => ({
                ...current,
                weeklyDigest: {
                  enabled: value.enabled,
                  time: value.time,
                  day: value.day ?? current.weeklyDigest.day
                }
              }))}
            />
          </div>
        </section>

        {saveError && <p className="notification-preferences-form__feedback rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{saveError}</p>}
        {saved && <p className="notification-preferences-form__feedback inline-flex items-center gap-2 rounded-lg bg-teal-50 px-4 py-3 text-sm text-teal-800" role="status"><Check size={16} aria-hidden="true" /> Preferences saved.</p>}
        <div className={`notification-preferences-form__actions flex justify-end ${saved || saveError ? "has-feedback" : ""}`}>
          <button className="min-h-11 rounded-lg bg-accent-action px-5 text-sm font-semibold text-accent-contrast hover:bg-accent-action-hover disabled:opacity-60" type="submit" disabled={saving || !query.data}>
            {saving ? "Saving…" : "Save preferences"}
          </button>
        </div>
      </form>
    </NotificationPageLayout>
  );
}

function PreferenceSwitch({
  label,
  checked,
  onChange
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700">
      {label}
      <input className="size-4 accent-blue-700" type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

function DisabledChannel({ label, status, checked, icon }: { label: string; status: string; checked: boolean; icon: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-400" aria-disabled="true">
      <span className="inline-flex items-center gap-2">{icon}<span>{label}<small className="ml-1 block text-[10px] font-normal">{status}</small></span></span>
      <input className="size-4" type="checkbox" checked={checked} disabled aria-label={`${label} (${status.toLowerCase()})`} />
    </div>
  );
}

function TimeWindow({
  label, enabled, start, end, onChange
}: {
  label: string;
  enabled: boolean;
  start: string;
  end: string;
  onChange: (value: { enabled: boolean; start: string; end: string }) => void;
}) {
  return (
    <fieldset className="rounded-xl border border-slate-200 p-3">
      <legend className="px-1 text-xs font-semibold text-slate-600">{label}</legend>
      <label className="mb-3 flex items-center gap-2 text-xs text-slate-700">
        <input className="size-4 accent-blue-700" type="checkbox" checked={enabled} onChange={(event) => onChange({ enabled: event.target.checked, start, end })} />
        Enable quiet hours
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-xs text-slate-600">From<input className="min-h-9 rounded-lg border border-slate-300 px-2 text-sm" type="time" value={start} onChange={(event) => onChange({ enabled, start: event.target.value, end })} /></label>
        <label className="grid gap-1 text-xs text-slate-600">Until<input className="min-h-9 rounded-lg border border-slate-300 px-2 text-sm" type="time" value={end} onChange={(event) => onChange({ enabled, start, end: event.target.value })} /></label>
      </div>
    </fieldset>
  );
}

function DigestPreference({
  title, enabled, time, day, available, onChange
}: {
  title: string;
  enabled: boolean;
  time: string;
  day?: number;
  available: boolean;
  onChange: (value: { enabled: boolean; time: string; day?: number }) => void;
}) {
  return (
    <fieldset className="rounded-xl border border-slate-200 p-3">
      <legend className="px-1 text-xs font-semibold text-slate-600">{title}</legend>
      {!available && <p className="mb-3 text-xs leading-5 text-slate-500">Digest delivery is not available. Saved settings are preserved but will not send.</p>}
      <label className="mb-3 flex items-center gap-2 text-xs text-slate-700">
        <input className="size-4 accent-blue-700" type="checkbox" checked={enabled} disabled={!available} onChange={(event) => onChange(day === undefined ? { enabled: event.target.checked, time } : { enabled: event.target.checked, time, day })} />
        Enable {title.toLowerCase()}
      </label>
      <div className="grid grid-cols-2 gap-3">
        {day !== undefined && (
          <label className="grid gap-1 text-xs text-slate-600">
            Day
            <AppSelect disabled={!available} className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm" value={day} onChange={(event) => onChange({ enabled, time, day: Number(event.target.value) })}>
              {weekdays.map((weekday) => <option key={weekday.value} value={weekday.value}>{weekday.label}</option>)}
            </AppSelect>
          </label>
        )}
        <label className="grid gap-1 text-xs text-slate-600">
          Time
          <input disabled={!available} className="min-h-9 rounded-lg border border-slate-300 px-2 text-sm disabled:opacity-60" type="time" value={time} onChange={(event) => onChange(day === undefined ? { enabled, time: event.target.value } : { enabled, time: event.target.value, day })} />
        </label>
      </div>
    </fieldset>
  );
}

function updatePreferences(
  setPreferences: Dispatch<SetStateAction<NotificationPreferences>>,
  setSaved: (saved: boolean) => void,
  update: (current: NotificationPreferences) => NotificationPreferences
) {
  setSaved(false);
  setPreferences(update);
}
