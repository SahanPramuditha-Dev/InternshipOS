import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Check, UsersRound } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { getFirebaseClient } from "../../lib/firebase/client";
import { callTeamFunction } from "./teamService";
import "./team-workspace.css";

const pendingInviteKey = "internshipos:pending-team-invite";

export function TeamInvitationAcceptancePage() {
  const { status, user } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") ?? sessionStorage.getItem(pendingInviteKey) ?? "";
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (status !== "signedIn" && status !== "loading" && token) sessionStorage.setItem(pendingInviteKey, token);
  }, [status, token]);

  useEffect(() => {
    if (status !== "signedIn" || !user || !token || done) return;
    let active = true;
    void getFirebaseClient().then(async (client) => {
      if (!client) throw new Error("Firebase is unavailable.");
      const result = await callTeamFunction(await client.getFunctions(), "acceptTeamInvitation", { token });
      if (!active) return;
      sessionStorage.removeItem(pendingInviteKey);
      setDone(true);
      navigate(`/teams/${(result as { teamId: string }).teamId}`, { replace: true });
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "This invitation could not be accepted.");
    });
    return () => { active = false; };
  }, [status, user, token, done, navigate]);

  if (!token) return <main className="team-workspace"><section className="team-workspace__welcome"><h1>Invitation link is missing</h1><p>Ask the team owner to send you a new invitation.</p><Link to="/">Go to sign in</Link></section></main>;
  if (status === "loading") return <main className="team-workspace"><p className="team-workspace__notice">Checking your account…</p></main>;
  if (status === "signedOut" || status === "unverified" || status === "needsLegalAcceptance" || status === "needsOnboarding") {
    return <main className="team-workspace"><section className="team-workspace__welcome"><div className="team-workspace__icon"><UsersRound /></div><p className="team-workspace__eyebrow">TEAM INVITATION</p><h1>Sign in to join your team.</h1><p>Use the email address this invitation was sent to. The invitation is kept in this browser while you sign in.</p><Link className="team-workspace__primary" to="/">Continue to InternshipOS</Link></section></main>;
  }
  return <main className="team-workspace"><section className="team-workspace__welcome"><div className="team-workspace__icon"><Check /></div><h1>{error ? "Could not accept invitation" : "Joining your team…"}</h1><p>{error || "We’re securely adding your account to the team."}</p>{error && <Link className="team-workspace__secondary" to="/teams">Go to teams</Link>}</section></main>;
}
