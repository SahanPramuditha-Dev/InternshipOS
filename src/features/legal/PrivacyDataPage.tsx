import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Download, ShieldCheck, Trash2 } from "lucide-react";
import { getFirebaseClient } from "../../lib/firebase/client";
import { useAuth } from "../auth/AuthProvider";
import { reauthenticateForAccountDeletion, readableAuthError } from "../auth/authActions";
import { getUserProfile } from "../auth/profile";
import { downloadAccountExport, exportAccountData, requestAccountDeletion } from "../account/accountService";
import { listLegalAcceptances } from "./legalConsent";
import { legalDocuments } from "./legalDocuments";

export function PrivacyDataPage() {
  const { user, signOut } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [exportError, setExportError] = useState("");
  const [deletionError, setDeletionError] = useState("");
  const [deletionConfirmation, setDeletionConfirmation] = useState("");
  const [deletionPassword, setDeletionPassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  const privacyQuery = useQuery({
    queryKey: ["privacy-data", user?.uid],
    enabled: Boolean(user),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client || !user) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      const [profile, acceptances] = await Promise.all([
        getUserProfile(firestore, user.uid),
        listLegalAcceptances(firestore, user.uid)
      ]);
      return { profile, acceptances };
    }
  });

  async function exportData() {
    if (!user) return;
    setExportError("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      const firestore = await client.getFirestore();
      downloadAccountExport(await exportAccountData(firestore, user.uid));
    } catch (reason) {
      setExportError(reason instanceof Error ? reason.message : "Your account data could not be exported.");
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
      setDeletionError(readableAuthError(reason));
    } finally {
      setDeleting(false);
    }
  }

  const profile = privacyQuery.data?.profile;
  const acceptances = privacyQuery.data?.acceptances ?? [];

  return (
    <main className="privacy-data-page min-h-screen bg-canvas px-5 py-8 text-ink sm:px-8 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <Link className="text-sm font-semibold text-blue-700 hover:underline" to="/internships">Back to workspace</Link>
        <p className="mt-6 text-[11px] font-bold tracking-[0.16em] text-blue-800">ACCOUNT SETTINGS</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-navy">Privacy &amp; Data</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Review your account information, legal acknowledgements, export and deletion options.</p>

        {privacyQuery.isLoading ? (
          <p className="mt-8 rounded-xl border border-slate-200 bg-white p-5 text-sm" role="status">Loading your privacy information…</p>
        ) : privacyQuery.error ? (
          <p className="mt-8 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800" role="alert">
            {privacyQuery.error instanceof Error ? privacyQuery.error.message : "Your privacy information could not be loaded."}
          </p>
        ) : (
          <>
            <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="personal-information-heading">
              <h2 id="personal-information-heading" className="font-display text-lg font-semibold text-navy">Personal information</h2>
              <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                <div><dt className="font-medium text-slate-500">Name</dt><dd className="mt-1 text-slate-800">{profile?.displayName}</dd></div>
                <div><dt className="font-medium text-slate-500">Email</dt><dd className="mt-1 text-slate-800">{profile?.email}</dd></div>
                <div><dt className="font-medium text-slate-500">Timezone</dt><dd className="mt-1 text-slate-800">{profile?.timezone}</dd></div>
              </dl>
            </section>

            <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="legal-history-heading">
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

            <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="privacy-controls-heading">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-1 shrink-0 text-teal-700" size={19} aria-hidden="true" />
                <div>
                  <h2 id="privacy-controls-heading" className="font-display text-lg font-semibold text-navy">Privacy controls</h2>
                  <p className="mt-2 text-sm leading-6 text-slate-600">No AI provider or application-managed offline cache is currently integrated in the inspected source. Notification choices are available in <Link className="font-semibold text-blue-700 underline" to="/settings/notifications">notification preferences</Link>.</p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">Theme preference is stored in this browser. Sign-in persistence can be changed with Remember me on the login page.</p>
                </div>
              </div>
            </section>

            <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="export-heading">
              <h2 id="export-heading" className="font-display text-lg font-semibold text-navy">Export your information</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">Download a JSON copy of your profile, internship records, activity, journal, tasks, attendance, notifications and accepted legal versions.</p>
              <button className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50" type="button" onClick={() => void exportData()}>
                <Download size={16} aria-hidden="true" /> Export account data
              </button>
              {exportError && <p className="mt-3 text-sm text-rose-800" role="alert">{exportError}</p>}
            </section>

            <section className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-5 sm:p-7" aria-labelledby="deletion-heading">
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
          </>
        )}
      </div>
    </main>
  );
}
