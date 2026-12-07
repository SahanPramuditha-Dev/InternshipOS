import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppProviders } from "./app/AppProviders";
import { ThemeProvider, useTheme } from "./app/theme/ThemeProvider";
import { SeasonalSnow } from "./app/theme/SeasonalSnow";
import { SeasonalSantaFlyby } from "./app/theme/SeasonalSantaFlyby";
import { AuthProvider, useAuth } from "./features/auth/AuthProvider";
import { AuthPage } from "./features/auth/AuthPage";
import { LegalDocumentPage } from "./features/legal/LegalDocumentPage";
import { NotFoundPage } from "./pages/NotFoundPage";

const WorkspacePage = lazy(() => import("./features/workspace/WorkspacePage").then((module) => ({ default: module.WorkspacePage })));
const OnboardingPage = lazy(() => import("./features/onboarding/OnboardingPage").then((module) => ({ default: module.OnboardingPage })));
const ProductivityPage = lazy(() => import("./features/productivity/ProductivityPage").then((module) => ({ default: module.ProductivityPage })));
const NotificationCenterPage = lazy(() => import("./features/notifications/NotificationCenterPage").then((module) => ({ default: module.NotificationCenterPage })));
const NotificationPreferencesPage = lazy(() => import("./features/notifications/NotificationPreferencesPage").then((module) => ({ default: module.NotificationPreferencesPage })));
const PrivacyDataPage = lazy(() => import("./features/legal/PrivacyDataPage").then((module) => ({ default: module.PrivacyDataPage })));
const SettingsPage = lazy(() => import("./features/settings/SettingsPage").then((module) => ({ default: module.SettingsPage })));
const ReportsPage = lazy(() => import("./features/reports/ReportsPage").then((module) => ({ default: module.ReportsPage })));
const TeamWorkspacePage = lazy(() => import("./features/teams/TeamWorkspacePage").then((module) => ({ default: module.TeamWorkspacePage })));
const TeamInvitationAcceptancePage = lazy(() => import("./features/teams/TeamInvitationAcceptancePage").then((module) => ({ default: module.TeamInvitationAcceptancePage })));
const DevelopmentRoute = lazy(() => import("./features/development/DevelopmentPage").then((module) => ({ default: module.DevelopmentRoute })));
const CoreScreensPreview = import.meta.env.DEV
  ? lazy(() => import("./features/design-review/CoreScreensPreview").then((module) => ({ default: module.CoreScreensPreview })))
  : null;

export function App() {
  return (
    <AppProviders>
      <AuthProvider>
        <ThemeProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<HomeRoute />} />
              <Route path="/legal/:documentId" element={<LegalDocumentPage />} />
              <Route path="/legal/:documentId/:version" element={<LegalDocumentPage />} />
              <Route path="/onboarding" element={<OnboardingRoute />} />
              <Route path="/dashboard" element={<ProtectedRoute><ProductivityPage sectionOverride="dashboard" /></ProtectedRoute>} />
              <Route path="/internships" element={<ProtectedRoute><WorkspacePage /></ProtectedRoute>} />
              <Route path="/teams/accept" element={<Suspense fallback={<SessionLoadingScreen />}><TeamInvitationAcceptancePage /></Suspense>} />
              <Route path="/teams" element={<ProtectedRoute><TeamWorkspacePage /></ProtectedRoute>} />
              <Route path="/teams/:teamId" element={<ProtectedRoute><TeamWorkspacePage /></ProtectedRoute>} />
              <Route path="/teams/:teamId/projects/:projectId" element={<ProtectedRoute><TeamWorkspacePage /></ProtectedRoute>} />
              <Route path="/internships/history" element={<ProtectedRoute><WorkspacePage historyOnly /></ProtectedRoute>} />
              <Route path="/journal" element={<ProtectedRoute><ProductivityPage sectionOverride="journal" /></ProtectedRoute>} />
              <Route path="/tasks" element={<ProtectedRoute><ProductivityPage sectionOverride="tasks" /></ProtectedRoute>} />
              <Route path="/goals" element={<ProtectedRoute><ProductivityPage sectionOverride="goals" /></ProtectedRoute>} />
              <Route path="/calendar" element={<ProtectedRoute><ProductivityPage sectionOverride="calendar" /></ProtectedRoute>} />
              <Route path="/skills" element={<ProtectedRoute><ProductivityPage sectionOverride="skills" /></ProtectedRoute>} />
              <Route path="/attendance" element={<ProtectedRoute><ProductivityPage sectionOverride="attendance" /></ProtectedRoute>} />
              <Route path="/productivity/dashboard" element={<Navigate to="/dashboard" replace />} />
              <Route path="/productivity/journal" element={<Navigate to="/journal" replace />} />
              <Route path="/productivity/tasks" element={<Navigate to="/tasks" replace />} />
              <Route path="/productivity/goals" element={<Navigate to="/goals" replace />} />
              <Route path="/productivity/calendar" element={<Navigate to="/calendar" replace />} />
              <Route path="/productivity/skills" element={<Navigate to="/skills" replace />} />
              <Route path="/productivity/attendance" element={<Navigate to="/attendance" replace />} />
              <Route path="/notifications" element={<ProtectedRoute><NotificationCenterPage /></ProtectedRoute>} />
              <Route path="/settings/notifications" element={<ProtectedRoute><NotificationPreferencesPage /></ProtectedRoute>} />
              <Route path="/settings/privacy" element={<ProtectedRoute><PrivacyDataPage /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
              <Route path="/reports" element={<ProtectedRoute><ReportsPage /></ProtectedRoute>} />
              <Route path="/knowledge" element={<ProtectedRoute><DevelopmentRoute mode="knowledge" /></ProtectedRoute>} />
              <Route path="/achievements" element={<ProtectedRoute><DevelopmentRoute mode="achievements" /></ProtectedRoute>} />
              <Route path="/account" element={<Navigate to="/internships" replace />} />
              {import.meta.env.DEV && CoreScreensPreview && (
                <Route
                  path="/design-review"
                  element={
                    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-600" role="status">Loading design preview…</div>}>
                      <CoreScreensPreview />
                    </Suspense>
                  }
                />
              )}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </ThemeProvider>
      </AuthProvider>
    </AppProviders>
  );
}

