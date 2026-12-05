import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Download, ShieldCheck, Trash2 } from "lucide-react";
import { getFirebaseClient } from "../../lib/firebase/client";
import { useAuth } from "../auth/AuthProvider";
import { reauthenticateForAccountDeletion, readableAuthError } from "../auth/authActions";
import { getUserProfile } from "../auth/profile";
import {
  accountActionError,
  accountExportSections,
  defaultAccountExportSections,
  downloadAccountCsvExport,
  downloadAccountExport,
  exportAccountData,
  requestAccountDataReset,
  requestAccountDeletion,
  requestInternshipDataDeletion,
  type AccountExportSection
} from "../account/accountService";
import { listInternships } from "../internship/internshipService";
import { listLegalAcceptances } from "./legalConsent";
import { legalDocuments } from "./legalDocuments";
import { NotificationPageLayout } from "../notifications/NotificationPageLayout";

export function PrivacyDataPage() {
  const { user, signOut } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [exportError, setExportError] = useState("");
  const [deletionError, setDeletionError] = useState("");
  const [deletionConfirmation, setDeletionConfirmation] = useState("");
  const [deletionPassword, setDeletionPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [exportFormat, setExportFormat] = useState<"json" | "csv">("json");
  const [selectedExportSections, setSelectedExportSections] = useState<AccountExportSection[]>(
    defaultAccountExportSections
  );
  const [resetConfirmation, setResetConfirmation] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetError, setResetError] = useState("");
  const [resetting, setResetting] = useState(false);
  const [selectedInternshipId, setSelectedInternshipId] = useState("");
  const [internshipDeletionConfirmation, setInternshipDeletionConfirmation] = useState("");
  const [internshipDeletionPassword, setInternshipDeletionPassword] = useState("");
  const [internshipDeletionError, setInternshipDeletionError] = useState("");
  const [deletingInternship, setDeletingInternship] = useState(false);

  const privacyQuery = useQuery({
    queryKey: ["privacy-data", user?.uid],
    enabled: Boolean(user),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      const [profile, acceptances, internships] = await Promise.all([
        getUserProfile(firestore, user.uid),
        listLegalAcceptances(firestore, user.uid),
        listInternships(firestore, user.uid)
      ]);
      return { profile, acceptances, internships: internships.items };
    }
  });

  async function exportData() {
    if (!user) return;
    setExportError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      const firestore = await client.getFirestore();
      const data = await exportAccountData(firestore, user.uid, selectedExportSections);
      if (exportFormat === "csv") downloadAccountCsvExport(data);
      else downloadAccountExport(data);
    } catch (reason) {
      setExportError(reason instanceof Error ? reason.message : "Your account data could not be exported.");
    }
  }

  function toggleExportSection(section: AccountExportSection, included: boolean) {
    setSelectedExportSections((current) => included
      ? [...new Set([...current, section])]
      : current.filter((value) => value !== section));
  }

  async function resetWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    if (resetConfirmation !== "RESET DATA") {
      setResetError("Type RESET DATA exactly to confirm workspace reset.");
      return;
    }

    setResetting(true);
    setResetError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      await reauthenticateForAccountDeletion(client.auth, resetPassword);
      await requestAccountDataReset(await client.getFunctions());
      queryClient.clear();
      navigate("/internships", { replace: true });
    } catch (reason) {
      const code = typeof reason === "object" && reason !== null && "code" in reason
        ? String(reason.code)
        : "";
      setResetError(code.startsWith("auth/")
        ? readableAuthError(reason)
        : accountActionError(reason, "Workspace reset"));
    } finally {
      setResetPassword("");
      setResetting(false);
    }
  }

  async function deleteInternship(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    if (!selectedInternshipId) {
      setInternshipDeletionError("Choose an internship to delete.");
      return;
    }
    if (internshipDeletionConfirmation !== "DELETE INTERNSHIP") {
      setInternshipDeletionError("Type DELETE INTERNSHIP exactly to confirm.");
      return;
    }

    setDeletingInternship(true);
    setInternshipDeletionError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      await reauthenticateForAccountDeletion(client.auth, internshipDeletionPassword);
      await requestInternshipDataDeletion(await client.getFunctions(), selectedInternshipId);
      await queryClient.invalidateQueries();
      setSelectedInternshipId("");
      setInternshipDeletionConfirmation("");
    } catch (reason) {
      const code = typeof reason === "object" && reason !== null && "code" in reason
        ? String(reason.code)
        : "";
      setInternshipDeletionError(code.startsWith("auth/")
        ? readableAuthError(reason)
        : accountActionError(reason, "Internship deletion"));
    } finally {
      setInternshipDeletionPassword("");
      setDeletingInternship(false);
    }
  }

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    if (deletionConfirmation !== "DELETE") {
      setDeletionError("Type DELETE exactly to confirm account removal.");
      return;
    }

    setDeleting(true);
    setDeletionError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      await reauthenticateForAccountDeletion(client.auth, deletionPassword);
      await requestAccountDeletion(await client.getFunctions());
      queryClient.clear();
      await signOut();
      navigate("/", { replace: true });
    } catch (reason) {
      const code = typeof reason === "object" && reason !== null && "code" in reason
        ? String(reason.code)
        : "";
      setDeletionError(code.startsWith("auth/")
        ? readableAuthError(reason)
        : accountActionError(reason, "Account deletion"));
    } finally {
      setDeletionPassword("");
      setDeleting(false);
    }
  }

  const profile = privacyQuery.data?.profile;
  const acceptances = privacyQuery.data?.acceptances ?? [];

  return (
    <NotificationPageLayout title="Privacy & Data" area="account" contentWidth="wide">
      <div className="privacy-data-page">
        <p className="page-description mt-2">Review your account information, accepted policies, and the data you can export or remove.</p>
        <nav className="privacy-data-page__jump" aria-label="Privacy and data sections">
          <a href="#personal-information-heading">Your information</a>
          <a href="#export-heading">Export data</a>
          <a href="#reset-heading">Reset workspace</a>
          <a href="#internship-deletion-heading">Delete an internship</a>
          <a href="#deletion-heading">Delete account</a>
        </nav>

        {privacyQuery.isLoading ? (
          <p className="mt-8 rounded-xl border border-slate-200 bg-white p-5 text-sm" role="status">Loading your privacy information…</p>
        ) : privacyQuery.error ? (
          <p className="mt-8 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800" role="alert">
            {privacyQuery.error instanceof Error ? privacyQuery.error.message : "Your privacy information could not be loaded."}
          </p>
        ) : (
          <>
            <div className="privacy-data-page__overview-grid">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="personal-information-heading">
              <h2 id="personal-information-heading" className="font-display text-lg font-semibold text-navy">Personal information</h2>
              <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                <div><dt className="font-medium text-slate-500">Name</dt><dd className="mt-1 text-slate-800">{profile?.displayName}</dd></div>
                <div><dt className="font-medium text-slate-500">Email</dt><dd className="mt-1 text-slate-800">{profile?.email}</dd></div>
                <div><dt className="font-medium text-slate-500">Timezone</dt><dd className="mt-1 text-slate-800">{profile?.timezone}</dd></div>
              </dl>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="legal-history-heading">
              <h2 id="legal-history-heading" className="font-display text-lg font-semibold text-navy">Accepted legal versions</h2>
              {acceptances.length ? (
                <ul className="mt-4 grid gap-3">
                  {acceptances.map((acceptance) => {
                    const legalDocument = legalDocuments[acceptance.documentId];
                    return (
                      <li className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-sm" key={`${acceptance.documentId}-${acceptance.documentVersion}`}>
                        <Link className="font-medium text-blue-700 hover:underline" to={`/legal/${acceptance.documentId}/${acceptance.documentVersion}`}>
                          {legalDocument?.title ?? acceptance.documentId} · v{acceptance.documentVersion}
                        </Link>
                        <time className="text-xs text-slate-500" dateTime={acceptance.acceptedAt.toDate().toISOString()}>
                          {acceptance.acceptedAt.toDate().toLocaleString()}
                        </time>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-slate-600">No legal acceptance records are available for this account.</p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="privacy-controls-heading">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-1 shrink-0 text-slate-700" size={19} aria-hidden="true" />
                <div>
                  <h2 id="privacy-controls-heading" className="font-display text-lg font-semibold text-navy">Privacy controls</h2>
                  <p className="mt-2 text-sm leading-6 text-slate-600">No AI provider or application-managed offline cache is currently integrated in the inspected source. Notification choices are available in <Link className="font-semibold text-blue-700 underline" to="/settings/notifications">notification preferences</Link>.</p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">Theme preference is stored in this browser. Sign-in persistence can be changed with Remember me on the login page.</p>
                </div>
              </div>
            </section>

            </div>

            <section className="privacy-data-page__export rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="export-heading">
              <h2 id="export-heading" className="font-display text-lg font-semibold text-navy">Export your information</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">Choose a format and the sections to include. Internship records are included as context whenever internship data is selected.</p>
              <label className="mt-4 grid max-w-xs gap-1 text-sm font-medium text-slate-700">
                Export format
                <select
                  className="min-h-10 rounded-lg border border-slate-300 bg-white px-3"
                  value={exportFormat}
                  onChange={(event) => setExportFormat(event.target.value === "csv" ? "csv" : "json")}
                >
                  <option value="json">JSON</option>
                  <option value="csv">CSV (one field per row)</option>
                </select>
              </label>
              <fieldset className="privacy-data-page__export-options mt-4 grid gap-2" aria-label="Export data sections">
                {accountExportSections.map((section) => (
                  <label className="flex items-start gap-2 text-sm text-slate-700" key={section.id}>
                    <input
                      type="checkbox"
                      checked={selectedExportSections.includes(section.id)}
                      onChange={(event) => toggleExportSection(section.id, event.target.checked)}
                    />
                    <span>{section.label}</span>
                  </label>
                ))}
              </fieldset>
              {selectedExportSections.length === 0 && (
                <p className="mt-3 text-sm text-rose-800" role="status">Select at least one section to export.</p>
              )}
              <button
                className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                type="button"
                onClick={() => void exportData()}
                disabled={!selectedExportSections.length}
              >
                <Download size={16} aria-hidden="true" /> Export account data
              </button>
              {exportError && <p className="mt-3 text-sm text-rose-800" role="alert">{exportError}</p>}
            </section>

            <div className="privacy-data-page__danger-zone" aria-labelledby="data-actions-heading">
              <div className="privacy-data-page__danger-intro"><p>DATA &amp; ACCOUNT</p><h2 id="data-actions-heading">Manage or remove your data</h2><span>These actions can permanently remove records. Review what each one affects before continuing.</span></div>
            <section className="privacy-data-page__reset rounded-2xl border border-amber-300 bg-amber-50 p-5 sm:p-7" aria-labelledby="reset-heading">
              <h2 id="reset-heading" className="font-display text-lg font-semibold text-amber-950">Reset workspace data</h2>
              <p className="mt-2 text-sm leading-6 text-amber-950">
                Permanently remove all internships and their records, notifications, notification preferences, and uploaded internship files.
                Your Firebase sign-in, profile, appearance preference, and accepted legal records will remain.
              </p>
              <form className="mt-4 grid max-w-md gap-3" onSubmit={(event) => void resetWorkspace(event)}>
                {user?.providerData.some((provider) => provider.providerId === "password") && (
                  <label className="grid gap-1 text-sm font-medium text-amber-950">
                    Current password
                    <input
                      className="min-h-10 rounded-lg border border-amber-300 bg-white px-3 font-normal"
                      type="password"
                      autoComplete="current-password"
                      value={resetPassword}
                      onChange={(event) => setResetPassword(event.target.value)}
                      required
                    />
                  </label>
                )}
                <label className="grid gap-1 text-sm font-medium text-amber-950">
                  Type RESET DATA to confirm
                  <input
                    className="min-h-10 rounded-lg border border-amber-300 bg-white px-3 font-normal"
                    value={resetConfirmation}
                    onChange={(event) => setResetConfirmation(event.target.value)}
                    autoComplete="off"
                    required
                  />
                </label>
                {resetError && <p className="text-sm text-rose-800" role="alert">{resetError}</p>}
                <button
                  className="min-h-10 rounded-lg bg-amber-800 px-3 text-sm font-semibold text-white disabled:opacity-60"
                  type="submit"
                  disabled={resetting || resetConfirmation !== "RESET DATA"}
                >
                  {resetting ? "Resetting workspace…" : "Reset workspace data"}
                </button>
              </form>
            </section>

            <section className="privacy-data-page__delete-internship rounded-2xl border border-rose-200 bg-rose-50 p-5 sm:p-7" aria-labelledby="internship-deletion-heading">
              <h2 id="internship-deletion-heading" className="font-display text-lg font-semibold text-rose-900">Delete one internship and its data</h2>
              <p className="mt-2 text-sm leading-6 text-rose-900">
                This removes the selected internship and its nested records and evidence files. Your profile and other internships are retained.
              </p>
              <form className="mt-4 grid max-w-md gap-3" onSubmit={(event) => void deleteInternship(event)}>
                <label className="grid gap-1 text-sm font-medium text-rose-900">
                  Internship
                  <select
                    className="min-h-10 rounded-lg border border-rose-300 bg-white px-3 font-normal"
                    value={selectedInternshipId}
                    onChange={(event) => setSelectedInternshipId(event.target.value)}
                    required
                  >
                    <option value="">Choose an internship</option>
                    {(privacyQuery.data?.internships ?? []).map((internship) => (
                      <option key={internship.id} value={internship.id}>
                        {internship.position} · {internship.company} ({internship.status})
                      </option>
                    ))}
                  </select>
                </label>
                {user?.providerData.some((provider) => provider.providerId === "password") && (
                  <label className="grid gap-1 text-sm font-medium text-rose-900">
                    Current password
                    <input
                      className="min-h-10 rounded-lg border border-rose-300 bg-white px-3 font-normal"
                      type="password"
                      autoComplete="current-password"
                      value={internshipDeletionPassword}
                      onChange={(event) => setInternshipDeletionPassword(event.target.value)}
                      required
                    />
                  </label>
                )}
                <label className="grid gap-1 text-sm font-medium text-rose-900">
                  Type DELETE INTERNSHIP to confirm
                  <input
                    className="min-h-10 rounded-lg border border-rose-300 bg-white px-3 font-normal"
                    value={internshipDeletionConfirmation}
                    onChange={(event) => setInternshipDeletionConfirmation(event.target.value)}
                    autoComplete="off"
                    required
                  />
                </label>
                {internshipDeletionError && <p className="text-sm text-rose-800" role="alert">{internshipDeletionError}</p>}
                <button
                  className="min-h-10 rounded-lg bg-rose-800 px-3 text-sm font-semibold text-white disabled:opacity-60"
                  type="submit"
                  disabled={deletingInternship || internshipDeletionConfirmation !== "DELETE INTERNSHIP" || !selectedInternshipId}
                >
                  {deletingInternship ? "Deleting internship…" : "Delete internship data"}
                </button>
              </form>
            </section>

            <section className="privacy-data-page__delete-account rounded-2xl border border-rose-200 bg-rose-50 p-5 sm:p-7" aria-labelledby="deletion-heading">
              <div className="flex items-start gap-3">
                <Trash2 className="mt-1 shrink-0 text-rose-700" size={19} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <h2 id="deletion-heading" className="font-display text-lg font-semibold text-rose-900">Delete account</h2>
                  <p className="mt-2 text-sm leading-6 text-rose-900">Deletion requires recent authentication and permanently removes the account's Firestore records and Firebase Authentication user. Provider logs and backups are subject to deployment retention settings.</p>
                  <form className="mt-4 grid gap-3 sm:max-w-md" onSubmit={(event) => void deleteAccount(event)}>
                    <label className="grid gap-1 text-sm font-medium text-rose-900">
                      Type DELETE to confirm
                      <input className="min-h-10 rounded-lg border border-rose-300 bg-white px-3 font-normal" required value={deletionConfirmation} onChange={(event) => setDeletionConfirmation(event.target.value)} />
                    </label>
                    {user?.providerData.some((provider) => provider.providerId === "password") && (
                      <label className="grid gap-1 text-sm font-medium text-rose-900">
                        Current password
                        <input className="min-h-10 rounded-lg border border-rose-300 bg-white px-3 font-normal" type="password" autoComplete="current-password" value={deletionPassword} onChange={(event) => setDeletionPassword(event.target.value)} />
                      </label>
                    )}
                    <button className="min-h-10 rounded-lg bg-rose-800 px-3 text-sm font-semibold text-white disabled:opacity-60" type="submit" disabled={deleting}>
                      {deleting ? "Deleting account…" : "Delete account permanently"}
                    </button>
                    {deletionError && <p className="text-sm text-rose-900" role="alert">{deletionError}</p>}
                  </form>
                </div>
              </div>
            </section>
            </div>
          </>
        )}
      </div>
    </NotificationPageLayout>
  );
}
