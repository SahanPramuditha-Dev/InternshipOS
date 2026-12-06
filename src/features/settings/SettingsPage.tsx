import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Bell, Clock3, Gift, Palette, ShieldCheck, Snowflake, TreePine, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { ThemeControl } from "../../app/theme/ThemeControl";
import { useTheme } from "../../app/theme/ThemeProvider";
import { getFirebaseClient } from "../../lib/firebase/client";
import { useAuth } from "../auth/AuthProvider";
import { getUserProfile, updateUserProfile } from "../auth/profile";
import { NotificationPageLayout } from "../notifications/NotificationPageLayout";

export function SettingsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { preference, seasonal, setSeasonal } = useTheme();
  const [displayName, setDisplayName] = useState("");
  const [timezone, setTimezone] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);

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

  useEffect(() => {
    if (!profileQuery.data) return;
    setDisplayName(profileQuery.data.displayName);
    setTimezone(profileQuery.data.timezone);
  }, [profileQuery.data]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    setSaving(true);
    setSaveError("");
    setSaved(false);
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is not configured.");
      const savedName = profileQuery.data?.displayName ?? "";
      const savedTimezone = profileQuery.data?.timezone ?? "";
      if (displayName.trim() === savedName && timezone.trim() === savedTimezone) {
        setSaved(true);
        return;
      }
      await updateUserProfile(await client.getFirestore(), user.uid, { displayName, timezone });
      queryClient.setQueryData(["profile", user.uid], (current: typeof profileQuery.data) => current
        ? { ...current, displayName: displayName.trim(), timezone: timezone.trim() }
        : current);
      await queryClient.invalidateQueries({ queryKey: ["profile", user.uid] });
      setSaved(true);
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : "Your profile could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <NotificationPageLayout title="Settings" area="account" contentWidth="wide" hidePageTitle>
      <div className="settings-home">
        <header className="settings-home__intro">
          <p>YOUR ACCOUNT</p>
          <h1>Settings</h1>
          <span>Manage your profile, appearance, and account preferences.</span>
        </header>

        <div className="settings-home__top-grid">
        <section className="settings-home__card settings-home__profile" aria-labelledby="settings-profile-heading">
          <div className="settings-home__card-heading">
            <span className="settings-home__icon"><UserRound size={19} aria-hidden="true" /></span>
            <div><h2 id="settings-profile-heading">Profile</h2><p>Keep your account details and timezone up to date.</p></div>
          </div>
          {profileQuery.isPending ? <div className="loading-skeleton mt-5 h-28 rounded-lg" role="status" aria-label="Loading profile settings" /> : profileQuery.isError ? (
            <p className="settings-home__error" role="alert">{profileQuery.error.message}</p>
          ) : (
            <form className="settings-home__profile-form" onSubmit={saveProfile}>
              <label>Name<input value={displayName} onChange={(event) => { setDisplayName(event.target.value); setSaved(false); }} maxLength={80} required autoComplete="name" /></label>
              <label>Email<input value={profileQuery.data?.email ?? user?.email ?? ""} readOnly aria-describedby="settings-email-note" /></label>
              <label className="settings-home__timezone">Timezone<input value={timezone} onChange={(event) => { setTimezone(event.target.value); setSaved(false); }} maxLength={100} required placeholder="Asia/Colombo" /></label>
              <p id="settings-email-note" className="settings-home__hint">Email is managed by your sign-in provider.</p>
              <div className="settings-home__profile-actions">
                {saveError && <p className="settings-home__error" role="alert">{saveError}</p>}
                {saved && <p className="settings-home__success" role="status">Profile saved.</p>}
                <button type="submit" disabled={saving}>{saving ? "Saving…" : "Save profile"}</button>
              </div>
            </form>
          )}
        </section>

        <section className="settings-home__card" aria-labelledby="settings-appearance-heading">
          <div className="settings-home__card-heading">
            <span className="settings-home__icon"><Palette size={19} aria-hidden="true" /></span>
            <div><h2 id="settings-appearance-heading">Appearance</h2><p>Choose the look that feels comfortable for your workspace.</p></div>
          </div>
          <div className="settings-home__appearance"><div><strong>{preference === "dark" ? "Dark theme" : "Light theme"}</strong><span>Switch between light and dark mode.</span></div><ThemeControl /></div>
          <div className="seasonal-settings">
            <div className="seasonal-settings__heading">
              <span className="settings-home__icon"><Snowflake size={18} aria-hidden="true" /></span>
              <div><strong>Christmas theme</strong><span>Optional seasonal details. Saved on this device.</span></div>
              <label className="seasonal-settings__switch"><input type="checkbox" checked={seasonal.enabled} onChange={(event) => setSeasonal({ ...seasonal, enabled: event.target.checked })} /><span>Enable</span></label>
            </div>
            {seasonal.enabled && <>
              <div className="seasonal-settings__banner"><TreePine size={17} aria-hidden="true" /><span>A little festive cheer for your workspace</span><Snowflake size={15} aria-hidden="true" /></div>
              <div className="seasonal-settings__options">
                <label><input type="checkbox" checked={seasonal.snow} onChange={(event) => setSeasonal({ ...seasonal, snow: event.target.checked })} /><span><strong>Falling snow</strong><small>Gentle decorative snow across the page</small></span></label>
                <label><input type="checkbox" checked={seasonal.santa} onChange={(event) => setSeasonal({ ...seasonal, santa: event.target.checked })} /><span><strong>Santa’s sleigh flyby</strong><small>A festive 3D flyby now and then</small></span><Gift size={16} aria-hidden="true" /></label>
                <label><input type="checkbox" checked={seasonal.icons} onChange={(event) => setSeasonal({ ...seasonal, icons: event.target.checked })} /><span><strong>Christmas accents</strong><small>Subtle evergreen, berry, and snowflake details</small></span></label>
                <label className="seasonal-settings__motion"><span><strong>Animation</strong><small>Reduced-motion preferences always take priority</small></span><select aria-label="Christmas animation level" value={seasonal.motion} onChange={(event) => setSeasonal({ ...seasonal, motion: event.target.value as typeof seasonal.motion })}><option value="off">Off</option><option value="gentle">Gentle</option><option value="full">Full</option></select></label>
              </div>
              <button className="seasonal-settings__reset" type="button" onClick={() => setSeasonal({ enabled: false, snow: true, icons: true, santa: true, motion: "gentle" })}>Turn off and reset</button>
            </>}
          </div>
        </section>
        </div>

        <Link className="settings-home__card settings-home__link" to="/settings/notifications">
          <span className="settings-home__icon"><Bell size={19} aria-hidden="true" /></span>
          <span><strong>Notifications</strong><small>Choose what updates you receive and when they arrive.</small></span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>

        <Link className="settings-home__card settings-home__link" to="/settings/privacy">
          <span className="settings-home__icon"><ShieldCheck size={19} aria-hidden="true" /></span>
          <span><strong>Privacy &amp; data</strong><small>Review accepted policies, export data, or manage your account data.</small></span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>

        <div className="settings-home__timezone-note"><Clock3 size={15} aria-hidden="true" /><span>Calendar and scheduled reminders use your profile timezone: <strong>{timezone || "…"}</strong></span></div>
      </div>
    </NotificationPageLayout>
  );
}
