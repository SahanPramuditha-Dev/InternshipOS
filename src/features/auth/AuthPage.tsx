import { useState, type FormEvent } from "react";
import { ArrowRight, BookOpenText, CheckCircle2, ClipboardList, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { getFirebaseClient } from "../../lib/firebase/client";
import { ThemeControl } from "../../app/theme/ThemeControl";
import { recordRequiredLegalAcceptance } from "../legal/legalConsent";
import { legalDocuments, requiredRegistrationDocuments } from "../legal/legalDocuments";
import { assessPasswordStrength } from "./passwordStrength";
import {
  loginWithEmail,
  loginWithGoogle,
  readableAuthError,
  registerWithEmail,
  resendVerification,
  sendPasswordReset
} from "./authActions";
import { useAuth } from "./AuthProvider";

type FormMode = "login" | "register" | "reset";

export function AuthPage() {
  const { status, user, error: sessionError, refreshVerification, signOut } = useAuth();
  const [mode, setMode] = useState<FormMode>("login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberSession, setRememberSession] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acknowledgedPrivacy, setAcknowledgedPrivacy] = useState(false);
  const [legalAcceptancePending, setLegalAcceptancePending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (mode === "register" && !name.trim()) {
      setError("Enter your name.");
      return;
    }
    if (mode === "register" && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (mode === "register" && (!acceptedTerms || !acknowledgedPrivacy)) {
      setError("Accept the Terms of Service and acknowledge the Privacy Policy to create an account.");
      return;
    }
    setBusy(true);
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured for this application.");
      if (mode === "register") {
        const firestore = await client.getFirestore();
        try {
          await registerWithEmail(client.auth, firestore, name, email, password);
        } catch (reason) {
          if (client.auth.currentUser && !client.auth.currentUser.emailVerified) {
            setLegalAcceptancePending(true);
          }
          throw reason;
        }
        setNotice("Account created. Check your inbox for the verification link, then return here to continue.");
      } else if (mode === "reset") {
        await sendPasswordReset(client.auth, email);
        setNotice("If an account exists for that address, a password reset email has been sent.");
      } else {
        await loginWithEmail(client.auth, email, password, rememberSession);
      }
    } catch (reason) {
      setError(readableAuthError(reason));
    } finally {
      setBusy(false);
    }
  }

  async function googleSignIn() {
    setError("");
    if (mode === "register" && (!acceptedTerms || !acknowledgedPrivacy)) {
      setError("Accept the Terms of Service and acknowledge the Privacy Policy before continuing with Google.");
      return;
    }
    setBusy(true);
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured for this application.");
      const credential = await loginWithGoogle(client.auth, rememberSession);
      if (mode === "register") {
        const firestore = await client.getFirestore();
        await recordRequiredLegalAcceptance(firestore, credential.user.uid);
      }
    } catch (reason) {
      setError(readableAuthError(reason));
    } finally {
      setBusy(false);
    }
  }

  async function sendVerification() {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured for this application.");
      await resendVerification(client.auth);
      setNotice("A new verification email has been sent.");
    } catch (reason) {
      setError(readableAuthError(reason));
    } finally {
      setBusy(false);
    }
  }

  async function verifyAndContinue() {
    setError("");
    setBusy(true);
    try {
      await refreshVerification();
    } catch (reason) {
      setError(readableAuthError(reason));
    } finally {
      setBusy(false);
    }
  }

  async function retryLegalAcceptance() {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const client = await getFirebaseClient();
      const currentUser = client?.auth.currentUser;
      if (!client || !currentUser) throw new Error("Sign in again before saving your legal acceptance.");
      const firestore = await client.getFirestore();
      await recordRequiredLegalAcceptance(firestore, currentUser.uid);
      setLegalAcceptancePending(false);
      setNotice("Your Terms and Privacy Policy acknowledgement has been saved.");
    } catch (reason) {
      setError(readableAuthError(reason));
    } finally {
      setBusy(false);
    }
  }

  async function acceptUpdatedLegalDocuments() {
    setError("");
    setNotice("");
    if (!acceptedTerms || !acknowledgedPrivacy) {
      setError("Accept the Terms of Service and acknowledge the Privacy Policy to continue.");
      return;
    }

    setBusy(true);
    try {
      const client = await getFirebaseClient();
      const currentUser = client?.auth.currentUser;
      if (!client || !currentUser) throw new Error("Sign in again before accepting updated legal documents.");
      const firestore = await client.getFirestore();
      await recordRequiredLegalAcceptance(firestore, currentUser.uid);
      await refreshVerification();
    } catch (reason) {
      setError(readableAuthError(reason));
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    setError("");
    try {
      await signOut();
    } catch (reason) {
      setError(readableAuthError(reason));
    }
  }

  const title = mode === "register" ? "Create your private workspace"
    : mode === "reset" ? "Reset your password"
      : "Welcome back";
  const passwordStrength = assessPasswordStrength(password);

  function changeMode(nextMode: FormMode) {
    setMode(nextMode);
    setError("");
    setNotice("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    setConfirmPassword("");
  }

  return (
    <div className={`auth-page auth-shell min-h-screen bg-canvas text-ink ${mode === "register" ? "auth-page--register" : ""}`}>
      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-8 lg:px-12">
        <a className="flex items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600" href="/" aria-label="InternshipOS home">
          <img className="size-10 rounded-xl" src="/internshipos-mark.svg" alt="" aria-hidden="true" />
          <span className="font-display text-lg font-bold tracking-tight">Internship<span className="font-medium text-slate-500">OS</span></span>
        </a>
        <div className="flex items-center">
          <ThemeControl />
        </div>
      </header>

      <main className={`relative mx-auto grid w-full max-w-7xl gap-7 px-5 pb-12 pt-7 sm:px-8 sm:pt-10 lg:min-h-[calc(100svh-8rem)] lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-20 lg:px-12 lg:py-12 ${mode === "register" ? "auth-main--register" : ""}`}>
        <section className="auth-hero py-2" aria-labelledby="page-title">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white/80 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-blue-800 shadow-sm backdrop-blur">
            <ShieldCheck size={14} aria-hidden="true" />
            MADE FOR YOUR INTERNSHIP
          </div>
          <h1 id="page-title" className="max-w-2xl font-display text-4xl font-semibold leading-[1.08] tracking-[-0.05em] text-navy sm:text-5xl lg:text-[3.5rem]">
            Your work matters. Make room to <span className="text-blue-700">notice it.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
            Keep your internship details, daily work, and learning in one calm, personal workspace.
          </p>
          <figure className="workspace-journey" role="img" aria-label="Internship journey: do the work, keep learning, and reflect">
            <figcaption className="workspace-journey__eyebrow">YOUR INTERNSHIP, ALL IN ONE PLACE</figcaption>
            <div className="workspace-journey__steps">
              <div className="workspace-journey__step">
                <span className="workspace-journey__icon"><ClipboardList size={24} aria-hidden="true" /></span>
                <span>Do the work</span>
              </div>
              <div className="workspace-journey__step">
                <span className="workspace-journey__icon"><BookOpenText size={24} aria-hidden="true" /></span>
                <span>Keep learning</span>
              </div>
              <div className="workspace-journey__step">
                <span className="workspace-journey__icon"><CheckCircle2 size={24} aria-hidden="true" /></span>
                <span>Reflect</span>
              </div>
            </div>
          </figure>
        </section>

        <section className={`auth-card rounded-3xl border border-slate-200 bg-white shadow-[0_30px_90px_-48px_rgba(27,43,65,0.36)] ${mode === "register" ? "auth-card--register p-5 sm:p-6 lg:p-7" : "p-6 sm:p-8 lg:p-9"}`} aria-labelledby="auth-title">
          {status === "loading" ? (
            <div className="py-12 text-center" role="status">Checking your sign-in session…</div>
          ) : status === "unconfigured" ? (
            <div role="status" className="py-3">
              <p className="text-[10px] font-bold tracking-[0.16em] text-slate-500">SETUP REQUIRED</p>
              <h2 id="auth-title" className="mt-2 font-display text-xl font-semibold text-navy">Connect Firebase to continue</h2>
              <p className="mt-3 text-sm leading-6 text-slate-600">Add your Firebase Web App settings to <code>.env.local</code>, then restart the development server. Never place service-account credentials in browser code.</p>
              <a className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-900" href="https://firebase.google.com/docs/web/setup" target="_blank" rel="noreferrer">
                Firebase setup guide <ArrowRight size={15} aria-hidden="true" />
              </a>
            </div>
          ) : status === "unverified" ? (
            <div>
              <p className="text-[10px] font-bold tracking-[0.16em] text-slate-500">EMAIL VERIFICATION</p>
              <h2 id="auth-title" className="mt-2 font-display text-xl font-semibold text-navy">Verify your email to continue</h2>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                We sent a verification link to <strong className="font-semibold text-slate-800">{user?.email}</strong>. Verify it, then return and check again.
              </p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <button className="min-h-11 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast hover:bg-accent-action-hover disabled:opacity-60" type="button" onClick={() => void verifyAndContinue()} disabled={busy}>
                  I verified my email
                </button>
                <button className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="button" onClick={() => void sendVerification()} disabled={busy}>
                  Resend verification
                </button>
              </div>
              {error && <p className="mt-4 text-sm text-rose-800" role="alert">{error}</p>}
              {notice && <p className="mt-3 text-sm text-teal-900" role="status">{notice}</p>}
              {legalAcceptancePending && (
                <button className="mt-4 min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 disabled:opacity-60" type="button" onClick={() => void retryLegalAcceptance()} disabled={busy}>
                  Retry saving legal acceptance
                </button>
              )}
              <button className="mt-5 text-sm font-medium text-slate-500 underline underline-offset-4 hover:text-slate-800" type="button" onClick={() => void handleSignOut()}>
                Sign out
              </button>
            </div>
          ) : status === "needsLegalAcceptance" ? (
            <div>
              <p className="text-[10px] font-bold tracking-[0.16em] text-slate-500">UPDATED LEGAL DOCUMENTS</p>
              <h2 id="auth-title" className="mt-2 font-display text-xl font-semibold text-navy">Review and accept the current documents</h2>
              <p className="mt-3 text-sm leading-6 text-slate-600">The Terms of Service or Privacy Policy version has changed. Review the current documents before opening your workspace.</p>
              <LegalConsentFields
                acceptedTerms={acceptedTerms}
                acknowledgedPrivacy={acknowledgedPrivacy}
                onTermsChange={setAcceptedTerms}
                onPrivacyChange={setAcknowledgedPrivacy}
                className="mt-5"
              />
              {error && <p className="mt-4 text-sm text-rose-800" role="alert">{error}</p>}
              <button className="mt-5 min-h-11 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast disabled:opacity-60" type="button" onClick={() => void acceptUpdatedLegalDocuments()} disabled={busy}>
                {busy ? "Saving acceptance…" : "Accept and continue"}
              </button>
            </div>
          ) : status === "error" ? (
            <div role="alert">
              <p className="text-[10px] font-bold tracking-[0.16em] text-rose-700">SIGN-IN ERROR</p>
              <h2 id="auth-title" className="mt-2 font-display text-xl font-semibold text-navy">Your workspace could not be opened</h2>
              <p className="mt-3 text-sm leading-6 text-slate-600">{sessionError}</p>
              {error && <p className="mt-3 text-sm text-rose-800" role="alert">{error}</p>}
              <button className="mt-5 min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold" type="button" onClick={() => void handleSignOut()}>
                Sign out and try again
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold tracking-[0.16em] text-slate-500">{mode === "register" ? "GET STARTED" : mode === "reset" ? "ACCOUNT RECOVERY" : "YOUR WORKSPACE"}</p>
                  <h2 id="auth-title" className="mt-2 font-display text-xl font-semibold tracking-tight text-navy">{title}</h2>
                </div>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-800">
                  <Mail size={18} aria-hidden="true" />
                </span>
              </div>
              {mode !== "reset" && (
                <button className={`flex min-h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 ${mode === "register" ? "mt-3" : "mt-5"}`} type="button" onClick={() => void googleSignIn()} disabled={busy}>
                  <img className="size-5 shrink-0" src="/google-g.svg" alt="" aria-hidden="true" />
                  <span>Continue with Google</span>
                </button>
              )}
              {mode !== "reset" && <div className={`flex items-center gap-3 text-xs text-slate-400 ${mode === "register" ? "my-3" : "my-5"}`}><span className="h-px flex-1 bg-slate-200" />or use email<span className="h-px flex-1 bg-slate-200" /></div>}

              <form className={`grid ${mode === "register" ? "gap-3" : "gap-4"}`} onSubmit={(event) => void submit(event)}>
                {mode === "register" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="grid gap-1 text-sm font-medium text-slate-700">
                      Name
                      <input className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" autoComplete="name" maxLength={80} required value={name} onChange={(event) => setName(event.target.value)} />
                    </label>
                    <label className="grid gap-1 text-sm font-medium text-slate-700">
                      Email
                      <input className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
                    </label>
                  </div>
                ) : (
                  <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                    Email
                    <input className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
                  </label>
                )}
                {mode !== "reset" && (
                  <div className="grid gap-1">
                    <label className="text-sm font-medium text-slate-700" htmlFor="auth-password">Password</label>
                    <div className="relative">
                      <input
                        id="auth-password"
                        className="min-h-11 w-full rounded-lg border border-slate-300 px-3 pr-16 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                        type={showPassword ? "text" : "password"}
                        autoComplete={mode === "register" ? "new-password" : "current-password"}
                        minLength={6}
                        required
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                      />
                      <button
                        className="absolute inset-y-0 right-0 inline-flex items-center gap-1.5 rounded-r-lg px-3 text-xs font-medium text-slate-600 hover:text-navy focus-visible:outline-2 focus-visible:outline-blue-600"
                        type="button"
                        aria-label={`${showPassword ? "Hide" : "Show"} password`}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword((visible) => !visible)}
                      >
                        {showPassword ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                        {showPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                    {mode === "register" && (
                      <>
                        <div className="mt-1 flex gap-1" role="meter" aria-label="Password strength" aria-valuemin={0} aria-valuemax={4} aria-valuenow={passwordStrength.score} aria-valuetext={passwordStrength.label}>
                          {[1, 2, 3, 4].map((segment) => (
                            <span
                              key={segment}
                              className={`h-1 flex-1 rounded-full transition-colors ${
                                segment <= passwordStrength.score ? passwordStrength.colorClass : "bg-slate-200"
                              }`}
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                        <p className="text-xs text-slate-500">
                          Strength: <span className="font-medium text-slate-700">{passwordStrength.label}</span>. Use 6+ characters; longer is safer.
                        </p>
                      </>
                    )}
                  </div>
                )}
                {mode === "login" && (
                  <label className="flex w-fit items-center gap-2 text-sm text-slate-600">
                    <input
                      className="size-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                      type="checkbox"
                      checked={rememberSession}
                      onChange={(event) => setRememberSession(event.target.checked)}
                    />
                    Remember me on this device
                  </label>
                )}
                {mode === "register" && (
                  <div className="grid gap-1">
                    <label className="text-sm font-medium text-slate-700" htmlFor="auth-confirm-password">Confirm password</label>
                    <div className="relative">
                      <input
                        id="auth-confirm-password"
                        className="min-h-11 w-full rounded-lg border border-slate-300 px-3 pr-16 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                        type={showConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        minLength={6}
                        required
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                        aria-describedby={confirmPassword ? "password-match" : undefined}
                      />
                      <button
                        className="absolute inset-y-0 right-0 inline-flex items-center gap-1.5 rounded-r-lg px-3 text-xs font-medium text-slate-600 hover:text-navy focus-visible:outline-2 focus-visible:outline-blue-600"
                        type="button"
                        aria-label={`${showConfirmPassword ? "Hide" : "Show"} confirmation password`}
                        aria-pressed={showConfirmPassword}
                        onClick={() => setShowConfirmPassword((visible) => !visible)}
                      >
                        {showConfirmPassword ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                        {showConfirmPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                    {confirmPassword && (
                      <p id="password-match" className={`text-xs font-medium ${password === confirmPassword ? "text-teal-800" : "text-rose-800"}`}>
                        {password === confirmPassword ? "Passwords match." : "Passwords do not match."}
                      </p>
                    )}
                  </div>
                )}
                {mode === "register" && (
                  <LegalConsentFields
                    acceptedTerms={acceptedTerms}
                    acknowledgedPrivacy={acknowledgedPrivacy}
                    onTermsChange={setAcceptedTerms}
                    onPrivacyChange={setAcknowledgedPrivacy}
                  />
                )}
                {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{error}</p>}
                {notice && <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-900" role="status">{notice}</p>}
                <button className="mt-1 min-h-11 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-action-hover disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={busy}>
                  {busy ? "Please wait…" : mode === "register" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"}
                </button>
              </form>

              <div className={`flex flex-wrap items-center justify-between gap-3 text-sm ${mode === "register" ? "mt-3" : "mt-5"}`}>
                {mode === "login" ? (
                  <>
                    <button className="font-medium text-blue-700 hover:text-blue-900" type="button" onClick={() => changeMode("register")}>Create an account</button>
                    <button className="text-slate-500 underline underline-offset-4 hover:text-slate-800" type="button" onClick={() => changeMode("reset")}>Forgot password?</button>
                  </>
                ) : (
                  <button className="font-medium text-blue-700 hover:text-blue-900" type="button" onClick={() => changeMode("login")}>Back to sign in</button>
                )}
              </div>
              <p className={`flex items-start justify-center gap-2 text-center text-[11px] leading-5 text-slate-500 ${mode === "register" ? "mt-3" : "mt-5"}`}>
                <LockKeyhole className="mt-0.5 shrink-0 text-teal-700" size={14} aria-hidden="true" />
                <span>Private to your account. Firebase Analytics is off. Don’t store passwords, customer details, or restricted company information here.</span>
              </p>
            </>
          )}
        </section>
      </main>

      <footer className="relative mx-auto flex w-full max-w-7xl flex-col gap-2 border-t border-slate-200/80 px-5 py-5 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:px-8 lg:px-12">
        <span>InternshipOS · Your internship. Your progress. Your future.</span>
        <nav className="flex flex-wrap gap-x-4 gap-y-1 sm:ml-auto" aria-label="Legal documents">
          {Object.values(legalDocuments).map((document) => (
            <Link className="hover:text-blue-700 hover:underline" key={document.id} to={`/legal/${document.id}`}>{document.title}</Link>
          ))}
        </nav>
      </footer>
    </div>
  );
}

function LegalConsentFields({
  acceptedTerms,
  acknowledgedPrivacy,
  onTermsChange,
  onPrivacyChange,
  className = ""
}: {
  acceptedTerms: boolean;
  acknowledgedPrivacy: boolean;
  onTermsChange: (accepted: boolean) => void;
  onPrivacyChange: (acknowledged: boolean) => void;
  className?: string;
}) {
  return (
    <div className={`grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-700 ${className}`}>
      <div className="grid gap-1">
        <label className="flex items-start gap-2">
          <input
            className="mt-1 size-4 shrink-0 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            type="checkbox"
            required
            checked={acceptedTerms}
            onChange={(event) => onTermsChange(event.target.checked)}
          />
          <span>I agree to the Terms of Service.</span>
        </label>
        <p className="pl-6">
          <Link className="font-semibold text-blue-700 underline underline-offset-2" to={`/legal/${requiredRegistrationDocuments[0].id}`}>Read Terms of Service</Link> · version {requiredRegistrationDocuments[0].version}
        </p>
      </div>
      <div className="grid gap-1">
        <label className="flex items-start gap-2">
          <input
            className="mt-1 size-4 shrink-0 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            type="checkbox"
            required
            checked={acknowledgedPrivacy}
            onChange={(event) => onPrivacyChange(event.target.checked)}
          />
          <span>I acknowledge the Privacy Policy.</span>
        </label>
        <p className="pl-6">
          <Link className="font-semibold text-blue-700 underline underline-offset-2" to={`/legal/${requiredRegistrationDocuments[1].id}`}>Read Privacy Policy</Link> · version {requiredRegistrationDocuments[1].version}
        </p>
      </div>
    </div>
  );
}
