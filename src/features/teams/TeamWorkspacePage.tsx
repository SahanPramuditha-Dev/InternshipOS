import { useEffect, useState, type FormEvent } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowRight, Check, ChevronLeft, ChevronRight, FolderKanban, MessageSquare, Plus, UsersRound } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { getFirebaseClient } from "../../lib/firebase/client";
import { MobileBottomNavigation } from "../../app/MobileBottomNavigation";
import { appNavigation, isAppNavigationActive } from "../../app/navigation";
import { ThemeControl } from "../../app/theme/ThemeControl";
import { AppSelect } from "../../app/AppSelect";
import { NotificationBell } from "../notifications/NotificationBell";
import "./team-workspace.css";
import {
  addTeamComment, callTeamFunction, createProject, createSharedTask, createTeam, createTeamTaskWorkLog, getTeamOverviewCounts, listProjects, listSharedTasks, listTeamComments, listTeamInvitations, listTeamMembers, listTeamTaskActivity, listTeamTaskWorkLogs,
  listTeams, updateProjectStatus, updateSharedTask, updateSharedTaskStatusBy,
  type ProjectStatus, type SharedTask, type SharedTaskPriority, type SharedTaskStatus,
  type TeamActivity, type TeamComment, type TeamProject, type TeamTaskWorkLog
} from "./teamService";

const statusLabels: Record<SharedTaskStatus, string> = { todo: "To do", inProgress: "In progress", review: "In review", done: "Done" };
const priorities: SharedTaskPriority[] = ["low", "medium", "high", "urgent"];
const statuses: SharedTaskStatus[] = ["todo", "inProgress", "review", "done"];

