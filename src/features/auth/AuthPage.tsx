import { useEffect, useRef, useState, type FormEvent, type Ref } from "react";
import { ArrowRight, BookOpenText, CheckCircle2, ClipboardList, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { getFirebaseClient } from "../../lib/firebase/client";
import { ThemeControl } from "../../app/theme/ThemeControl";
import { useModalFocus } from "../../app/useModalFocus";
import { recordRequiredLegalAcceptance } from "../legal/legalConsent";
import { getLegalDocument, legalDocuments, requiredRegistrationDocuments } from "../legal/legalDocuments";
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
type AuthErrorTarget = "name" | "confirmPassword" | "legal" | null;

export function AuthPage() {
  const { status, user, error: sessionError, refreshVerification, signOut } = useAuth();
  const [mode, setMode] = useState<FormMode>("login");
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberSession, setRememberSession] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acknowledgedPrivacy, setAcknowledgedPrivacy] = useState(false);
  const [openLegalDocumentId, setOpenLegalDocumentId] = useState<string | null>(null);
  const [legalAcceptancePending, setLegalAcceptancePending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [errorTarget, setErrorTarget] = useState<AuthErrorTarget>(null);
  const [errorRevision, setErrorRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const submissionInProgress = useRef(false);
  const authCardRef = useRef<HTMLElement>(null);
  const legalDialogRef = useRef<HTMLElement>(null);
  const authTitleRef = useRef<HTMLHeadingElement>(null);
  const formErrorRef = useRef<HTMLParagraphElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const confirmPasswordInputRef = useRef<HTMLInputElement>(null);
  const termsCheckboxRef = useRef<HTMLInputElement>(null);
  const privacyCheckboxRef = useRef<HTMLInputElement>(null);
  const previousMode = useRef(mode);
  const activeLegalDocument = getLegalDocument(openLegalDocumentId ?? undefined);
  useModalFocus(legalDialogRef, activeLegalDocument, () => setOpenLegalDocumentId(null));

  function setAuthError(message: string, target: AuthErrorTarget = null) {
    setError(message);
    setErrorTarget(target);
    if (message) setErrorRevision((revision) => revision + 1);
  }

  function clearAuthError() {
    setAuthError("");
  }

  useEffect(() => {
    if (previousMode.current === mode) return;
    previousMode.current = mode;
    authTitleRef.current?.focus({ preventScroll: true });
    if (typeof window.matchMedia !== "function") return;

    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    if (!window.matchMedia("(max-width: 1023px)").matches) {
      window.scrollTo({ top: 0, behavior });
      return;
    }

    let cancelled = false;
    const scrollCardIntoView = () => {
      if (cancelled) return;
      const cardTop = authCardRef.current?.getBoundingClientRect().top;
      if (cardTop === undefined) return;
      window.scrollTo({ top: Math.max(0, window.scrollY + cardTop - 16), behavior });
    };
    const alignAfterLayout = () => {
      if (typeof window.requestAnimationFrame !== "function") {
        scrollCardIntoView();
        return;
      }
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(scrollCardIntoView);
      });
    };
    if (document.fonts) {
      void document.fonts.ready.then(alignAfterLayout);
    } else {
      alignAfterLayout();
    }

    return () => {
      cancelled = true;
    };
  }, [mode]);

  useEffect(() => {
    if (!error) return;
    const target = errorTarget === "name" ? nameInputRef.current
      : errorTarget === "confirmPassword" ? confirmPasswordInputRef.current
        : errorTarget === "legal" ? (!acceptedTerms ? termsCheckboxRef.current : !acknowledgedPrivacy ? privacyCheckboxRef.current : null)
          : formErrorRef.current;
    if (!target) return;

    target.focus({ preventScroll: true });
    if (typeof target.scrollIntoView === "function") {
      const behavior = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth";
      target.scrollIntoView({ block: "center", behavior });
    }
  }, [acceptedTerms, acknowledgedPrivacy, error, errorRevision, errorTarget]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submissionInProgress.current) return;
    clearAuthError();
    setNotice("");
    if (mode === "register" && !name.trim()) {
      setAuthError("Enter your name.", "name");
      return;
    }
    if (mode === "register" && password !== confirmPassword) {
      setAuthError("Passwords do not match.", "confirmPassword");
      return;
    }
    if (mode === "register" && (!acceptedTerms || !acknowledgedPrivacy)) {
      setAuthError("Accept the Terms of Service and acknowledge the Privacy Policy to create an account.", "legal");
      return;
    }
    submissionInProgress.current = true;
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
      setAuthError(readableAuthError(reason));
    } finally {
      submissionInProgress.current = false;
      setBusy(false);
    }
  }

  async function googleSignIn() {
    if (submissionInProgress.current) return;
    clearAuthError();
    if (mode === "register" && (!acceptedTerms || !acknowledgedPrivacy)) {
      setAuthError("Accept the Terms of Service and acknowledge the Privacy Policy before continuing with Google.", "legal");
      return;
    }
    submissionInProgress.current = true;
    setBusy(true);
    setGoogleBusy(true);
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured for this application.");
      const credential = await loginWithGoogle(client.auth, rememberSession);
      if (mode === "register") {
        const firestore = await client.getFirestore();
        await recordRequiredLegalAcceptance(firestore, credential.user.uid);
      }
    } catch (reason) {
      setAuthError(readableAuthError(reason));
    } finally {
      submissionInProgress.current = false;
      setBusy(false);
      setGoogleBusy(false);
    }
  }

  async function sendVerification() {
    clearAuthError();
    setNotice("");
    setBusy(true);
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured for this application.");
      await resendVerification(client.auth);
      setNotice("A new verification email has been sent.");
    } catch (reason) {
      setAuthError(readableAuthError(reason));
    } finally {
      setBusy(false);
    }
  }

  async function verifyAndContinue() {
    clearAuthError();
    setBusy(true);
    try {
      await refreshVerification();
    } catch (reason) {
      setAuthError(readableAuthError(reason));
    } finally {
      setBusy(false);
    }
  }

  async function retryLegalAcceptance() {
    clearAuthError();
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
      setAuthError(readableAuthError(reason));
    } finally {
      setBusy(false);
    }
  }

  async function acceptUpdatedLegalDocuments() {
    if (submissionInProgress.current) return;
    clearAuthError();
    setNotice("");
    if (!acceptedTerms || !acknowledgedPrivacy) {
      setAuthError("Accept the Terms of Service and acknowledge the Privacy Policy to continue.", "legal");
      return;
    }

    submissionInProgress.current = true;
    setBusy(true);
    try {
      const client = await getFirebaseClient();
      const currentUser = client?.auth.currentUser;
      if (!client || !currentUser) throw new Error("Sign in again before accepting updated legal documents.");
      const firestore = await client.getFirestore();
      await recordRequiredLegalAcceptance(firestore, currentUser.uid);
      await refreshVerification();
    } catch (reason) {
      setAuthError(readableAuthError(reason));
    } finally {
      submissionInProgress.current = false;
      setBusy(false);
    }
  }

  async function handleSignOut() {
    clearAuthError();
    try {
      await signOut();
    } catch (reason) {
      setAuthError(readableAuthError(reason));
    }
  }

  const title = mode === "register" ? "Create your private workspace"
    : mode === "reset" ? "Reset your password"
      : "Welcome back";
  const passwordStrength = assessPasswordStrength(password);
  const nameValidationError = mode === "register" && nameTouched && !name.trim()
    ? "Enter your name."
    : "";
  const emailValidationError = mode === "register" && emailTouched
    ? !email.trim() ? "Enter your email address."
      : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "" : "Enter a valid email address."
    : "";

  function changeMode(nextMode: FormMode) {
    if (busy) return;
    setMode(nextMode);
    clearAuthError();
    setNotice("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    setConfirmPassword("");
  }

  function updateName(value: string) {
    setName(value);
    setNameTouched(true);
    if (errorTarget === "name" && value.trim()) clearAuthError();
  }

  function updatePassword(value: string) {
    setPassword(value);
    if (errorTarget === "confirmPassword" && value === confirmPassword) clearAuthError();
  }

  function updateConfirmPassword(value: string) {
    setConfirmPassword(value);
    if (errorTarget === "confirmPassword" && password === value) clearAuthError();
  }

  function updateAcceptedTerms(accepted: boolean) {
    setAcceptedTerms(accepted);
    if (errorTarget === "legal" && accepted && acknowledgedPrivacy) clearAuthError();
  }

  function updateAcknowledgedPrivacy(acknowledged: boolean) {
    setAcknowledgedPrivacy(acknowledged);
    if (errorTarget === "legal" && acknowledged && acceptedTerms) clearAuthError();
  }

  return (
    <div className={`auth-page auth-shell min-h-screen bg-canvas text-ink ${mode === "register" ? "auth-page--register" : ""}`}>
      <a className="auth-skip-link" href="#main-content">Skip to main content</a>
      <header className="auth-header relative z-10">
        <div className="auth-header__inner mx-auto flex w-full max-w-[1120px] items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <a className="auth-brand flex items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600" href="/" aria-label="InternshipOS home">
            <img className="size-9 rounded-lg" src="/internshipos-mark.svg" alt="" aria-hidden="true" />
            <span className="font-display text-base font-bold tracking-tight">Internship<span className="font-medium text-slate-500">OS</span></span>
          </a>
          <ThemeControl />
        </div>
      </header>

      <main id="main-content" className={`auth-main relative mx-auto grid w-full max-w-[1120px] gap-8 px-5 pb-12 pt-7 sm:px-8 sm:pt-10 lg:items-center lg:gap-10 lg:py-8 xl:gap-14 ${mode === "register" ? "auth-main--register" : "auth-main--login"}`}>
        <section className="auth-hero py-2" aria-labelledby="page-title">
          <div className="auth-hero__eyebrow mb-6 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white/80 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-blue-800 shadow-sm backdrop-blur">
            {mode === "register" ? <Sparkles size={14} aria-hidden="true" /> : <ShieldCheck size={14} aria-hidden="true" />}
            {mode === "register" ? "A SPACE TO GROW INTO" : "MADE FOR YOUR INTERNSHIP"}
          </div>
          <h1 id="page-title" className="auth-headline max-w-[34rem] font-display font-semibold text-navy">
            {mode === "register"
              ? <>Start your next chapter with <span className="text-ink">confidence.</span></>
              : <>Your work matters. Make room to <span className="text-ink">notice it.</span></>}
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
            {mode === "register"
              ? "Build a personal record of what you do, what you learn, and how far you’ve come."
              : "Pick up where you left off. Your internship details, daily work, and learning are right here."}
          </p>
          <figure className="auth-preview" aria-labelledby="auth-preview-title">
            <figcaption className="auth-preview__header">
              <span className="auth-preview__eyebrow">A SAMPLE WORKSPACE</span>
              <span className="auth-preview__badge"><Sparkles size={12} aria-hidden="true" /> PREVIEW</span>
            </figcaption>
            <div className="auth-preview__title-row">
              <div>
                <h2 id="auth-preview-title">Your week, taking shape.</h2>
                <p>Small moments of work and learning, gathered in one place.</p>
              </div>
              <span className="auth-preview__week">THIS WEEK</span>
            </div>
            <div className="auth-preview__entries">
              <div className="auth-preview__entry">
                <span className="auth-preview__entry-icon auth-preview__entry-icon--work"><ClipboardList size={16} aria-hidden="true" /></span>
                <span className="auth-preview__entry-copy"><strong>Dashboard wireframes</strong><small>PROJECT · TUESDAY</small></span>
                <CheckCircle2 className="auth-preview__check" size={16} aria-hidden="true" />
              </div>
              <div className="auth-preview__entry">
                <span className="auth-preview__entry-icon auth-preview__entry-icon--learn"><BookOpenText size={16} aria-hidden="true" /></span>
                <span className="auth-preview__entry-copy"><strong>Explaining a design choice</strong><small>LEARNING · WEDNESDAY</small></span>
                <CheckCircle2 className="auth-preview__check" size={16} aria-hidden="true" />
              </div>
              <div className="auth-preview__entry">
                <span className="auth-preview__entry-icon auth-preview__entry-icon--reflect"><Sparkles size={16} aria-hidden="true" /></span>
                <span className="auth-preview__entry-copy"><strong>Sprint review notes</strong><small>REFLECTION · FRIDAY</small></span>
                <CheckCircle2 className="auth-preview__check" size={16} aria-hidden="true" />
              </div>
            </div>
            <div className="auth-preview__footer"><span>Progress worth looking back on.</span><span className="auth-preview__dots" aria-hidden="true"><i /><i /><i /><i /><i /></span></div>
          </figure>
        </section>

        <section ref={authCardRef} className={`auth-card justify-self-end rounded-2xl border border-slate-200 bg-white shadow-[0_24px_64px_-36px_rgba(0,0,0,0.32)] ${mode === "register" ? "auth-card--register w-full max-w-[480px] p-5 sm:p-6" : "w-full max-w-[420px] p-7 sm:p-8"}`} aria-labelledby="auth-title">
          {status === "loading" ? (
            <div className="py-12 text-center" role="status">Checking your sign-in session…</div>
          ) : status === "unconfigured" ? (
            <div role="status" className="py-3">
              <p className="text-[11px] font-bold tracking-[0.16em] text-slate-500">SETUP REQUIRED</p>
              <h2 id="auth-title" className="mt-2 font-display text-xl font-semibold text-navy">Connect Firebase to continue</h2>
              <p className="mt-3 text-sm leading-6 text-slate-600">Add your Firebase Web App settings to <code>.env.local</code>, then restart the development server. Never place service-account credentials in browser code.</p>
              <a className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-900" href="https://firebase.google.com/docs/web/setup" target="_blank" rel="noreferrer">
                Firebase setup guide <ArrowRight size={15} aria-hidden="true" />
              </a>
            </div>
          ) : status === "unverified" ? (
            <div>
              <p className="text-[11px] font-bold tracking-[0.16em] text-slate-500">EMAIL VERIFICATION</p>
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
              <p className="text-[11px] font-bold tracking-[0.16em] text-slate-500">UPDATED LEGAL DOCUMENTS</p>
              <h2 id="auth-title" className="mt-2 font-display text-xl font-semibold text-navy">Review and accept the current documents</h2>
              <p className="mt-3 text-sm leading-6 text-slate-600">The Terms of Service or Privacy Policy version has changed. Review the current documents before opening your workspace.</p>
              <LegalConsentFields
                acceptedTerms={acceptedTerms}
                acknowledgedPrivacy={acknowledgedPrivacy}
                onTermsChange={updateAcceptedTerms}
                onPrivacyChange={updateAcknowledgedPrivacy}
                error={errorTarget === "legal" ? error : undefined}
                termsCheckboxRef={termsCheckboxRef}
                privacyCheckboxRef={privacyCheckboxRef}
                onOpenDocument={setOpenLegalDocumentId}
                className="mt-5"
              />
              {error && errorTarget === null && <p className="mt-4 text-sm text-rose-800" role="alert">{error}</p>}
              <button className="auth-primary-button mt-5 min-h-11 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast disabled:cursor-not-allowed disabled:opacity-50" type="button" onClick={() => void acceptUpdatedLegalDocuments()} disabled={busy || !acceptedTerms || !acknowledgedPrivacy}>
                {busy ? "Saving acceptance…" : "Accept and continue"}
              </button>
            </div>
          ) : status === "error" ? (
            <div role="alert">
              <p className="text-[11px] font-bold tracking-[0.16em] text-rose-700">SIGN-IN ERROR</p>
              <h2 id="auth-title" className="mt-2 font-display text-xl font-semibold text-navy">Your workspace could not be opened</h2>
              <p className="mt-3 text-sm leading-6 text-slate-600">{sessionError}</p>
              {error && <p className="mt-3 text-sm text-rose-800" role="alert">{error}</p>}
              <button className="mt-5 min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold" type="button" onClick={() => void handleSignOut()}>
                Sign out and try again
              </button>
            </div>
          ) : (
            <>
              <div className={`auth-card__heading flex items-start justify-between gap-4 ${mode === "register" ? "auth-card__heading--register" : ""}`}>
                <div>
                  <p className="text-[11px] font-bold tracking-[0.16em] text-slate-500">{mode === "register" ? "GET STARTED" : mode === "reset" ? "ACCOUNT RECOVERY" : "YOUR WORKSPACE"}</p>
                  <h2 id="auth-title" ref={authTitleRef} tabIndex={-1} className="mt-2 font-display text-xl font-semibold tracking-tight text-navy focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600">{title}</h2>
                  {mode === "register" && <p className="auth-card__intro">A few details to get started.</p>}
                </div>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-800">
                  <Mail size={18} aria-hidden="true" />
                </span>
              </div>
              {mode !== "reset" && (
                <button className={`auth-google-button flex min-h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 ${mode === "register" ? "mt-3" : "mt-5"}`} type="button" onClick={() => void googleSignIn()} disabled={busy || (mode === "register" && (!acceptedTerms || !acknowledgedPrivacy))} aria-describedby={mode === "register" && (!acceptedTerms || !acknowledgedPrivacy) ? "auth-legal-required-hint" : undefined}>
                  <img className="size-5 shrink-0" src="/google-g.svg" alt="" aria-hidden="true" />
                  <span aria-live="polite">{googleBusy ? "Connecting to Google…" : "Continue with Google"}</span>
                </button>
              )}
              {mode !== "reset" && <div className={`auth-divider flex items-center gap-3 text-xs text-slate-400 ${mode === "register" ? "my-3" : "my-5"}`}><span className="h-px flex-1 bg-slate-200" />OR CONTINUE WITH EMAIL<span className="h-px flex-1 bg-slate-200" /></div>}

              <form className={`auth-form grid ${mode === "register" ? "auth-form--register gap-3" : "gap-4"}`} autoComplete={mode === "register" ? "off" : "on"} onSubmit={(event) => void submit(event)}>
                {mode === "register" ? (
                  <div className="auth-form__identity grid gap-3">
                    <div className="auth-form__field grid min-w-0 gap-1 text-sm font-medium text-slate-700">
                      <label htmlFor="auth-name">Full name</label>
                      <input
                        id="auth-name"
                        ref={nameInputRef}
                        className="auth-form__input min-h-11 w-full min-w-0 rounded-lg border border-slate-300 px-3 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                        autoComplete="name"
                        maxLength={80}
                        required
                        value={name}
                        onChange={(event) => updateName(event.target.value)}
                        onBlur={() => setNameTouched(true)}
                        aria-invalid={errorTarget === "name" || Boolean(nameValidationError) || undefined}
                        aria-describedby={errorTarget === "name" || nameValidationError ? "auth-name-error" : undefined}
                      />
                      {(errorTarget === "name" || nameValidationError) && <p id="auth-name-error" className="text-xs font-medium text-rose-800" role="alert">{errorTarget === "name" ? error : nameValidationError}</p>}
                    </div>
                    <div className="auth-form__field grid min-w-0 gap-1 text-sm font-medium text-slate-700">
                      <label htmlFor="auth-email">Email</label>
                      <input
                        id="auth-email"
                        className="auth-form__input min-h-11 w-full min-w-0 rounded-lg border border-slate-300 px-3 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                        type="email"
                        autoComplete="off"
                        required
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        onBlur={() => setEmailTouched(true)}
                        aria-invalid={Boolean(emailValidationError) || undefined}
                        aria-describedby={emailValidationError ? "auth-email-error" : undefined}
                      />
                      {emailValidationError && <p id="auth-email-error" className="text-xs font-medium text-rose-800" role="alert">{emailValidationError}</p>}
                    </div>
                  </div>
                ) : (
                  <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                    Email
                    <input className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
                  </label>
                )}
                {mode !== "reset" && (
                  <div className={`grid gap-1 ${mode === "register" ? "auth-password-field" : ""}`}>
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
                        onChange={(event) => updatePassword(event.target.value)}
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
                <div className="auth-password-meter mt-1 flex gap-1" role="meter" aria-label="Password strength" aria-valuemin={0} aria-valuemax={4} aria-valuenow={passwordStrength.score} aria-valuetext={passwordStrength.label}>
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
                        <p className="auth-password-guidance text-xs text-slate-500" aria-live="polite">
                          Password strength: <span className="font-medium text-slate-700">{passwordStrength.label}</span>. Use at least 6 characters; a longer passphrase is even better.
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
                  <div className="auth-confirm-field grid gap-1">
                    <label className="text-sm font-medium text-slate-700" htmlFor="auth-confirm-password">Confirm password</label>
                    <div className="relative">
                      <input
                        id="auth-confirm-password"
                        ref={confirmPasswordInputRef}
                        className="min-h-11 w-full rounded-lg border border-slate-300 px-3 pr-16 font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                        type={showConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        minLength={6}
                        required
                        value={confirmPassword}
                        onChange={(event) => updateConfirmPassword(event.target.value)}
                        aria-invalid={errorTarget === "confirmPassword" || undefined}
                        aria-describedby={errorTarget === "confirmPassword" ? "auth-confirm-password-error" : confirmPassword ? "password-match" : undefined}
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
                    {errorTarget === "confirmPassword" ? (
                      <p id="auth-confirm-password-error" className="text-xs font-medium text-rose-800" role="alert">{error}</p>
                    ) : confirmPassword && (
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
                    onTermsChange={updateAcceptedTerms}
                    onPrivacyChange={updateAcknowledgedPrivacy}
                    error={errorTarget === "legal" ? error : undefined}
                    termsCheckboxRef={termsCheckboxRef}
                    privacyCheckboxRef={privacyCheckboxRef}
                    onOpenDocument={setOpenLegalDocumentId}
                    className={mode === "register" ? "auth-consent--register" : ""}
                  />
                )}
                {error && errorTarget === null && <p ref={formErrorRef} tabIndex={-1} className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700" role="alert">{error}</p>}
                {notice && <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-900" role="status">{notice}</p>}
                {mode === "register" && (!acceptedTerms || !acknowledgedPrivacy) && (
                  <p id="auth-legal-required-hint" className="auth-disabled-hint auth-legal-required-hint">Agree to both documents to continue.</p>
                )}
                <button className="auth-primary-button mt-1 min-h-11 rounded-lg bg-accent-action px-4 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-action-hover disabled:cursor-not-allowed disabled:opacity-50" type="submit" disabled={busy || (mode === "register" && (!acceptedTerms || !acknowledgedPrivacy))} aria-describedby={mode === "register" && (!acceptedTerms || !acknowledgedPrivacy) ? "auth-legal-required-hint" : undefined}>
                  {busy ? (mode === "register" ? "Creating account…" : "Please wait…") : mode === "register" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"}
                </button>
              </form>

              <div className={`flex flex-wrap items-center justify-between gap-3 text-sm ${mode === "register" ? "mt-3" : "mt-5"}`}>
                {mode === "login" ? (
                  <>
                    <button className="font-medium text-blue-700 hover:text-blue-900 disabled:cursor-not-allowed disabled:opacity-60" type="button" onClick={() => changeMode("register")} disabled={busy}>Create an account</button>
                    <button className="text-slate-500 underline underline-offset-4 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-60" type="button" onClick={() => changeMode("reset")} disabled={busy}>Forgot password?</button>
                  </>
                ) : (
                  <button className="inline-flex min-h-11 items-center rounded-md px-2 font-medium text-blue-700 underline underline-offset-4 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60" type="button" onClick={() => changeMode("login")} disabled={busy}>Back to sign in</button>
                )}
              </div>
              {mode !== "register" && (
                <p className="auth-privacy-note mx-auto mt-5 flex max-w-md items-start justify-start gap-2 text-left text-[13px] leading-5 text-slate-500 sm:justify-center sm:text-center">
                  <LockKeyhole className="mt-1 shrink-0 text-teal-700" size={16} aria-hidden="true" />
                  <span>Private to your account. Firebase Analytics is off. Don’t store passwords, customer details, or restricted company information here.</span>
                </p>
              )}
            </>
          )}
        </section>
      </main>

      <footer className="auth-footer relative mx-auto flex w-full max-w-[1120px] flex-col gap-3 border-t border-slate-200/80 px-5 py-5 text-xs text-slate-500 sm:px-8">
        <div className="auth-footer__brand">
          <span className="auth-footer__tagline">InternshipOS</span>
          <span className="auth-footer__motto">Your internship. Your progress. Your future.</span>
        </div>
        <div className="auth-footer__legal">
          <span className="auth-footer__legal-label">Legal</span>
          <nav className="auth-footer__links" aria-label="Legal documents">
            {Object.values(legalDocuments).map((document) => (
              <Link key={document.id} to={`/legal/${document.id}`}>{document.title}</Link>
            ))}
          </nav>
        </div>
        <span className="auth-footer__copyright">© 2026 InternshipOS. All rights reserved.</span>
      </footer>
      {activeLegalDocument && (
        <div className="auth-legal-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setOpenLegalDocumentId(null);
        }}>
          <section ref={legalDialogRef} className="auth-legal-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-legal-dialog-title" tabIndex={-1}>
            <header className="auth-legal-dialog__header">
              <div>
                <p className="auth-legal-dialog__eyebrow">LEGAL DOCUMENT · VERSION {activeLegalDocument.version}</p>
                <h2 id="auth-legal-dialog-title">{activeLegalDocument.title}</h2>
              </div>
              <button className="auth-legal-dialog__close" type="button" data-dialog-initial-focus onClick={() => setOpenLegalDocumentId(null)} aria-label="Close legal document">Close</button>
            </header>
            <div className="auth-legal-dialog__body">
              <p className="auth-legal-dialog__summary">{activeLegalDocument.summary}</p>
              <p className="auth-legal-dialog__updated">Updated {activeLegalDocument.lastUpdated}</p>
              {activeLegalDocument.sections.map((section) => (
                <section key={section.id}>
                  <h3>{section.title}</h3>
                  {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                  {section.bullets && <ul>{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
                </section>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function LegalConsentFields({
  acceptedTerms,
  acknowledgedPrivacy,
  onTermsChange,
  onPrivacyChange,
  error,
  termsCheckboxRef,
  privacyCheckboxRef,
  onOpenDocument,
  className = ""
}: {
  acceptedTerms: boolean;
  acknowledgedPrivacy: boolean;
  onTermsChange: (accepted: boolean) => void;
  onPrivacyChange: (acknowledged: boolean) => void;
  error?: string;
  termsCheckboxRef?: Ref<HTMLInputElement>;
  privacyCheckboxRef?: Ref<HTMLInputElement>;
  onOpenDocument: (documentId: string) => void;
  className?: string;
}) {
  return (
    <fieldset className={`auth-consent grid min-w-0 gap-3 border border-slate-200 text-[13px] leading-5 text-slate-700 ${className}`} aria-label="Required legal acknowledgements" aria-describedby={error ? "auth-legal-error" : undefined}>
      <legend className="px-1 font-semibold text-slate-700">Before you continue</legend>
      <p className="auth-consent__description">Review and acknowledge both documents.</p>
      {requiredRegistrationDocuments.map((document, index) => {
        const isTerms = index === 0;
        const checked = isTerms ? acceptedTerms : acknowledgedPrivacy;
        const checkboxId = isTerms ? "auth-terms" : "auth-privacy";
        const checkboxRef = isTerms ? termsCheckboxRef : privacyCheckboxRef;
        const incompleteWithError = !checked && Boolean(error);
        const acknowledgement = isTerms
          ? "I agree to the Terms of Service."
          : "I acknowledge the Privacy Policy.";
        const documentLink = isTerms ? "Read Terms of Service" : "Read Privacy Policy";

        return (
          <div className="auth-consent__row" key={document.id}>
            <input
              id={checkboxId}
              ref={checkboxRef}
              className="auth-consent__checkbox"
              type="checkbox"
              required
              checked={checked}
              onChange={(event) => isTerms
                ? onTermsChange(event.target.checked)
                : onPrivacyChange(event.target.checked)}
              aria-invalid={incompleteWithError || undefined}
              aria-describedby={incompleteWithError ? "auth-legal-error" : undefined}
            />
            <div className="auth-consent__document">
              <div className="auth-consent__document-heading">
                <span>{document.title}</span>
                <span className="auth-consent__metadata">Version {document.version} · Updated {document.lastUpdated}</span>
              </div>
              <div className="auth-consent__actions">
                <label htmlFor={checkboxId}>{acknowledgement}</label>
                <button type="button" onClick={() => onOpenDocument(document.id)}>{documentLink}</button>
              </div>
            </div>
          </div>
        );
      })}
      {error && <p id="auth-legal-error" className="text-xs font-medium text-rose-800" role="alert">{error}</p>}
    </fieldset>
  );
}
