import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, BriefcaseBusiness, Check, Cloud, ShieldCheck, Sparkles } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { getFirebaseClient } from "../../lib/firebase/client";
import { useAuth } from "../auth/AuthProvider";
import { getUserProfile } from "../auth/profile";
import type { InternshipInput } from "../internship/internshipService";
import {
  defaultNotificationPreferences,
  getNotificationPreferences,
  type NotificationPreferences
} from "../notifications/notificationService";
import { completeOnboarding } from "./onboardingService";

const steps = ["Welcome", "Profile & routine", "First internship", "Notifications & privacy"];
const weekdays = [
  { value: 0, label: "Sunday" },
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" }
];
const fieldClass = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";
const fieldLabelClass = "grid gap-1.5 text-sm font-medium text-slate-700";

export function OnboardingPage() {
  const { user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const emailDeliveryConfigured = import.meta.env.VITE_EMAIL_DELIVERY_ENABLED === "true";
  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [preferences, setPreferences] = useState<NotificationPreferences>(defaultNotificationPreferences);
  const [createInternship, setCreateInternship] = useState(true);
  const [company, setCompany] = useState("");
  const [position, setPosition] = useState("");
  const [startDate, setStartDate] = useState(localDateToday());
  const [endDate, setEndDate] = useState("");
  const [objectives, setObjectives] = useState("");
  const [workArrangement, setWorkArrangement] = useState<InternshipInput["workArrangement"]>("onsite");
  const [stepError, setStepError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  const setupQuery = useQuery({
    queryKey: ["onboarding-setup", user?.uid],
    enabled: Boolean(user),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      const [profile, notificationPreferences] = await Promise.all([
        getUserProfile(firestore, user.uid),
        getNotificationPreferences(firestore, user.uid)
      ]);
      return { profile, notificationPreferences };
    }
  });

  useEffect(() => {
    if (!setupQuery.data) return;
    setDisplayName(setupQuery.data.profile.displayName);
    setTimezone(setupQuery.data.profile.timezone);
    setPreferences(setupQuery.data.notificationPreferences);
  }, [setupQuery.data]);

  function continueToNextStep() {
    setStepError("");
    if (step === 1) {
      if (!displayName.trim() || displayName.trim().length > 80) {
        setStepError("Enter a name between 1 and 80 characters.");
        return;
      }
      if (!isValidTimezone(timezone)) {
        setStepError("Enter a valid IANA timezone, such as Asia/Colombo.");
        return;
      }
      if (preferences.workingDays.length === 0) {
        setStepError("Choose at least one working day.");
        return;
      }
    }
    if (step === 2 && createInternship) {
      if (!company.trim() || !position.trim() || !startDate || !endDate) {
        setStepError("Add the company, position, and internship dates, or choose to skip for now.");
        return;
      }
      if (endDate < startDate) {
        setStepError("The internship end date cannot be before its start date.");
        return;
      }
      if (!objectives.trim()) {
        setStepError("Add at least one objective, or choose to skip the internship for now.");
        return;
      }
    }
    setStep((current) => Math.min(current + 1, steps.length - 1));
  }

  function goBack() {
    setStepError("");
    setStep((current) => Math.max(current - 1, 0));
  }

  async function finishSetup() {
    if (!user || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      const initialInternship: InternshipInput | undefined = createInternship
        ? {
          company,
          logoURL: "",
          position,
          department: "",
          location: "",
          type: "Internship",
          startDate,
          endDate,
          plannedEndDate: endDate,
          scheduledWeekdays: [...preferences.workingDays],
          workingHoursPerDay: 8,
          startTime: "09:00",
          endTime: "17:00",
          breakDurationMinutes: 0,
          timezone,
          workArrangement,
          supervisor: { name: "", position: "", department: "", email: "", phone: "" },
          universityCoordinator: { name: "", position: "", department: "", email: "", phone: "" },
          objectives,
          description: ""
        }
        : undefined;
      await completeOnboarding(await client.getFirestore(), user.uid, {
        displayName,
        timezone,
        notificationPreferences: preferences,
        initialInternship
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["profile", user.uid] }),
        queryClient.invalidateQueries({ queryKey: ["notification-preferences", user.uid] }),
        queryClient.invalidateQueries({ queryKey: ["internships", user.uid] })
      ]);
      await refreshProfile();
      navigate("/dashboard", { replace: true });
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : "Your setup could not be saved. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  if (setupQuery.isPending) {
    return (
      <main className="grid min-h-screen place-items-center bg-canvas px-5">
        <div className="w-full max-w-2xl">
          <div className="loading-skeleton h-64 rounded-2xl" role="status" aria-label="Loading your setup" />
        </div>
      </main>
    );
  }

  if (setupQuery.error) {
    return (
      <main className="grid min-h-screen place-items-center bg-canvas px-5">
        <section className="w-full max-w-lg rounded-2xl border border-rose-200 bg-white p-6" role="alert">
          <h1 className="font-display text-xl font-semibold text-navy">We couldn’t load your setup</h1>
          <p className="mt-2 text-sm text-slate-600">
            {setupQuery.error instanceof Error ? setupQuery.error.message : "Check your connection and try again."}
          </p>
          <button className="mt-4 min-h-10 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast" type="button" onClick={() => void setupQuery.refetch()}>
            Try again
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-canvas px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-6 flex items-center gap-3">
          <img className="size-10 rounded-xl" src="/internshipos-mark.svg" alt="" />
          <span className="font-display text-lg font-semibold tracking-tight text-navy">InternshipOS</span>
        </header>

        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-5 sm:px-8">
            <div className="flex items-center justify-between gap-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-800">Your first-time setup</p>
              <p className="text-xs font-medium text-slate-500">Step {step + 1} of {steps.length}</p>
            </div>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={step + 1}>
              <div className="h-full rounded-full bg-blue-700 transition-[width]" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
            </div>
            <ol className="mt-3 hidden grid-cols-4 gap-2 sm:grid" aria-label="Setup steps">
              {steps.map((label, index) => (
                <li className={`text-xs ${index === step ? "font-semibold text-blue-800" : index < step ? "text-slate-600" : "text-slate-400"}`} key={label}>
                  {label}
                </li>
              ))}
            </ol>
          </div>

          <div className="px-5 py-7 sm:px-8 sm:py-9">
            {step === 0 && <WelcomeStep />}
            {step === 1 && (
              <ProfileStep
                email={user?.email ?? ""}
                displayName={displayName}
                timezone={timezone}
                workingDays={preferences.workingDays}
                onDisplayNameChange={setDisplayName}
                onTimezoneChange={setTimezone}
                onWorkingDaysChange={(workingDays) => setPreferences((current) => ({ ...current, workingDays }))}
              />
            )}
            {step === 2 && (
              <InternshipStep
                createInternship={createInternship}
                company={company}
                position={position}
                startDate={startDate}
                endDate={endDate}
                objectives={objectives}
                workArrangement={workArrangement}
                onCreateChange={setCreateInternship}
                onCompanyChange={setCompany}
                onPositionChange={setPosition}
                onStartDateChange={setStartDate}
                onEndDateChange={setEndDate}
                onObjectivesChange={setObjectives}
                onWorkArrangementChange={setWorkArrangement}
              />
            )}
            {step === 3 && (
              <PreferencesStep
                preferences={preferences}
                emailDeliveryConfigured={emailDeliveryConfigured}
                onChange={setPreferences}
              />
            )}

            {stepError && <p className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{stepError}</p>}
            {saveError && <p className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{saveError}</p>}

            <div className="mt-8 flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row">
              <button
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:invisible"
                type="button"
                onClick={goBack}
                disabled={step === 0 || saving}
              >
                <ArrowLeft size={16} aria-hidden="true" /> Back
              </button>
              {step < steps.length - 1 ? (
                <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent-action px-5 text-sm font-semibold text-accent-contrast hover:bg-accent-action-hover" type="button" onClick={continueToNextStep}>
                  {step === 0 ? "Get started" : "Continue"} <ArrowRight size={16} aria-hidden="true" />
                </button>
              ) : (
                <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent-action px-5 text-sm font-semibold text-accent-contrast hover:bg-accent-action-hover disabled:cursor-wait disabled:opacity-60" type="button" onClick={() => void finishSetup()} disabled={saving}>
                  {saving ? "Saving your setup…" : "Finish setup"} {!saving && <Check size={16} aria-hidden="true" />}
                </button>
              )}
            </div>
          </div>
        </section>
        <p className="mt-4 text-center text-xs text-slate-500">You can update your profile, schedule, and preferences later in settings.</p>
      </div>
    </main>
  );
}

function WelcomeStep() {
  return (
    <div>
      <span className="grid size-12 place-items-center rounded-2xl bg-blue-50 text-blue-800"><Sparkles size={22} aria-hidden="true" /></span>
      <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight text-navy">Make your internship count.</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
        InternshipOS helps you keep your placement details, daily journal, tasks, attendance, and progress in one private workspace.
        Set up the essentials now; you can change them whenever you need.
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          ["01", "Plan your placement", "Keep dates, working days, and objectives together."],
          ["02", "Capture your work", "Record activities, reflections, tasks, and attendance."],
          ["03", "See your progress", "Use your own saved records to understand your week."]
        ].map(([number, title, description]) => (
          <article className="rounded-xl border border-slate-200 bg-slate-50/70 p-4" key={number}>
            <p className="text-xs font-bold tracking-widest text-blue-800">{number}</p>
            <h2 className="mt-2 text-sm font-semibold text-navy">{title}</h2>
            <p className="mt-1 text-xs leading-5 text-slate-600">{description}</p>
          </article>
        ))}
      </div>
      <p className="mt-5 text-xs leading-5 text-slate-500">No sample activity is added to your account. Your workspace starts with the information you choose to save.</p>
    </div>
  );
}