export function TeamWorkspacePage() {
  const { user } = useAuth();
  const { teamId, projectId } = useParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<"team" | "project" | "task" | "invite" | null>(null);
  const [editingTask, setEditingTask] = useState<SharedTask | null>(null);
  const [selectedTask, setSelectedTask] = useState<SharedTask | null>(null);
  const [projectFilter, setProjectFilter] = useState<ProjectStatus | "all">("active");
  const [saving, setSaving] = useState(false);
  const [loggingWork, setLoggingWork] = useState(false);
  const [workLogError, setWorkLogError] = useState("");
  const [workLogSuccess, setWorkLogSuccess] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window !== "undefined" && window.localStorage.getItem("internshipos:sidebar-collapsed") === "true"
  );

  useEffect(() => {
    window.localStorage.setItem("internshipos:sidebar-collapsed", String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (!success) return;
    const timeout = window.setTimeout(() => setSuccess(""), 5000);
    return () => window.clearTimeout(timeout);
  }, [success]);

  const teamsQuery = useQuery({
    queryKey: ["teams", user?.uid], enabled: Boolean(user),
    queryFn: async () => { const client = await getFirebaseClient(); if (!client || !user) throw new Error("Your session is unavailable."); return listTeams(await client.getFirestore(), user.uid); }
  });
  const teamOverviewQueries = useQueries({
    queries: (teamsQuery.data ?? []).map((team) => ({
      queryKey: ["team-overview-counts", user?.uid, team.id],
      enabled: Boolean(user && !teamId),
      queryFn: async () => {
        const client = await getFirebaseClient();
        if (!client) throw new Error("Firebase is unavailable.");
        return getTeamOverviewCounts(await client.getFirestore(), team.id);
      }
    }))
  });
  const selectedTeam = teamsQuery.data?.find((team) => team.id === teamId);
  const projectsQuery = useQuery({
    queryKey: ["team-projects", user?.uid, teamId], enabled: Boolean(user && teamId && selectedTeam),
    queryFn: async () => { const client = await getFirebaseClient(); if (!client || !teamId) throw new Error("Team is unavailable."); return listProjects(await client.getFirestore(), teamId); }
  });
  const membersQuery = useQuery({
    queryKey: ["team-members", user?.uid, teamId], enabled: Boolean(user && teamId && selectedTeam),
    queryFn: async () => { const client = await getFirebaseClient(); if (!client || !teamId) throw new Error("Team is unavailable."); return listTeamMembers(await client.getFirestore(), teamId); }
  });
  const invitationsQuery = useQuery({
    queryKey: ["team-invitations", user?.uid, teamId], enabled: Boolean(user && teamId && selectedTeam && (selectedTeam.role === "owner" || selectedTeam.role === "admin")),
    queryFn: async () => { const client = await getFirebaseClient(); if (!client || !teamId) throw new Error("Team is unavailable."); return listTeamInvitations(await client.getFirestore(), teamId); }
  });
  const project = projectsQuery.data?.find((item) => item.id === projectId);
  const tasksQuery = useQuery({
    queryKey: ["team-tasks", user?.uid, teamId, projectId], enabled: Boolean(user && teamId && projectId && project),
    queryFn: async () => { const client = await getFirebaseClient(); if (!client || !teamId || !projectId) throw new Error("Project is unavailable."); return listSharedTasks(await client.getFirestore(), teamId, projectId); }
  });
  const commentsQuery = useQuery({
    queryKey: ["team-task-comments", user?.uid, teamId, projectId, selectedTask?.id], enabled: Boolean(user && teamId && projectId && selectedTask),
    queryFn: async () => { const client = await getFirebaseClient(); if (!client || !teamId || !projectId || !selectedTask) throw new Error("Task is unavailable."); return listTeamComments(await client.getFirestore(), teamId, projectId, selectedTask.id); }
  });
  const activityQuery = useQuery({
    queryKey: ["team-task-activity", user?.uid, teamId, projectId, selectedTask?.id], enabled: Boolean(user && teamId && projectId && selectedTask),
    queryFn: async () => { const client = await getFirebaseClient(); if (!client || !teamId || !projectId || !selectedTask) throw new Error("Task is unavailable."); return listTeamTaskActivity(await client.getFirestore(), teamId, projectId, selectedTask.id); }
  });
  const workLogsQuery = useQuery({
    queryKey: ["team-task-work-logs", user?.uid, teamId, projectId, selectedTask?.id], enabled: Boolean(user && teamId && projectId && selectedTask),
    queryFn: async () => { const client = await getFirebaseClient(); if (!client || !teamId || !projectId || !selectedTask) throw new Error("Task is unavailable."); return listTeamTaskWorkLogs(await client.getFirestore(), teamId, projectId, selectedTask.id); }
  });

  useEffect(() => {
    if (teamId && teamsQuery.data && !selectedTeam) navigate("/teams", { replace: true });
    if (projectId && projectsQuery.data && !project) navigate(`/teams/${teamId}`, { replace: true });
  }, [navigate, teamId, projectId, teamsQuery.data, selectedTeam, projectsQuery.data, project]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user) return;
    const data = new FormData(event.currentTarget);
    setSaving(true); setError(""); setSuccess("");
    try {
      const client = await getFirebaseClient(); if (!client) throw new Error("Firebase is unavailable.");
      const firestore = await client.getFirestore();
      if (dialog === "team") {
        const id = await createTeam(firestore, user.uid, user.displayName ?? "", String(data.get("name") ?? ""));
        await queryClient.invalidateQueries({ queryKey: ["teams", user.uid] }); navigate(`/teams/${id}`);
      } else if (dialog === "project" && teamId) {
        const id = await createProject(firestore, user.uid, teamId, String(data.get("name") ?? ""), String(data.get("description") ?? ""));
        await queryClient.invalidateQueries({ queryKey: ["team-projects", user.uid, teamId] }); navigate(`/teams/${teamId}/projects/${id}`);
      } else if (dialog === "invite" && teamId) {
        const result = await callTeamFunction<{ teamId: string; email: string; role: string }, { invitationId: string; expiresInDays: number }>(await client.getFunctions(), "inviteTeamMember", { teamId, email: String(data.get("email") ?? ""), role: String(data.get("role") ?? "member") });
        await queryClient.invalidateQueries({ queryKey: ["team-invitations", user.uid, teamId] });
        setSuccess(`Invitation sent. It expires in ${result.expiresInDays} days.`);
      } else if (dialog === "task" && teamId && projectId) {
        const assigneeUid = String(data.get("assigneeUid") ?? "") || null;
        const taskFields = {
          title: String(data.get("title") ?? ""), description: String(data.get("description") ?? ""),
          priority: String(data.get("priority") ?? "medium") as SharedTaskPriority,
          assigneeUid, dueDate: String(data.get("dueDate") ?? "") || null
        };
        if (editingTask) await updateSharedTask(firestore, user.uid, teamId, projectId, editingTask, taskFields);
        else {
        await createSharedTask(firestore, user.uid, teamId, projectId, {
          ...taskFields, status: "todo"
        });
        }
        await queryClient.invalidateQueries({ queryKey: ["team-tasks", user.uid, teamId, projectId] });
      }
      setDialog(null); setEditingTask(null); if (dialog !== "invite") setSuccess(dialog === "task" ? editingTask ? "Task updated." : "Task added to the project." : "");
    } catch (reason) { setError(teamActionError(reason, dialog === "invite" ? "send the invitation" : "save your changes")); }
    finally { setSaving(false); }
  }

  async function changeStatus(task: SharedTask, status: SharedTaskStatus) {
    if (!user || !teamId || !projectId) return;
    setError("");
    try {
      const client = await getFirebaseClient(); if (!client) throw new Error("Firebase is unavailable.");
      await updateSharedTaskStatusBy(await client.getFirestore(), user.uid, teamId, projectId, task, status);
      await queryClient.invalidateQueries({ queryKey: ["team-tasks", user.uid, teamId, projectId] });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update task."); }
  }

  async function manageMember(memberUid: string, action: "remove" | "role", role?: string) {
    if (!user || !teamId) return;
    try {
      const client = await getFirebaseClient(); if (!client) throw new Error("Firebase is unavailable.");
      await callTeamFunction(await client.getFunctions(), "manageTeamMember", { teamId, memberUid, action, ...(role ? { role } : {}) });
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["team-members", user.uid, teamId] }), queryClient.invalidateQueries({ queryKey: ["teams", user.uid] })]);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update member."); }
  }

  async function revokeInvitation(invitationId: string) {
    if (!user || !teamId) return;
    try {
      const client = await getFirebaseClient(); if (!client) throw new Error("Firebase is unavailable.");
      await callTeamFunction(await client.getFunctions(), "revokeTeamInvitation", { teamId, invitationId });
      await queryClient.invalidateQueries({ queryKey: ["team-invitations", user.uid, teamId] });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not revoke invitation."); }
  }

  async function transferOwnership(newOwnerUid: string) {
    if (!user || !teamId || !window.confirm("Transfer team ownership? You will become an admin.")) return;
    try {
      const client = await getFirebaseClient(); if (!client) throw new Error("Firebase is unavailable.");
      await callTeamFunction(await client.getFunctions(), "transferTeamOwnership", { teamId, newOwnerUid });
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["team-members", user.uid, teamId] }), queryClient.invalidateQueries({ queryKey: ["teams", user.uid] })]);
      setSuccess("Team ownership transferred.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not transfer ownership."); }
  }

  async function saveComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !teamId || !projectId || !selectedTask) return;
    const form = event.currentTarget; const content = new FormData(form).get("comment");
    try {
      const client = await getFirebaseClient(); if (!client) throw new Error("Firebase is unavailable.");
      await addTeamComment(await client.getFirestore(), user.uid, user.displayName ?? "Team member", teamId, projectId, selectedTask.id, String(content ?? ""));
      form.reset();
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["team-task-comments", user.uid, teamId, projectId, selectedTask.id] }), queryClient.invalidateQueries({ queryKey: ["team-task-activity", user.uid, teamId, projectId, selectedTask.id] })]);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not add comment."); }
  }

  async function logTaskWork(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !teamId || !projectId || !selectedTask) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const durationValue = String(data.get("durationMinutes") ?? "").trim();
    setLoggingWork(true); setWorkLogError(""); setWorkLogSuccess("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Firebase is unavailable.");
      await createTeamTaskWorkLog(await client.getFirestore(), user.uid, teamId, projectId, selectedTask.id, {
        workDate: String(data.get("workDate") ?? ""),
        durationMinutes: durationValue ? Number(durationValue) : null,
        summary: String(data.get("summary") ?? "")
      });
      form.reset();
      await queryClient.invalidateQueries({ queryKey: ["team-task-work-logs", user.uid, teamId, projectId, selectedTask.id] });
      setWorkLogSuccess("Work update shared with your team.");
    } catch (reason) {
      setWorkLogError(reason instanceof Error ? reason.message : "Could not share this work update.");
    } finally {
      setLoggingWork(false);
    }
  }

  async function changeProjectStatus(item: TeamProject, status: ProjectStatus) {
    if (!user || !teamId) return;
    try {
      const client = await getFirebaseClient(); if (!client) throw new Error("Firebase is unavailable.");
      await updateProjectStatus(await client.getFirestore(), item, teamId, status);
      await queryClient.invalidateQueries({ queryKey: ["team-projects", user.uid, teamId] });
      if (projectFilter !== "all") setProjectFilter(status);
      setSuccess(status === "completed" ? "Project marked complete." : status === "archived" ? "Project archived." : "Project restored.");
      if (item.id === projectId && status === "archived") navigate(`/teams/${teamId}`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update project."); }
  }

  const canManage = selectedTeam?.role === "owner" || selectedTeam?.role === "admin";
  const canEdit = (selectedTeam?.role === "owner" || selectedTeam?.role === "admin" || selectedTeam?.role === "member")
    && (!project || project.status === "active");
  const projectCounts = {
    active: projectsQuery.data?.filter((item) => item.status === "active").length ?? 0,
    completed: projectsQuery.data?.filter((item) => item.status === "completed").length ?? 0,
    archived: projectsQuery.data?.filter((item) => item.status === "archived").length ?? 0
  };
  const visibleProjects = (projectsQuery.data ?? []).filter((item) => projectFilter === "all" || item.status === projectFilter);
  const memberNames = new Map((membersQuery.data ?? []).map((member) => [member.uid, member.displayName]));

  return (
    <div className="app-shell team-workspace flex min-h-screen">
      <aside className={`app-sidebar team-workspace__sidebar relative sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 lg:flex ${sidebarCollapsed ? "w-[72px]" : "w-64"}`}>
        <div className={`app-sidebar__brand-row flex min-h-16 items-center border-b border-slate-200 ${sidebarCollapsed ? "is-collapsed" : "justify-between px-3"}`}>
          {!sidebarCollapsed && <Link to="/dashboard" className="flex min-w-0 items-center gap-2 rounded-md" aria-label="InternshipOS home"><img className="size-9 shrink-0 rounded-xl" src="/internshipos-mark.svg" alt="" /><span className="truncate font-display text-sm font-bold tracking-tight">Internship<span className="font-medium text-slate-500">OS</span></span></Link>}
          <button className="sidebar-collapse-toggle grid size-9 shrink-0 place-items-center rounded-lg border border-transparent text-slate-600 hover:bg-slate-50" type="button" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!sidebarCollapsed} aria-controls="team-workspace-sidebar" onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}>
            {sidebarCollapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        </div>
        {!sidebarCollapsed && <p className="px-5 pt-5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Workspace</p>}
        <div className="team-workspace__sidebar-navigation">
          <nav id="team-workspace-sidebar" aria-label="Primary navigation" className="app-sidebar__navigation grid gap-1 p-3">
            {appNavigation.map(({ to, label, Icon }) => {
              const isCurrent = to === "/teams" ? pathname.startsWith("/teams") : isAppNavigationActive(pathname, to);
              return <Link key={to} to={to} title={sidebarCollapsed ? label : undefined} aria-label={label} className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm ${isCurrent ? "bg-blue-50 font-semibold text-blue-800" : "font-medium text-slate-600 hover:bg-slate-50"} ${sidebarCollapsed ? "justify-center px-0" : ""}`} aria-current={isCurrent ? "page" : undefined}><Icon size={17} aria-hidden="true" />{!sidebarCollapsed && <span>{label}</span>}</Link>;
            })}
          </nav>
          <div className={`team-workspace__team-heading ${sidebarCollapsed ? "is-collapsed" : ""}`}>
            {!sidebarCollapsed ? <p className="team-workspace__nav-heading">TEAM WORKSPACES</p> : <span aria-hidden="true">•••</span>}
            <button type="button" onClick={() => { setDialog("team"); setError(""); }} aria-label="Create a team" title="Create a team"><Plus size={sidebarCollapsed ? 16 : 14} />{!sidebarCollapsed && <span>Create</span>}</button>
          </div>
          <nav aria-label="Team workspaces" className="app-sidebar__navigation team-workspace__team-nav grid gap-1 px-3 pb-3">
            {teamsQuery.data?.map((team) => <Link key={team.id} title={sidebarCollapsed ? team.name : undefined} aria-label={team.name} to={`/teams/${team.id}`} className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm text-slate-600 hover:bg-slate-50 ${team.id === teamId ? "bg-blue-50 font-semibold text-blue-800" : "font-medium"} ${sidebarCollapsed ? "justify-center px-0" : ""}`}><span className="team-workspace__avatar">{team.name.slice(0, 1).toUpperCase()}</span>{!sidebarCollapsed && team.name}</Link>)}
          </nav>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
      <header className="app-topbar team-workspace__topbar sticky top-0 z-20 border-b border-slate-200 bg-white"><div className="app-frame-inner flex min-h-16 w-full items-center justify-end gap-2 px-5 sm:px-8 lg:px-8"><div className="flex items-center gap-2">{user && <NotificationBell userId={user.uid} />}<ThemeControl />{user && <span className="grid size-9 place-items-center rounded-full bg-blue-50 text-sm font-semibold text-blue-800" title={user.displayName || user.email || "Account"}>{(user.displayName || user.email || "U").slice(0, 1).toUpperCase()}</span>}</div></div></header>
      <main className="team-workspace__main">
        {teamsQuery.isLoading ? <p className="team-workspace__notice">Loading your teams…</p> : teamsQuery.isError ? <Notice error={teamsQuery.error.message} /> : !teamsQuery.data?.length ? (
          <section className="team-workspace__welcome"><div className="team-workspace__icon"><UsersRound /></div><p className="team-workspace__eyebrow">A shared space for your team</p><h1>Build something together.</h1><p>Create a team for your development project, organize work into projects, and track shared tasks in one place. Your internship journal, attendance, and personal tasks stay private.</p><button type="button" className="team-workspace__primary" onClick={() => setDialog("team")}><Plus size={17} />Create your first team</button></section>
        ) : !teamId ? (
          <>
            <div className="team-workspace__heading">
              <div><p className="team-workspace__eyebrow">COLLABORATION</p><h1>Your teams</h1><p>Work on shared projects without mixing them with your personal internship records.</p></div>
              {teamsQuery.data.length !== 1 && <button type="button" className="team-workspace__primary" onClick={() => setDialog("team")}><Plus size={17} />Create team</button>}
            </div>
            <div className={teamsQuery.data.length === 1 ? "team-workspace__single-team-layout" : "team-workspace__multi-team-layout"}>
              {teamsQuery.data.length === 1 && <section className="team-workspace__single-team-welcome">
                <span className="team-workspace__icon"><UsersRound /></span>
                <p className="team-workspace__eyebrow">YOUR SHARED WORKSPACE</p>
                <h2>Pick up your team’s work.</h2>
                <p>Open your team to find shared projects, tasks, and progress updates. Your personal internship records remain private.</p>
                <button type="button" className="team-workspace__secondary" onClick={() => setDialog("team")}><Plus size={16} />Create another team</button>
              </section>}
              <div className={`team-workspace__team-grid${teamsQuery.data.length === 1 ? " is-single" : ""}`}>
              {teamsQuery.data.map((team, index) => {
                const overviewQuery = teamOverviewQueries[index];
                const overview = overviewQuery?.data;
                return <Link key={team.id} to={`/teams/${team.id}`} className="team-workspace__team-card">
                  <div className="team-workspace__team-card-top"><span className="team-workspace__icon"><UsersRound /></span><span className="team-workspace__team-role">{team.role}</span></div>
                  <h2>{team.name}</h2>
                  <div className="team-workspace__team-stats">
                    <span><UsersRound size={15} aria-hidden="true" /><strong>{overview?.memberCount ?? (overviewQuery?.isError ? "—" : "…")}</strong>{overview?.memberCount === 1 ? "member" : "members"}</span>
                    <span><FolderKanban size={15} aria-hidden="true" /><strong>{overview?.activeProjectCount ?? (overviewQuery?.isError ? "—" : "…")}</strong>{overview?.activeProjectCount === 1 ? "active project" : "active projects"}</span>
                  </div>
                  <span className="team-workspace__team-card-link">Open team <ArrowRight size={15} /></span>
                </Link>;
              })}
              </div>
            </div>
          </>
        ) : selectedTeam ? (
          <>
            <div className="team-workspace__breadcrumbs"><Link to="/teams">Teams</Link><span>/</span><Link to={`/teams/${teamId}`}>{selectedTeam.name}</Link>{project && <><span>/</span><strong>{project.name}</strong></>}</div>
            {!projectId ? <>
              <div className="team-workspace__heading"><div><p className="team-workspace__eyebrow">{selectedTeam.role.toUpperCase()} · {membersQuery.data?.length ?? 1} {(membersQuery.data?.length ?? 1) === 1 ? "MEMBER" : "MEMBERS"}</p><h1>{selectedTeam.name}</h1><p>Projects and work shared with everyone on this team.</p></div>{canManage && <div className="team-workspace__heading-actions"><button type="button" className="team-workspace__secondary" onClick={() => { setDialog("invite"); setError(""); }}><Plus size={15} />Invite member</button><button type="button" className="team-workspace__primary" onClick={() => setDialog("project")}><Plus size={17} />New project</button></div>}</div>
              <section className="team-workspace__section"><div className="team-workspace__section-heading"><div><h2>Projects</h2><p>{projectCounts.active} active · {projectCounts.completed} completed · {projectCounts.archived} archived</p></div><FolderKanban size={20} /></div>
                {(projectsQuery.data?.length ?? 0) > 1 && <div className="team-workspace__project-filters" role="group" aria-label="Filter projects by status">{(["active", "completed", "archived", "all"] as const).map((status) => { const count = status === "all" ? projectsQuery.data?.length ?? 0 : projectCounts[status]; const label = status === "all" ? "All" : status[0].toUpperCase() + status.slice(1); return <button key={status} type="button" aria-pressed={projectFilter === status} className={projectFilter === status ? "is-current" : ""} onClick={() => setProjectFilter(status)}>{label}<span>{count}</span></button>; })}</div>}
                {projectsQuery.isLoading ? <p className="team-workspace__notice">Loading projects…</p> : visibleProjects.length ? <div className="team-workspace__project-grid">{visibleProjects.map((item) => <article className="team-workspace__project-card" key={item.id}><Link to={`/teams/${teamId}/projects/${item.id}`}><span className={`team-workspace__project-status is-${item.status}`}>{item.status}</span><span className="team-workspace__project-icon"><FolderKanban /></span><h3>{item.name}</h3><p>{item.description || "No project description yet."}</p><span className="team-workspace__project-link">Open project <ArrowRight size={15} /></span></Link>{canManage && <div className="team-workspace__project-actions">{item.status === "active" && <button type="button" onClick={() => void changeProjectStatus(item, "completed")}>Mark complete</button>}{item.status === "completed" && <button type="button" onClick={() => void changeProjectStatus(item, "active")}>Reopen</button>}{item.status !== "archived" ? <button type="button" onClick={() => void changeProjectStatus(item, "archived")}>Archive</button> : <button type="button" onClick={() => void changeProjectStatus(item, "active")}>Restore</button>}</div>}</article>)}</div> : projectsQuery.data?.length ? <div className="team-workspace__empty team-workspace__empty-filter"><h3>No {projectFilter} projects</h3><p>Switch to another status to see more projects.</p><button type="button" className="team-workspace__secondary" onClick={() => setProjectFilter("all")}>Show all projects</button></div> : <div className="team-workspace__empty team-workspace__empty-projects"><span className="team-workspace__project-icon"><FolderKanban /></span><div><h3>No projects yet</h3><p>Create the first project to give your team a place to plan shared work.</p></div>{canManage && <button type="button" className="team-workspace__secondary" onClick={() => setDialog("project")}><Plus size={16} />Create project</button>}</div>}
              </section>
              <section className="team-workspace__section"><div className="team-workspace__section-heading"><div><h2>Team members</h2><p>People who can access this team's projects</p></div></div><div className="team-workspace__members">{membersQuery.data?.map((member) => <div key={member.uid}><span className="team-workspace__member-avatar">{member.displayName.slice(0, 1).toUpperCase()}</span><span><strong>{member.displayName}{member.uid === user?.uid ? " (you)" : ""}</strong><small>{member.email || "Active member"}</small></span>{selectedTeam.role === "owner" && member.role !== "owner" ? <span className="team-workspace__member-controls"><select aria-label={`Role for ${member.displayName}`} value={member.role} onChange={(event) => void manageMember(member.uid, "role", event.target.value)}><option value="admin">Admin</option><option value="member">Member</option><option value="viewer">Viewer</option></select><button type="button" onClick={() => void transferOwnership(member.uid)}>Make owner</button><button type="button" onClick={() => void manageMember(member.uid, "remove")}>Remove</button></span> : canManage && member.role !== "owner" && member.uid !== user?.uid ? <span className="team-workspace__member-controls"><select aria-label={`Role for ${member.displayName}`} value={member.role} onChange={(event) => void manageMember(member.uid, "role", event.target.value)}><option value="member">Member</option><option value="viewer">Viewer</option></select><button type="button" onClick={() => void manageMember(member.uid, "remove")}>Remove</button></span> : <span className="team-workspace__role">{member.role}</span>}</div>)}</div>
                {canManage && <div className="team-workspace__invites"><h3>Pending invitations</h3>{invitationsQuery.data?.length ? invitationsQuery.data.map((invitation) => <div key={invitation.id}><span>{invitation.email}<small>{invitation.role} · expires {invitation.expiresAt?.toDate?.().toLocaleDateString() ?? "soon"}</small></span><button type="button" onClick={() => void revokeInvitation(invitation.id)}>Revoke</button></div>) : <p>No pending invitations.</p>}</div>}</section>
            </> : project ? null : projectsQuery.isLoading ? <section className="team-workspace__section"><p className="team-workspace__notice">Loading project…</p></section> : projectsQuery.isError ? <Notice error={teamActionError(projectsQuery.error, "load this project")} /> : null}
            {project && projectId && <>
              <div className="team-workspace__heading team-workspace__project-heading"><div><p className="team-workspace__eyebrow">{selectedTeam.name} · {project.status.toUpperCase()} PROJECT</p><h1>{project.name}</h1><p>{project.description || "Shared project board"}</p></div><div className="team-workspace__heading-actions">{canManage && project.status === "archived" && <button type="button" className="team-workspace__secondary" onClick={() => void changeProjectStatus(project, "active")}>Restore project</button>}{canManage && project.status === "completed" && <button type="button" className="team-workspace__secondary" onClick={() => void changeProjectStatus(project, "active")}>Reopen project</button>}{canManage && project.status !== "archived" && <button type="button" className="team-workspace__secondary" onClick={() => void changeProjectStatus(project, "archived")}>Archive</button>}{canEdit && <button type="button" className="team-workspace__primary" onClick={() => setDialog("task")}><Plus size={17} />Add task</button>}</div></div>
              {error && <Notice error={error} />}
              {tasksQuery.isLoading ? <p className="team-workspace__notice">Loading tasks…</p> : tasksQuery.isError ? <Notice error={tasksQuery.error.message} /> : <div className="team-workspace__board">{statuses.map((status) => { const items = tasksQuery.data?.filter((task) => task.status === status) ?? []; return <section className="team-workspace__column" key={status}><header><span className={`team-workspace__status-dot is-${status}`} /><h2>{statusLabels[status]}</h2><span>{items.length}</span></header>{items.map((task) => <TaskCard key={task.id} task={task} memberNames={memberNames} canEdit={Boolean(canEdit)} onStatusChange={changeStatus} onOpen={() => setSelectedTask(task)} onEdit={() => { setEditingTask(task); setDialog("task"); }} />)}{status === "todo" && !items.length && <p className="team-workspace__column-empty">Nothing queued</p>}</section>; })}</div>}
            </>}
          </>
        ) : null}
        {error && !dialog && <Notice error={error} />}{success && <p className="team-workspace__success" role="status"><Check size={15} />{success}</p>}
      </main>
      </div>
      <MobileBottomNavigation />
      {dialog && <div className="team-workspace__modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setDialog(null); setEditingTask(null); } }}><section className="team-workspace__modal" role="dialog" aria-modal="true" aria-labelledby="team-dialog-title"><button type="button" className="team-workspace__modal-close" onClick={() => { setDialog(null); setEditingTask(null); }} aria-label="Close">×</button><p className="team-workspace__eyebrow">TEAM PROJECTS</p><h2 id="team-dialog-title">{dialog === "team" ? "Create a team" : dialog === "project" ? "Create a project" : dialog === "invite" ? "Invite a teammate" : editingTask ? "Edit task" : "Add a task"}</h2><p>{dialog === "team" ? "Start a shared workspace for your development team." : dialog === "project" ? "Projects are visible to every member of the team." : dialog === "invite" ? "We’ll send a private, expiring invitation to this email address." : "Add work the team can plan and track together."}</p><form onSubmit={(event) => void submit(event)}>
        {dialog === "team" && <label>Team name<input autoFocus name="name" required maxLength={80} placeholder="e.g. Atlas Development Team" /></label>}
        {dialog === "project" && <><label>Project name<input autoFocus name="name" required maxLength={120} placeholder="e.g. Student Portal" /></label><label>Description<textarea name="description" rows={3} maxLength={2000} placeholder="What is the team building?" /></label></>}
        {dialog === "invite" && <><label>Email address<input autoFocus type="email" name="email" required maxLength={254} placeholder="teammate@example.com" /></label><label>Role<AppSelect name="role" defaultValue="member"><option value="member">Member</option><option value="viewer">Viewer</option>{selectedTeam?.role === "owner" && <option value="admin">Admin</option>}</AppSelect></label></>}
        {dialog === "task" && <><label>Task title<input autoFocus name="title" required maxLength={160} defaultValue={editingTask?.title ?? ""} placeholder="e.g. Build sign-in screen" /></label><label>Description<textarea name="description" rows={3} maxLength={5000} defaultValue={editingTask?.description ?? ""} placeholder="Add context or acceptance details" /></label><div className="team-workspace__form-row"><label>Priority<AppSelect name="priority" defaultValue={editingTask?.priority ?? "medium"}>{priorities.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</AppSelect></label><label>Due date<input type="date" name="dueDate" defaultValue={editingTask?.dueDate ?? ""} /></label></div><label>Assign to<AppSelect name="assigneeUid" defaultValue={editingTask?.assigneeUid ?? ""}><option value="">Unassigned</option>{membersQuery.data?.map((member) => <option key={member.uid} value={member.uid}>{member.displayName}{member.uid === user?.uid ? " (you)" : ""}</option>)}</AppSelect></label></>}
        {error && <p className="team-workspace__error" role="alert">{error}</p>}<div className="team-workspace__modal-actions"><button type="button" className="team-workspace__secondary" onClick={() => { setDialog(null); setEditingTask(null); }}>Cancel</button><button type="submit" className="team-workspace__primary" disabled={saving}>{saving ? "Saving…" : dialog === "task" ? editingTask ? "Save changes" : "Add task" : dialog === "invite" ? "Send invitation" : "Create"}</button></div>
      </form></section></div>}
      {selectedTask && projectId && teamId && <TaskDetails task={selectedTask} comments={commentsQuery.data ?? []} activity={activityQuery.data ?? []} workLogs={workLogsQuery.data ?? []} members={memberNames} canComment={Boolean(canEdit)} canLogWork={Boolean(canEdit)} onClose={() => setSelectedTask(null)} onSubmit={saveComment} onLogWork={logTaskWork} loading={commentsQuery.isLoading || activityQuery.isLoading} workLogsLoading={workLogsQuery.isLoading} loggingWork={loggingWork} workLogError={workLogError} workLogSuccess={workLogSuccess} />}
    </div>
  );
}

function TaskCard({ task, memberNames, canEdit, onStatusChange, onOpen, onEdit }: { task: SharedTask; memberNames: Map<string, string>; canEdit: boolean; onStatusChange: (task: SharedTask, status: SharedTaskStatus) => void; onOpen: () => void; onEdit: () => void }) {
  return <article className="team-workspace__task-card"><div className="team-workspace__task-top"><span className={`team-workspace__priority is-${task.priority}`}>{task.priority}</span>{task.dueDate && <time dateTime={task.dueDate}>{new Date(`${task.dueDate}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</time>}</div><button type="button" className="team-workspace__task-title" onClick={onOpen}>{task.title}</button>{task.description && <p>{task.description}</p>}<div className="team-workspace__task-footer"><span>{task.assigneeUid ? memberNames.get(task.assigneeUid) ?? "Team member" : "Unassigned"}</span>{canEdit && <select aria-label={`Status for ${task.title}`} value={task.status} onChange={(event) => onStatusChange(task, event.target.value as SharedTaskStatus)}>{statuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select>}</div><div className="team-workspace__task-actions"><button type="button" onClick={onOpen}><MessageSquare size={13} />Details</button>{canEdit && <button type="button" onClick={onEdit}>Edit</button>}</div></article>;
}

function TaskDetails({ task, comments, activity, workLogs, members, canComment, canLogWork, onClose, onSubmit, onLogWork, loading, workLogsLoading, loggingWork, workLogError, workLogSuccess }: { task: SharedTask; comments: TeamComment[]; activity: TeamActivity[]; workLogs: TeamTaskWorkLog[]; members: Map<string, string>; canComment: boolean; canLogWork: boolean; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onLogWork: (event: FormEvent<HTMLFormElement>) => void; loading: boolean; workLogsLoading: boolean; loggingWork: boolean; workLogError: string; workLogSuccess: string }) {
  return <div className="team-workspace__modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="team-workspace__modal team-workspace__task-details" role="dialog" aria-modal="true" aria-labelledby="task-detail-title">
      <button type="button" className="team-workspace__modal-close" onClick={onClose} aria-label="Close">×</button>
      <p className="team-workspace__eyebrow">TASK DETAILS</p>
      <h2 id="task-detail-title">{task.title}</h2>
      {task.description && <p>{task.description}</p>}
      <div className="team-workspace__detail-meta"><span>{task.status}</span><span>{task.priority} priority</span><span>{task.assigneeUid ? members.get(task.assigneeUid) ?? "Team member" : "Unassigned"}</span></div>
      <section className="team-workspace__work-logs">
        <div className="team-workspace__work-log-heading"><h3>Work log</h3><span>Shared with team</span></div>
        <p className="team-workspace__work-log-privacy">Only updates posted here are shared. Personal journal entries and attendance stay private.</p>
        {workLogsLoading ? <p className="team-workspace__notice">Loading work logs…</p> : workLogs.length ? <div className="team-workspace__work-log-list">{workLogs.map((item) => (
          <article className="team-workspace__work-log" key={item.id}>
            <span className="team-workspace__member-avatar">{(members.get(item.authorUid) ?? "T").slice(0, 1).toUpperCase()}</span>
            <div><p><strong>{members.get(item.authorUid) ?? "Team member"}</strong><span>{new Date(`${item.workDate}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}{item.durationMinutes ? ` · ${formatWorkDuration(item.durationMinutes)}` : ""}</span></p><div>{item.summary}</div></div>
          </article>
        ))}</div> : <p className="team-workspace__work-log-empty">No work logged for this task yet.</p>}
        {canLogWork && <form className="team-workspace__work-log-form" onSubmit={(event) => onLogWork(event)}>
          <div className="team-workspace__form-row">
            <label>Work date<input type="date" name="workDate" defaultValue={getLocalDateOnly()} required /></label>
            <label>Minutes spent <span className="team-workspace__optional">optional</span><input type="number" name="durationMinutes" min={1} max={1440} step={1} inputMode="numeric" placeholder="e.g. 45" /></label>
          </div>
          <label>Progress update<textarea name="summary" required maxLength={2000} rows={3} placeholder="What did you work on or complete?" /></label>
          {workLogError && <p className="team-workspace__error" role="alert">{workLogError}</p>}
          {workLogSuccess && <p className="team-workspace__success" role="status"><Check size={15} />{workLogSuccess}</p>}
          <button type="submit" className="team-workspace__primary" disabled={loggingWork}>{loggingWork ? "Sharing…" : "Share work update"}</button>
        </form>}
      </section>
      <section><h3>Comments</h3>{loading ? <p>Loading…</p> : comments.map((comment) => <article className="team-workspace__comment" key={comment.id}><strong>{comment.displayName}</strong><p>{comment.text}</p></article>)}{canComment && <form className="team-workspace__comment-form" onSubmit={(event) => onSubmit(event)}><label htmlFor="team-task-comment">Add a comment</label><textarea id="team-task-comment" name="comment" required maxLength={5000} rows={3} placeholder="Share an update with the team" /><button type="submit" className="team-workspace__primary">Post comment</button></form>}</section>
      <section className="team-workspace__activity"><h3>Activity</h3>{loading ? <p>Loading…</p> : activity.map((item) => <div key={item.id}><span className="team-workspace__member-avatar">{(members.get(item.actorUid) ?? "T").slice(0, 1).toUpperCase()}</span><p><strong>{members.get(item.actorUid) ?? "Team member"}</strong> {item.type === "created" ? "created this task" : item.type === "commented" ? "commented" : describeActivity(item.changes)}<small>{item.createdAt?.toDate?.().toLocaleString() ?? "Just now"}</small></p></div>)}</section>
    </section>
  </div>;
}

function getLocalDateOnly(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatWorkDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (!hours) return `${remainingMinutes} min`;
  return remainingMinutes ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
}

function describeActivity(changes: Record<string, unknown>): string {
  const fields = Object.keys(changes).filter((key) => key !== "description");
  return fields.length ? `updated ${fields.join(", ")}` : "updated task details";
}

function teamActionError(reason: unknown, action: string): string {
  const code = typeof reason === "object" && reason !== null && "code" in reason ? String(reason.code) : "";
  const message = reason instanceof Error ? reason.message : "";
  if (code === "functions/internal" || /^internal\s*\[\d+\]$/i.test(message.trim())) {
    return `We couldn’t ${action} because the server hit an unexpected error. Please try again shortly.`;
  }
  return message || `Could not ${action}. Please try again.`;
}

function Notice({ error }: { error: string }) { return <p className="team-workspace__error" role="alert">{error}</p>; }