function HomeRoute() {
  const { status } = useAuth();
  const { seasonal } = useTheme();
  if (status === "loading") {
    return <SessionLoadingScreen />;
  }
  if (status === "signedIn") {
    return <Navigate to={window.sessionStorage.getItem("internshipos:pending-team-invite") ? "/teams/accept" : "/dashboard"} replace />;
  }
  if (status === "needsOnboarding") return <Navigate to="/onboarding" replace />;
  const showDefaultSeasonalEffects = isPublicSnowSeason() && !seasonal.enabled;
  return <>{showDefaultSeasonalEffects && <><SeasonalSnow /><SeasonalSantaFlyby motion="gentle" /></>}<AuthPage /></>;
}

function isPublicSnowSeason(): boolean {
  const today = new Date();
  return today.getFullYear() === 2026 && today.getMonth() === 11;
}

function OnboardingRoute() {
  const { status } = useAuth();
  if (status === "loading") return <SessionLoadingScreen />;
  if (status === "needsOnboarding") {
    return (
      <Suspense fallback={<div className="p-8 text-center text-sm text-slate-600" role="status">Preparing your workspace…</div>}>
        <OnboardingPage />
      </Suspense>
    );
  }
  if (status === "signedIn") return <Navigate to={window.sessionStorage.getItem("internshipos:pending-team-invite") ? "/teams/accept" : "/dashboard"} replace />;
  return <Navigate to="/" replace />;
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  if (status === "loading") return <SessionLoadingScreen />;
  if (status === "needsOnboarding") return <Navigate to="/onboarding" replace />;
  if (status === "signedIn") {
    return <Suspense fallback={<div className="p-8 text-center text-sm text-slate-600" role="status">Loading your workspace…</div>}>{children}</Suspense>;
  }
  return <Navigate to="/" replace />;
}

function SessionLoadingScreen() {
  const [visible, setVisible] = useState(false);
  const [takingLong, setTakingLong] = useState(false);

  useEffect(() => {
    const revealTimer = window.setTimeout(() => setVisible(true), 150);
    const slowTimer = window.setTimeout(() => setTakingLong(true), 2500);
    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(slowTimer);
    };
  }, []);

  const message = takingLong ? "Still connecting securely…" : "Checking your saved session…";

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-5" aria-busy="true">
      <p className="sr-only" role="status">{message}</p>
      <section
        aria-hidden={!visible}
        className={`flex w-full max-w-sm flex-col items-center rounded-2xl border border-slate-200 bg-white px-8 py-9 text-center shadow-sm transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none ${
          visible ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
        }`}
      >
        <img className="size-12 rounded-xl" src="/internshipos-mark.svg" alt="" />
        <h1 className="mt-5 font-display text-lg font-semibold tracking-tight text-navy">
          Getting your workspace ready
        </h1>
        <p className="mt-2 text-sm text-slate-600">{message}</p>
        <div className="mt-5 flex items-center gap-1.5" aria-hidden="true">
          <span className="session-loading-dot" />
          <span className="session-loading-dot" />
          <span className="session-loading-dot" />
        </div>
      </section>
    </main>
  );
}