function ProfileStep({
  email, displayName, timezone, workingDays, onDisplayNameChange, onTimezoneChange, onWorkingDaysChange
}: {
  email: string;
  displayName: string;
  timezone: string;
  workingDays: number[];
  onDisplayNameChange: (value: string) => void;
  onTimezoneChange: (value: string) => void;
  onWorkingDaysChange: (value: number[]) => void;
}) {
  return (
    <div>
      <h1 className="font-display text-2xl font-semibold tracking-tight text-navy">Let’s set up your routine</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">These details help date your entries and schedule reminders in your local time.</p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <label className={fieldLabelClass}>
          Your name
          <input className={fieldClass} value={displayName} onChange={(event) => onDisplayNameChange(event.target.value)} maxLength={80} autoComplete="name" required />
        </label>
        <label className={fieldLabelClass}>
          Account email
          <input className={`${fieldClass} bg-slate-50 text-slate-500`} value={email} readOnly aria-readonly="true" />
        </label>
        <label className={`${fieldLabelClass} sm:col-span-2`}>
          Timezone
          <input className={fieldClass} value={timezone} onChange={(event) => onTimezoneChange(event.target.value)} maxLength={100} placeholder="Asia/Colombo" autoComplete="off" required />
          <span className="text-xs font-normal text-slate-500">Use an IANA timezone such as Asia/Colombo or America/New_York.</span>
        </label>
        <fieldset className="rounded-xl border border-slate-200 p-4 sm:col-span-2">
          <legend className="px-1 text-sm font-semibold text-slate-700">Your usual working days</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {weekdays.map((day) => (
              <label className="flex min-h-10 items-center gap-2 rounded-lg border border-slate-100 px-3 text-sm text-slate-700" key={day.value}>
                <input
                  className="size-4 accent-blue-700"
                  type="checkbox"
                  checked={workingDays.includes(day.value)}
                  onChange={(event) => onWorkingDaysChange(
                    event.target.checked
                      ? [...workingDays, day.value].sort((a, b) => a - b)
                      : workingDays.filter((value) => value !== day.value)
                  )}
                />
                {day.label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </div>
  );
}

function InternshipStep({
  createInternship, company, position, startDate, endDate, objectives, workArrangement,
  onCreateChange, onCompanyChange, onPositionChange, onStartDateChange, onEndDateChange,
  onObjectivesChange, onWorkArrangementChange
}: {
  createInternship: boolean;
  company: string;
  position: string;
  startDate: string;
  endDate: string;
  objectives: string;
  workArrangement: InternshipInput["workArrangement"];
  onCreateChange: (value: boolean) => void;
  onCompanyChange: (value: string) => void;
  onPositionChange: (value: string) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onObjectivesChange: (value: string) => void;
  onWorkArrangementChange: (value: InternshipInput["workArrangement"]) => void;
}) {
  return (
    <div>
      <span className="grid size-11 place-items-center rounded-xl bg-teal-50 text-teal-800"><BriefcaseBusiness size={20} aria-hidden="true" /></span>
      <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-navy">Start with your internship</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">Add a placement now, or skip it temporarily and come back from My Internship later.</p>
      <fieldset className="mt-5 grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">First internship choice</legend>
        <label className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${createInternship ? "border-blue-300 bg-blue-50/60" : "border-slate-200"}`}>
          <input className="mt-1 size-4 accent-blue-700" type="radio" name="internship-choice" checked={createInternship} onChange={() => onCreateChange(true)} />
          <span><span className="block text-sm font-semibold text-navy">Create my first internship</span><span className="mt-1 block text-xs leading-5 text-slate-600">Add your placement and one or more objectives.</span></span>
        </label>
        <label className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${!createInternship ? "border-blue-300 bg-blue-50/60" : "border-slate-200"}`}>
          <input className="mt-1 size-4 accent-blue-700" type="radio" name="internship-choice" checked={!createInternship} onChange={() => onCreateChange(false)} />
          <span><span className="block text-sm font-semibold text-navy">Skip for now</span><span className="mt-1 block text-xs leading-5 text-slate-600">You can create it any time from your workspace.</span></span>
        </label>
      </fieldset>
      {createInternship && (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className={fieldLabelClass}>Company<input className={fieldClass} value={company} onChange={(event) => onCompanyChange(event.target.value)} maxLength={120} required /></label>
          <label className={fieldLabelClass}>Position<input className={fieldClass} value={position} onChange={(event) => onPositionChange(event.target.value)} maxLength={120} required /></label>
          <label className={fieldLabelClass}>Start date<input className={fieldClass} type="date" value={startDate} onChange={(event) => onStartDateChange(event.target.value)} required /></label>
          <label className={fieldLabelClass}>Expected end date<input className={fieldClass} type="date" value={endDate} onChange={(event) => onEndDateChange(event.target.value)} required /></label>
          <label className={fieldLabelClass}>
            Work arrangement
            <select className={fieldClass} value={workArrangement} onChange={(event) => onWorkArrangementChange(event.target.value as InternshipInput["workArrangement"])}>
              <option value="onsite">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option>
            </select>
          </label>
          <p className="self-center text-xs leading-5 text-slate-500">Your usual working days will be used as this internship’s schedule. You can edit them later.</p>
          <label className={`${fieldLabelClass} sm:col-span-2`}>
            Initial objectives
            <textarea className="min-h-28 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" value={objectives} onChange={(event) => onObjectivesChange(event.target.value)} maxLength={3000} placeholder="What skills do you want to build? What would you like to contribute?" required />
          </label>
        </div>
      )}
    </div>
  );
}

function PreferencesStep({
  preferences, emailDeliveryConfigured, onChange
}: {
  preferences: NotificationPreferences;
  emailDeliveryConfigured: boolean;
  onChange: (value: NotificationPreferences | ((current: NotificationPreferences) => NotificationPreferences)) => void;
}) {
  return (
    <div>
      <h1 className="font-display text-2xl font-semibold tracking-tight text-navy">Choose how to stay informed</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">These are optional notification preferences. Account-security notices remain enabled.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <label className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-700">
          In-app notifications
          <input className="size-4 accent-blue-700" type="checkbox" checked={preferences.channels.inApp} onChange={(event) => onChange((current) => ({ ...current, channels: { ...current.channels, inApp: event.target.checked } }))} />
        </label>
        {emailDeliveryConfigured ? (
          <label className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-700">
            Email notifications
            <input className="size-4 accent-blue-700" type="checkbox" checked={preferences.channels.email} onChange={(event) => onChange((current) => ({ ...current, channels: { ...current.channels, email: event.target.checked } }))} />
          </label>
        ) : (
          <div className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-400" aria-disabled="true">
            Email notifications are not configured
          </div>
        )}
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-500">
        {emailDeliveryConfigured
          ? "Email delivery is enabled for this deployment. You can change these choices later in notification settings."
          : "Email delivery is not configured for this deployment. Browser push is also unavailable."}
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <article className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-navy"><ShieldCheck size={17} aria-hidden="true" /> Your privacy</div>
          <p className="mt-2 text-xs leading-5 text-slate-600">Your profile and internship records are private to your account. You can review your data, export it, or request account deletion from Privacy &amp; Data settings.</p>
          <Link className="mt-3 inline-flex text-xs font-semibold text-blue-800 underline underline-offset-4" to="/legal/privacy">Read the Privacy Policy document (draft)</Link>
        </article>
        <article className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-navy"><Cloud size={17} aria-hidden="true" /> Cloud synchronization</div>
          <p className="mt-2 text-xs leading-5 text-slate-600">Your saved workspace data is stored with your signed-in account in Firebase-backed cloud services, so it is available when you sign in on another device. An internet connection is needed to save changes.</p>
          <p className="mt-2 text-xs leading-5 text-slate-500">Review or export your data later from Settings → Privacy &amp; Data.</p>
        </article>
      </div>
    </div>
  );
}

function isValidTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value.trim() });
    return Boolean(value.trim());
  } catch {
    return false;
  }
}

function localDateToday(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
