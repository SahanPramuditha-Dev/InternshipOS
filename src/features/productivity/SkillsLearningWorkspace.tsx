import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  Clock3,
  Download,
  GraduationCap,
  LayoutGrid,
  List,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
  X
} from "lucide-react";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { AppSelect } from "../../app/AppSelect";
import { useConfirm } from "../../app/ConfirmProvider";
import { getFirebaseClient } from "../../lib/firebase/client";
import type { Internship } from "../internship/internshipService";
import {
  createLearningActivity,
  createLearningPath,
  createSkill,
  createSkillEvidence,
  deleteLearningActivity,
  deleteSkillEvidence,
  getLearningActivityCount,
  getSkillOverviewSummary,
  getSkillEvidenceBlob,
  listAllSkills,
  listLearningActivitiesPage,
  listLearningActivitiesInRange,
  listLearningPaths,
  listSkillAssessmentsPage,
  listSkillEvidencePage,
  listSkillsPage,
  recordSkillAssessment,
  setSkillArchived,
  updateLearningActivity,
  updateLearningPath,
  updateSkill,
  type LearningActivity,
  type LearningPath,
  type LearningPathInput,
  type SkillAssessment,
  type SkillAssessmentInput,
  type SkillEvidence,
  type SkillEvidencePage,
  type SkillInput,
  type SkillRecord
} from "./skillsLearningService";

type WorkspaceTab = "overview" | "activities" | "roadmaps" | "analytics";
type DetailTab = "overview" | "activities" | "practical" | "evidence" | "history";
type SkillView = "cards" | "list" | "map";
type AnalyticsPeriod = "week" | "month" | "internship";
type SkillForm = "skill" | "activity" | "path" | "assessment" | "evidence";

const levelNames = ["Not assessed", "Beginner", "Basic", "Intermediate", "Advanced", "Expert"];
const learningStatusLabels = {
  not_started: "Not started",
  learning: "Learning",
  practising: "Practising",
  demonstrated: "Demonstrated",
  paused: "Paused"
} as const;
const activityTypeOptions = [
  ["course", "Online course"],
  ["tutorial", "Tutorial"],
  ["documentation", "Documentation"],
  ["reading", "Reading"],
  ["workshop", "Workshop"],
  ["training", "Training session"],
  ["exercise", "Practical exercise"],
  ["research", "Independent research"],
  ["mentoring", "Mentoring"],
  ["custom", "Custom"]
] as const;
const evidenceTypeOptions = [
  ["task", "Task"],
  ["journal", "Journal entry"],
  ["project", "Project"],
  ["goal", "Goal"],
  ["deliverable", "Deliverable"],
  ["feedback", "Supervisor feedback"],
  ["certificate", "Certificate"],
  ["link", "Other link"]
] as const;
const detailTabs: Array<{ id: DetailTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "activities", label: "Learning activities" },
  { id: "practical", label: "Practical experience" },
  { id: "evidence", label: "Evidence" },
  { id: "history", label: "Development history" }
];

export function SkillsLearningWorkspace({
  userId,
  internship,
  today
}: {
  userId: string;
  internship: Internship;
  today: string;
}) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryKey = ["skills-learning", userId, internship.id] as const;
  const [tab, setTab] = useState<WorkspaceTab>("overview");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loadAllSkills, setLoadAllSkills] = useState(false);
  const [view, setView] = useState<SkillView>("cards");
  const [showArchived, setShowArchived] = useState(false);
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>("overview");
  const [form, setForm] = useState<"skill" | "activity" | "path" | "assessment" | "evidence" | null>(null);
  const [editingSkillId, setEditingSkillId] = useState<string | null>(null);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [editingPathId, setEditingPathId] = useState<string | null>(null);
  const [period, setPeriod] = useState<AnalyticsPeriod>("month");
  const [actionError, setActionError] = useState("");
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const skillsKey = [...queryKey, "skills", showArchived] as const;
  const activitiesKey = [...queryKey, "activities"] as const;
  const analyticsKey = [...queryKey, "analytics", period] as const;
  const overviewSummaryQuery = useQuery({
    queryKey: [...queryKey, "overview-summary"],
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      return getSkillOverviewSummary(await client.getFirestore(), userId, internship.id);
    }
  });
  const activityCountQuery = useQuery({
    queryKey: [...queryKey, "activity-count"],
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      return getLearningActivityCount(await client.getFirestore(), userId, internship.id);
    }
  });
  const skillsQuery = useInfiniteQuery<
    Awaited<ReturnType<typeof listSkillsPage>>,
    Error,
    InfiniteData<Awaited<ReturnType<typeof listSkillsPage>>>,
    typeof skillsKey,
    QueryDocumentSnapshot | null
  >({
    queryKey: skillsKey,
    initialPageParam: null,
    queryFn: async ({ pageParam }) => {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      return listSkillsPage(await client.getFirestore(), userId, internship.id, pageParam, showArchived);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor
  });
  const allSkillsQuery = useQuery({
    queryKey: [...queryKey, "all-skills", showArchived],
    enabled: loadAllSkills || tab === "analytics" || tab === "activities" || tab === "roadmaps"
      || form === "activity" || form === "path" || Boolean(
      search.trim() || categoryFilter !== "all" || statusFilter !== "all" || showArchived
    ),
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      return listAllSkills(await client.getFirestore(), userId, internship.id, showArchived);
    }
  });
  const activitiesQuery = useInfiniteQuery<
    Awaited<ReturnType<typeof listLearningActivitiesPage>>,
    Error,
    InfiniteData<Awaited<ReturnType<typeof listLearningActivitiesPage>>>,
    typeof activitiesKey,
    QueryDocumentSnapshot | null
  >({
    queryKey: activitiesKey,
    initialPageParam: null,
    queryFn: async ({ pageParam }) => {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      return listLearningActivitiesPage(await client.getFirestore(), userId, internship.id, pageParam);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor
  });
  const pathsQuery = useQuery({
    queryKey: [...queryKey, "paths"],
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      return listLearningPaths(await client.getFirestore(), userId, internship.id);
    }
  });
  const isFilteringSkills = Boolean(search.trim() || categoryFilter !== "all" || statusFilter !== "all" || showArchived);
  const skills = skillsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const allSkills = allSkillsQuery.data ?? (isFilteringSkills ? [] : skills);
  const activities = activitiesQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const paths = pathsQuery.data ?? [];
  useEffect(() => {
    const skillId = searchParams.get("skillId");
    if (!skillId) return;
    if (skills.some((skill) => skill.id === skillId)) {
      setSelectedSkillId(skillId);
      setDetailTab("overview");
      setActionError("");
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete("skillId");
        return next;
      }, { replace: true });
      return;
    }
    if (skillsQuery.hasNextPage) {
      if (!skillsQuery.isFetchingNextPage) void skillsQuery.fetchNextPage();
      return;
    }
    if (!showArchived) {
      setShowArchived(true);
      return;
    }
    if (!skillsQuery.isLoading) setActionError("The linked skill could not be found in this internship.");
  }, [searchParams, setSearchParams, showArchived, skills, skillsQuery]);
  const selectedSkill = allSkills.find((skill) => skill.id === selectedSkillId) ?? null;
  const detailAssessmentsQuery = useInfiniteQuery<
    Awaited<ReturnType<typeof listSkillAssessmentsPage>>,
    Error,
    InfiniteData<Awaited<ReturnType<typeof listSkillAssessmentsPage>>>,
    readonly unknown[],
    QueryDocumentSnapshot | null
  >({
    queryKey: [...queryKey, "assessments", selectedSkillId],
    enabled: Boolean(selectedSkillId && detailTab === "history"),
    initialPageParam: null,
    queryFn: async ({ pageParam }) => {
      const client = await getFirebaseClient();
      if (!client || !selectedSkillId) throw new Error("The selected skill is no longer available.");
      return listSkillAssessmentsPage(await client.getFirestore(), userId, internship.id, selectedSkillId, pageParam);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor
  });
  const detailEvidenceQuery = useInfiniteQuery<
    SkillEvidencePage,
    Error,
    InfiniteData<SkillEvidencePage>,
    readonly unknown[],
    QueryDocumentSnapshot | null
  >({
    queryKey: [...queryKey, "evidence", selectedSkillId],
    enabled: Boolean(selectedSkillId && (detailTab === "evidence" || detailTab === "practical")),
    initialPageParam: null,
    queryFn: async ({ pageParam }) => {
      const client = await getFirebaseClient();
      if (!client || !selectedSkillId) throw new Error("The selected skill is no longer available.");
      return listSkillEvidencePage(await client.getFirestore(), userId, internship.id, selectedSkillId, pageParam);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor
  });
  const selectedActivities = useMemo(
    () => selectedSkill ? activities.filter((activity) => activity.skillIds.includes(selectedSkill.id)) : [],
    [activities, selectedSkill]
  );
  const categoryOptions = useMemo(() => [...new Set(allSkills.map((skill) => skill.category))].sort(), [allSkills]);
  const filteredSkills = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return allSkills.filter((skill) => (!needle || `${skill.name} ${skill.category} ${skill.description}`.toLocaleLowerCase().includes(needle))
      && (categoryFilter === "all" || skill.category === categoryFilter)
      && (statusFilter === "all" || skill.status === statusFilter));
  }, [allSkills, categoryFilter, search, statusFilter]);
  const trackedCount = overviewSummaryQuery.data?.total.toString() ?? (overviewSummaryQuery.isLoading ? "…" : "—");
  const activityCount = activityCountQuery.data?.toString() ?? (activityCountQuery.isLoading ? "…" : "—");
  const activelyLearning = overviewSummaryQuery.data?.activelyLearning;
  const demonstrated = overviewSummaryQuery.data?.withEvidence;
  const periodRange = getPeriodRange(period, today, internship.startDate, internship.plannedEndDate);
  const analyticsQuery = useQuery({
    queryKey: analyticsKey,
    enabled: tab === "analytics",
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      return listLearningActivitiesInRange(
        await client.getFirestore(),
        userId,
        internship.id,
        periodRange.start,
        periodRange.end
      );
    },
  });
  const analyticsSkillsQuery = useQuery({
    queryKey: [...queryKey, "analytics-skills"],
    enabled: tab === "analytics",
    queryFn: async () => {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      return listAllSkills(await client.getFirestore(), userId, internship.id);
    }
  });
  const analyticsActivities = analyticsQuery.data ?? [];
  const analyticsSkills = analyticsSkillsQuery.data ?? skills;
  const learningMinutes = analyticsActivities.reduce((total, activity) => total + activity.durationMinutes, 0);
  const activityTypes = activityTypeOptions.map(([value, label]) => ({
    value,
    label,
    count: analyticsActivities.filter((activity) => activity.activityType === value).length
  }));
  const proficiencyDistribution = [1, 2, 3, 4, 5].map((level) => ({
    level,
    count: analyticsSkills.filter((skill) => !skill.archived && skill.currentLevel === level).length
  }));
  const skillCategories = [...new Set(analyticsSkills.filter((skill) => !skill.archived).map((skill) => skill.category))]
    .sort().map((category) => ({
      category,
      count: analyticsSkills.filter((skill) => !skill.archived && skill.category === category).length
    }));
  const maxActivityType = Math.max(1, ...activityTypes.map((item) => item.count));
  const maxProficiency = Math.max(1, ...proficiencyDistribution.map((item) => item.count));

  useEffect(() => {
    if (!selectedSkillId && !form) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overlays = document.querySelectorAll<HTMLElement>(".skills-overlay");
    const overlay = overlays[overlays.length - 1];
    const focusableSelector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])';
    const focusable = overlay?.querySelectorAll<HTMLElement>(focusableSelector);
    focusable?.[0]?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (form) setForm(null);
        else setSelectedSkillId(null);
      } else if (event.key === "Tab" && overlay && focusable?.length) {
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [form, selectedSkillId]);

  async function refreshAll() {
    await queryClient.invalidateQueries({ queryKey });
    await queryClient.invalidateQueries({ queryKey: ["productivity", userId, internship.id] });
    await queryClient.invalidateQueries({ queryKey: ["calendar", userId, internship.id] });
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const data = new window.FormData(formElement);
    setSaving(true);
    setActionError("");
    setSuccessMessage("");
    try {
      const client = await getFirebaseClient();
      if (!client) throw new Error("Your session is no longer available.");
      const firestore = await client.getFirestore();
      if (form === "skill") {
        const category = String(data.get("category") ?? "");
        const input: SkillInput = {
          name: String(data.get("name") ?? ""),
          category: category === "custom" ? String(data.get("customCategory") ?? "") : category,
          description: String(data.get("description") ?? ""),
          startingLevel: editingSkillId
            ? skills.find((skill) => skill.id === editingSkillId)?.startingLevel ?? 1
            : Number(data.get("startingLevel")),
          currentLevel: Number(data.get("currentLevel")),
          targetLevel: Number(data.get("targetLevel")),
          status: String(data.get("status") ?? "learning") as SkillInput["status"],
          assessmentDate: String(data.get("assessmentDate") ?? today),
          assessmentReason: String(data.get("assessmentReason") ?? "")
        };
        if (editingSkillId) {
          const current = skills.find((skill) => skill.id === editingSkillId);
          if (!current) throw new Error("This skill is no longer available.");
          let latest = current;
          if (current.currentLevel !== input.currentLevel || current.targetLevel !== input.targetLevel) {
            await recordSkillAssessment(firestore, userId, internship.id, current, {
              currentLevel: input.currentLevel,
              targetLevel: input.targetLevel,
              assessedDate: input.assessmentDate,
              reason: input.assessmentReason,
              confidence: Number(data.get("confidence") ?? 3),
              evidenceIds: splitLines(data.get("evidenceIds"))
            });
            latest = {
              ...latest,
              currentLevel: input.currentLevel,
              targetLevel: input.targetLevel,
              lastAssessedDate: input.assessmentDate,
              revision: latest.revision + 1
            };
          }
          if (current.name !== input.name || current.category !== input.category
            || current.description !== input.description || current.status !== input.status) {
            await updateSkill(firestore, userId, internship.id, {
              ...latest,
              name: input.name,
              category: input.category,
              description: input.description,
              status: input.status
            });
          }
        } else {
          await createSkill(firestore, userId, internship.id, input);
        }
        setSuccessMessage(editingSkillId ? "Skill details saved." : "Skill added with an initial self-assessment.");
        setEditingSkillId(null);
      } else if (form === "activity") {
        const existingActivity = editingActivityId
          ? activities.find((item) => item.id === editingActivityId) ?? null
          : null;
        if (editingActivityId && !existingActivity) throw new Error("This learning activity is no longer available.");
        const activityDetails = {
          title: String(data.get("title") ?? ""),
          description: String(data.get("description") ?? ""),
          activityType: String(data.get("activityType") ?? "course") as LearningActivity["activityType"],
          customType: String(data.get("customType") ?? ""),
          durationMinutes: Number(data.get("durationMinutes")),
          resourceUrl: String(data.get("resourceUrl") ?? ""),
          keyTakeaways: String(data.get("keyTakeaways") ?? ""),
          practicalApplication: String(data.get("practicalApplication") ?? "")
        };
        if (existingActivity) {
          await updateLearningActivity(firestore, userId, internship.id, { ...existingActivity, ...activityDetails });
          setSuccessMessage("Learning activity updated.");
        } else {
          await createLearningActivity(firestore, userId, internship.id, {
            ...activityDetails,
            skillIds: data.getAll("skillIds").map(String),
            learningPathId: String(data.get("learningPathId") ?? ""),
            activityDate: String(data.get("activityDate") ?? today),
            linkedTaskIds: splitLines(data.get("linkedTaskIds")),
            linkedJournalDates: splitLines(data.get("linkedJournalDates"))
          });
          setSuccessMessage("Learning activity recorded. Proficiency remains your self-assessment.");
        }
        setEditingActivityId(null);
      } else if (form === "path") {
        const existingPath = editingPathId ? paths.find((path) => path.id === editingPathId) ?? null : null;
        if (editingPathId && !existingPath) throw new Error("This learning path is no longer available.");
        const parsedMilestones = splitMilestones(data.get("milestones"));
        const path: LearningPathInput = {
          title: String(data.get("title") ?? ""),
          description: String(data.get("description") ?? ""),
          targetDate: String(data.get("targetDate") ?? "") || null,
          skillIds: data.getAll("skillIds").map(String),
          objectives: splitLines(data.get("objectives")),
          resources: splitLines(data.get("resources")),
          milestones: existingPath
            ? parsedMilestones.map((milestone, index) => ({
              ...milestone,
              status: existingPath.milestones.find((previous) => previous.title === milestone.title)?.status
                ?? existingPath.milestones[index]?.status
                ?? milestone.status
            }))
            : parsedMilestones,
          completionCriteria: String(data.get("completionCriteria") ?? ""),
          status: existingPath
            ? String(data.get("status") ?? existingPath.status) as LearningPath["status"]
            : "active"
        };
        if (existingPath) {
          await updateLearningPath(firestore, userId, internship.id, { ...path, id: existingPath.id, revision: existingPath.revision });
          setSuccessMessage("Learning path updated.");
        } else {
          await createLearningPath(firestore, userId, internship.id, path);
          setSuccessMessage("Learning path created.");
        }
        setEditingPathId(null);
      } else if (form === "assessment" && selectedSkill) {
        const assessment: SkillAssessmentInput = {
          currentLevel: Number(data.get("currentLevel")),
          targetLevel: Number(data.get("targetLevel")),
          assessedDate: String(data.get("assessedDate") ?? today),
          reason: String(data.get("reason") ?? ""),
          confidence: Number(data.get("confidence")),
          evidenceIds: splitLines(data.get("evidenceIds"))
        };
        await recordSkillAssessment(firestore, userId, internship.id, selectedSkill, assessment);
        setSuccessMessage("Self-assessment saved to development history.");
      } else if (form === "evidence" && selectedSkill) {
        const sourceType = String(data.get("sourceType") ?? "task") as SkillEvidence["sourceType"];
        const selectedFile = formElement.querySelector<HTMLInputElement>('input[name="attachment"]')?.files?.[0];
        const attachment = selectedFile && selectedFile.size > 0
          ? selectedFile
          : undefined;
        await createSkillEvidence(firestore, userId, internship.id, selectedSkill.id, {
          sourceType,
          sourceId: String(data.get("sourceId") ?? ""),
          title: String(data.get("title") ?? ""),
          date: String(data.get("date") ?? today),
          description: String(data.get("description") ?? ""),
          resourceUrl: String(data.get("resourceUrl") ?? "")
        }, attachment);
        setSuccessMessage(attachment
          ? "Evidence linked and attachment stored privately. The source record was not copied."
          : "Evidence linked to this skill. The source record was not copied.");
      }
      setForm(null);
      await refreshAll();
      formElement.reset();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "The change could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function changeMilestone(path: LearningPath, milestoneIndex: number, status: LearningPath["milestones"][number]["status"]) {
    const milestones = path.milestones.map((milestone, index) => index === milestoneIndex
      ? { ...milestone, status }
      : milestone);
    const completed = milestones.length > 0 && milestones.every((milestone) => milestone.status === "completed");
    try {
      await updateLearningPath(await getFirestoreForUser(), userId, internship.id, {
        ...path,
        milestones,
        status: path.status === "archived" ? "archived" : completed ? "completed" : path.status === "completed" ? "active" : path.status
      });
      await pathsQuery.refetch();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "The milestone could not be updated.");
    }

  }

  async function changePathStatus(path: LearningPath, status: LearningPath["status"]) {
    try {
      await updateLearningPath(await getFirestoreForUser(), userId, internship.id, { ...path, status });
      await pathsQuery.refetch();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "The learning path could not be updated.");
    }
  }

  async function archiveSelectedSkill() {
    if (!selectedSkill) return;
    try {
      await setSkillArchived(await getFirestoreForUser(), userId, internship.id, selectedSkill, !selectedSkill.archived);
      setSelectedSkillId(null);
      await refreshAll();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "The skill could not be archived.");
    }
  }

  async function removeLearningActivity(activity: LearningActivity) {
    if (!await confirm({
      title: "Delete learning activity?",
      message: `“${activity.title}” will be permanently deleted.`,
      confirmLabel: "Delete activity",
      tone: "danger"
    })) return;
    try {
      await deleteLearningActivity(await getFirestoreForUser(), userId, internship.id, activity);
      setSuccessMessage("Learning activity deleted.");
      await refreshAll();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "The learning activity could not be deleted.");
    }
  }

  async function removeSkillEvidence(evidence: SkillEvidence) {
    if (!selectedSkill || !await confirm({
      title: "Remove linked evidence?",
      message: `“${evidence.title}” will be unlinked from this skill. The original record will remain.`,
      confirmLabel: "Remove link",
      tone: "danger"
    })) return;
    try {
      await deleteSkillEvidence(await getFirestoreForUser(), userId, internship.id, selectedSkill.id, evidence.id);
      setSuccessMessage("Evidence link removed.");
      await refreshAll();
      await detailEvidenceQuery.refetch();
    } catch (reason) {
      await Promise.all([
        detailEvidenceQuery.refetch(),
        overviewSummaryQuery.refetch(),
        refreshAll()
      ]).catch(() => undefined);
      setActionError(reason instanceof Error ? reason.message : "The evidence link could not be removed.");
    }
  }

  const isLoading = skillsQuery.isLoading || activitiesQuery.isLoading || pathsQuery.isLoading;
  const loadError = skillsQuery.error ?? activitiesQuery.error ?? pathsQuery.error;

  return (
    <section className="skills-workspace" aria-label="Skills and learning workspace">
      <div className="skills-workspace__toolbar">
        <p className="skills-self-assessment-note"><Sparkles size={14} aria-hidden="true" /> Proficiency is self-assessed, never inferred from hours.</p>
      </div>

      {actionError && <div className="skills-alert" role="alert">{actionError}<button type="button" onClick={() => setActionError("")} aria-label="Dismiss error"><X size={15} /></button></div>}
      {successMessage && <p className="skills-success" role="status">{successMessage}</p>}
      {(overviewSummaryQuery.error || activityCountQuery.error) && (
        <div className="skills-alert" role="alert">
          Some summary totals could not be loaded.
          <button type="button" onClick={() => void Promise.all([overviewSummaryQuery.refetch(), activityCountQuery.refetch()])}>Retry totals</button>
        </div>
      )}

      <div className="skills-metrics" aria-label="Skills and learning summary">
        <Metric label="Skills tracked" value={trackedCount} detail="across your categories" Icon={GraduationCap} />
        <Metric label="Actively learning" value={activelyLearning ?? "—"} detail="learning or practising" Icon={TrendingUp} />
        <Metric label="Learning activities" value={activityCount} detail="all recorded activities" Icon={Clock3} />
        <Metric label="Skills with evidence" value={demonstrated ?? "—"} detail="linked original records" Icon={Check} />
      </div>

      <div className="skills-tabs" role="tablist" aria-label="Skills workspace sections">
        {([
          ["overview", "Skills", trackedCount],
          ["activities", "Learning activities", activityCount],
          ["roadmaps", "Learning paths", String(paths.length)],
          ["analytics", "Insights", ""]
        ] as Array<[WorkspaceTab, string, string]>).map(([id, label, count]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            <span>{label}</span>
            {count && <span className="skills-tab-count">{count}</span>}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="skills-loading" role="status" aria-label="Loading skills and learning">
          <span /><span /><span />
        </div>
      ) : loadError ? (
        <div className="skills-empty skills-empty--error" role="alert">
          <h2>Skills data could not be loaded</h2>
          <p>{loadError instanceof Error ? loadError.message : "Check your connection and try again."}</p>
          <button type="button" className="skills-button" onClick={() => void Promise.all([skillsQuery.refetch(), activitiesQuery.refetch(), pathsQuery.refetch()])}>Retry</button>
        </div>
      ) : (
        <>
          {tab === "overview" && (
            <SkillsOverview
              skills={filteredSkills}
              allSkills={allSkills}
              categories={categoryOptions}
              search={search}
              categoryFilter={categoryFilter}
              statusFilter={statusFilter}
              view={view}
              showArchived={showArchived}
              hasNextPage={!allSkillsQuery.data && skillsQuery.hasNextPage}
              loadingMore={skillsQuery.isFetchingNextPage}
              filterLoading={isFilteringSkills && allSkillsQuery.isLoading}
              filterError={allSkillsQuery.error?.message ?? ""}
              onSearchChange={setSearch}
              onCategoryChange={setCategoryFilter}
              onCategoryFocus={() => setLoadAllSkills(true)}
              onStatusChange={setStatusFilter}
              onViewChange={setView}
              onArchiveToggle={setShowArchived}
              onLoadMore={() => void skillsQuery.fetchNextPage()}
              onRetrySearch={() => void allSkillsQuery.refetch()}
              onOpen={(skill) => { setSelectedSkillId(skill.id); setDetailTab("overview"); }}
              onEdit={(skill) => { setEditingSkillId(skill.id); setForm("skill"); }}
              onCreate={() => setForm("skill")}
            />
          )}
          {tab === "activities" && (
            <ActivityList
              activities={activities}
              skills={allSkills}
              hasNextPage={activitiesQuery.hasNextPage}
              loadingMore={activitiesQuery.isFetchingNextPage}
              onLoadMore={() => void activitiesQuery.fetchNextPage()}
              onCreate={() => { setEditingActivityId(null); setForm("activity"); }}
              onEdit={(activity) => { setEditingActivityId(activity.id); setForm("activity"); }}
              onDelete={(activity) => void removeLearningActivity(activity)}
            />
          )}
          {tab === "roadmaps" && (
            <LearningPathList
              paths={paths}
              skills={allSkills}
              onCreate={() => { setEditingPathId(null); setForm("path"); }}
              onEdit={(path) => { setEditingPathId(path.id); setForm("path"); }}
              onStatusChange={(path, status) => void changePathStatus(path, status)}
              onMilestoneChange={(path, index, status) => void changeMilestone(path, index, status)}
            />
          )}
          {tab === "analytics" && (
            <LearningAnalytics
              period={period}
              onPeriodChange={setPeriod}
              range={periodRange}
              skills={analyticsSkills}
              activities={analyticsActivities}
              categories={skillCategories}
              learningMinutes={learningMinutes}
              activityTypes={activityTypes}
              proficiencyDistribution={proficiencyDistribution}
              maxActivityType={maxActivityType}
              maxProficiency={maxProficiency}
              loading={analyticsQuery.isLoading || analyticsSkillsQuery.isLoading}
              error={analyticsQuery.error?.message ?? analyticsSkillsQuery.error?.message ?? ""}
              onRetry={() => void Promise.all([analyticsQuery.refetch(), analyticsSkillsQuery.refetch()])}
            />
          )}
        </>
      )}

      {selectedSkill && (
        <SkillDetail
          skill={selectedSkill}
          detailTab={detailTab}
          onTabChange={setDetailTab}
          activities={selectedActivities}
          assessments={detailAssessmentsQuery.data?.pages.flatMap((page) => page.items) ?? []}
          hasMoreAssessments={detailAssessmentsQuery.hasNextPage}
          loadingMoreAssessments={detailAssessmentsQuery.isFetchingNextPage}
          onLoadMoreAssessments={() => void detailAssessmentsQuery.fetchNextPage()}
          evidence={detailEvidenceQuery.data?.pages.flatMap((page) => page.items) ?? []}
          hasMoreEvidence={detailEvidenceQuery.hasNextPage}
          loadingMoreEvidence={detailEvidenceQuery.isFetchingNextPage}
          onLoadMoreEvidence={() => void detailEvidenceQuery.fetchNextPage()}
          detailLoading={detailTab === "history" ? detailAssessmentsQuery.isLoading : detailEvidenceQuery.isLoading}
          detailError={detailTab === "history"
            ? detailAssessmentsQuery.error?.message ?? ""
            : detailEvidenceQuery.error?.message ?? ""}
          onClose={() => setSelectedSkillId(null)}
          onAssess={() => setForm("assessment")}
          onAddEvidence={() => setForm("evidence")}
          onDeleteEvidence={(evidence) => void removeSkillEvidence(evidence)}
          onEdit={() => { setEditingSkillId(selectedSkill.id); setForm("skill"); }}
          onArchive={() => void archiveSelectedSkill()}
          onLogActivity={() => { setEditingActivityId(null); setForm("activity"); }}
          onRetryDetail={() => void Promise.all([detailAssessmentsQuery.refetch(), detailEvidenceQuery.refetch()])}
        />
      )}

      {form && (
        <SkillsFormDialog
          form={form}
          editingSkill={editingSkillId ? allSkills.find((skill) => skill.id === editingSkillId) ?? null : null}
          editingActivity={editingActivityId ? activities.find((activity) => activity.id === editingActivityId) ?? null : null}
          editingPath={editingPathId ? paths.find((path) => path.id === editingPathId) ?? null : null}
          selectedSkill={selectedSkill}
          skills={allSkills}
          learningPaths={paths}
          today={today}
          saving={saving}
          skillOptionsLoading={(form === "activity" || form === "path") && allSkillsQuery.isLoading}
          skillOptionsError={(form === "activity" || form === "path") ? allSkillsQuery.error?.message ?? "" : ""}
          onRetrySkillOptions={() => void allSkillsQuery.refetch()}
          onClose={() => { setForm(null); setEditingSkillId(null); setEditingActivityId(null); setEditingPathId(null); setActionError(""); }}
          onSubmit={submitForm}
        />
      )}
    </section>
  );
}

function SkillsOverview({
  skills,
  allSkills,
  categories,
  search,
  categoryFilter,
  statusFilter,
  view,
  showArchived,
  hasNextPage,
  loadingMore,
  filterLoading,
  filterError,
  onSearchChange,
  onCategoryChange,
  onCategoryFocus,
  onStatusChange,
  onViewChange,
  onArchiveToggle,
  onLoadMore,
  onRetrySearch,
  onOpen,
  onEdit,
  onCreate
}: {
  skills: SkillRecord[];
  allSkills: SkillRecord[];
  categories: string[];
  search: string;
  categoryFilter: string;
  statusFilter: string;
  view: SkillView;
  showArchived: boolean;
  hasNextPage: boolean;
  loadingMore: boolean;
  filterLoading: boolean;
  filterError: string;
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onCategoryFocus: () => void;
  onStatusChange: (value: string) => void;
  onViewChange: (value: SkillView) => void;
  onArchiveToggle: (value: boolean) => void;
  onLoadMore: () => void;
  onRetrySearch: () => void;
  onOpen: (skill: SkillRecord) => void;
  onEdit: (skill: SkillRecord) => void;
  onCreate: () => void;
}) {
  return (
    <div className="skills-section">
      {skills.length > 0 && (
        <div className="skills-section-heading">
          <h2>Skills</h2>
          <button type="button" className="skills-button skills-button--primary" onClick={onCreate}><Plus size={15} /> Add skill</button>
        </div>
      )}
      {(allSkills.length > 0 || search || categoryFilter !== "all" || statusFilter !== "all" || showArchived) && (
        <div className="skills-filter-bar">
          <label className="skills-search"><Search size={16} aria-hidden="true" /><input value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Search skills" aria-label="Search skills" /></label>
          <div className="skills-filter-control" onFocus={onCategoryFocus}>
            <AppSelect className="skills-select" value={categoryFilter} onChange={(event) => onCategoryChange(event.target.value)} aria-label="Filter by category">
              <option value="all">All categories</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}
            </AppSelect>
          </div>
          <div className="skills-filter-control">
            <AppSelect className="skills-select" value={statusFilter} onChange={(event) => onStatusChange(event.target.value)} aria-label="Filter by learning status">
              <option value="all">All statuses</option>{Object.entries(learningStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </AppSelect>
          </div>
          <div className="skills-view-switch" role="group" aria-label="Skill view">
            <button type="button" aria-pressed={view === "cards"} aria-label="Card view" title="Card view" onClick={() => onViewChange("cards")}><LayoutGrid size={16} /></button>
            <button type="button" aria-pressed={view === "list"} aria-label="List view" title="List view" onClick={() => onViewChange("list")}><List size={16} /></button>
            <button type="button" aria-pressed={view === "map"} aria-label="Skill map view" title="Skill map view" onClick={() => onViewChange("map")}><Sparkles size={16} /></button>
          </div>
          <label className="skills-archive-toggle">
            <input type="checkbox" checked={showArchived} onChange={(event) => onArchiveToggle(event.target.checked)} />
            Include archived
          </label>
        </div>
      )}
      {(allSkills.length > 0 || search || categoryFilter !== "all" || statusFilter !== "all" || showArchived) && (
        <div className="skills-result-bar">
          <p className="skills-result-count" aria-live="polite">{skills.length} shown · {allSkills.filter((skill) => !skill.archived).length}{hasNextPage ? "+" : ""} active skills{hasNextPage ? " loaded" : ""}</p>
          {(search || categoryFilter !== "all" || statusFilter !== "all" || showArchived) && (
            <button
              type="button"
              className="skills-clear-filters"
              onClick={() => {
                onSearchChange("");
                onCategoryChange("all");
                onStatusChange("all");
                onArchiveToggle(false);
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      )}
      {filterLoading ? <p className="skills-chart-empty" role="status">Searching all skills…</p>
        : filterError ? <div className="skills-empty skills-empty--error" role="alert"><p>{filterError}</p><button className="skills-button" type="button" onClick={onRetrySearch}>Retry search</button></div>
          : !skills.length ? (
        <div className="skills-empty">
          <span className="skills-empty__icon"><GraduationCap size={22} /></span>
          <h2>{allSkills.length || search || categoryFilter !== "all" || statusFilter !== "all" ? "No skills match these filters" : "Build your skills profile"}</h2>
          <p>{allSkills.length || search || categoryFilter !== "all" || statusFilter !== "all"
            ? "Clear the filters or add a new skill to continue."
            : "Start with one ability you want to develop during this internship."}</p>
          {!allSkills.length && !search && categoryFilter === "all" && statusFilter === "all" && (
            <ol className="skills-empty__steps" aria-label="How to build your skills profile">
              <li><strong>1</strong><span>Add a skill</span></li>
              <li><strong>2</strong><span>Set your target</span></li>
              <li><strong>3</strong><span>Link your evidence</span></li>
            </ol>
          )}
          <button type="button" className="skills-button skills-button--primary" onClick={onCreate}><Plus size={15} /> Add a skill</button>
        </div>
      ) : view === "map" ? (
        <div className="skills-map">
          {groupSkillsByCategory(skills).map(([category, items]) => (
            <section key={category} className="skills-map__group">
              <h3>{category}<span>{items.length}</span></h3>
              {items.map((skill) => <button key={skill.id} type="button" onClick={() => onOpen(skill)}><span>{skill.name}</span><LevelDots level={skill.currentLevel} /><small>{levelNames[skill.currentLevel]}</small></button>)}
            </section>
          ))}
        </div>
      ) : (
        <div className={view === "list" ? "skills-list" : "skills-grid"}>
          {skills.map((skill) => (
            <SkillCard key={skill.id} skill={skill} compact={view === "list"} onOpen={() => onOpen(skill)} onEdit={() => onEdit(skill)} />
          ))}
        </div>
      )}
      {hasNextPage && <button className="skills-button skills-load-more" type="button" onClick={onLoadMore} disabled={loadingMore}>{loadingMore ? "Loading…" : "Load more skills"}</button>}
    </div>
  );
}

function SkillCard({ skill, compact, onOpen, onEdit }: {
  skill: SkillRecord;
  compact: boolean;
  onOpen: () => void;
  onEdit: () => void;
}) {
  return (
    <article className={`skills-card${compact ? " skills-card--compact" : ""}${skill.archived ? " is-archived" : ""}`}>
      <button className="skills-card__main" type="button" onClick={onOpen} aria-label={`Open ${skill.name} skill details`}>
        <span className="skills-card__topline"><span className="skills-category">{skill.category}</span><span className={`skills-status status-${skill.status}`}>{learningStatusLabels[skill.status]}</span></span>
        <strong>{skill.name}</strong>
        {skill.description && <span className="skills-card__description">{skill.description}</span>}
        <span className="skills-level-summary"><span><small>Current</small><b>{levelNames[skill.currentLevel]}</b></span><ChevronRight size={14} aria-hidden="true" /><span><small>Target</small><b>{levelNames[skill.targetLevel]}</b></span></span>
        <span className="skills-level-track" role="progressbar" aria-label={`${skill.name} self-assessed proficiency`} aria-valuenow={skill.currentLevel} aria-valuemin={0} aria-valuemax={5}><i style={{ width: `${skill.currentLevel * 20}%` }} /></span>
        <span className="skills-card__footer"><span>{skill.lastPractisedDate ? `Practised ${formatDate(skill.lastPractisedDate)}` : "Not practised yet"}</span><span>{skill.evidenceCount} evidence</span></span>
      </button>
      <button className="skills-card__edit" type="button" onClick={onEdit} aria-label={`Edit ${skill.name}`}>Edit</button>
    </article>
  );
}

function ActivityList({
  activities,
  skills,
  hasNextPage,
  loadingMore,
  onLoadMore,
  onCreate,
  onEdit,
  onDelete
}: {
  activities: LearningActivity[];
  skills: SkillRecord[];
  hasNextPage: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onCreate: () => void;
  onEdit: (activity: LearningActivity) => void;
  onDelete: (activity: LearningActivity) => void;
}) {
  const skillNames = new Map(skills.map((skill) => [skill.id, skill.name]));
  return (
    <div className="skills-section">
      <div className="skills-section-heading"><div><h2>Learning activities</h2><p>Record learning without treating time spent as proof of proficiency.</p></div>{activities.length > 0 && <button className="skills-button skills-button--primary" type="button" onClick={onCreate}><Plus size={15} /> Log activity</button>}</div>
      {!activities.length ? <EmptyInline title="No learning activities yet" detail="Log a course, exercise, research session, or another learning experience." onAction={onCreate} action="Log learning" /> : (
        <div className="skills-activity-list">
          {activities.map((activity) => (
            <article key={activity.id} className="skills-activity">
              <span className="skills-activity__icon"><BookOpen size={17} /></span>
              <div className="skills-activity__content">
                <div className="skills-activity__heading"><strong>{activity.title}</strong><time>{formatDate(activity.activityDate)}</time></div>
                <p>{activity.description || activity.keyTakeaways || "Learning activity"}</p>
                <div className="skills-activity__meta">
                  <span>{formatActivityType(activity)}</span>
                  {activity.durationMinutes > 0 && <span>{formatDuration(activity.durationMinutes)}</span>}
                  {activity.skillIds.map((id) => <span className="skills-chip" key={id}>{skillNames.get(id) ?? "Skill"}</span>)}
                  {activity.linkedTaskIds.map((id) => <span className="skills-chip skills-chip--link" key={id}>Task · {id}</span>)}
                  {activity.linkedJournalDates.map((date) => <span className="skills-chip skills-chip--link" key={date}>Journal · {formatDate(date)}</span>)}
                </div>
                {activity.practicalApplication && <p className="skills-activity__application"><b>Applied:</b> {activity.practicalApplication}</p>}
                {activity.resourceUrl && <a className="skills-resource-link" href={activity.resourceUrl} target="_blank" rel="noreferrer">Open learning resource <ArrowUpRight size={13} /></a>}
              </div>
              <div className="skills-activity__actions">
                <button className="skills-button" type="button" onClick={() => onEdit(activity)} aria-label={`Edit ${activity.title}`}>Edit</button>
                <button className="skills-button skills-button--quiet" type="button" onClick={() => onDelete(activity)} aria-label={`Delete ${activity.title}`}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}
      {hasNextPage && <button className="skills-button skills-load-more" type="button" disabled={loadingMore} onClick={onLoadMore}>{loadingMore ? "Loading…" : "Load more activities"}</button>}
    </div>
  );
}

function LearningPathList({
  paths,
  skills,
  onCreate,
  onEdit,
  onStatusChange,
  onMilestoneChange
}: {
  paths: LearningPath[];
  skills: SkillRecord[];
  onCreate: () => void;
  onEdit: (path: LearningPath) => void;
  onStatusChange: (path: LearningPath, status: LearningPath["status"]) => void;
  onMilestoneChange: (path: LearningPath, index: number, status: LearningPath["milestones"][number]["status"]) => void;
}) {
  const skillNames = new Map(skills.map((skill) => [skill.id, skill.name]));
  const [showArchived, setShowArchived] = useState(false);
  const visiblePaths = paths.filter((path) => showArchived || path.status !== "archived");
  return (
    <div className="skills-section">
      <div className="skills-section-heading"><div><h2>Learning paths</h2><p>Organise objectives and milestones around skills you want to develop.</p></div>{paths.length > 0 && <div className="skills-path-actions"><label className="skills-archive-toggle"><input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />Show archived</label><button className="skills-button skills-button--primary" type="button" onClick={onCreate}><Plus size={15} /> Create path</button></div>}</div>
      {!visiblePaths.length ? <EmptyInline title={paths.length ? "No active learning paths" : "Create your first learning path"} detail={paths.length ? "Archived paths are hidden. Include archived paths to review them." : "A learning path helps you decide what to practise next; it does not host courses."} onAction={paths.length ? () => setShowArchived(true) : onCreate} action={paths.length ? "Show archived" : "Create learning path"} /> : (
        <div className="skills-path-grid">
          {visiblePaths.map((path) => {
            const completed = path.milestones.filter((milestone) => milestone.status === "completed").length;
            const progress = path.milestones.length ? Math.round((completed / path.milestones.length) * 100) : path.status === "completed" ? 100 : 0;
            return (
              <article className="skills-path-card" key={path.id}>
                <div className="skills-path-card__header"><span className={`skills-path-status status-${path.status}`}>{path.status}</span>{path.targetDate && <time>Target {formatDate(path.targetDate)}</time>}</div>
                <div className="skills-path-card__actions">
                  <button className="skills-button" type="button" onClick={() => onEdit(path)}>Edit path</button>
                  {path.status !== "completed" && path.status !== "archived" && <button className="skills-button" type="button" onClick={() => onStatusChange(path, path.status === "paused" ? "active" : "paused")}>{path.status === "paused" ? "Resume" : "Pause"}</button>}
                  {path.status !== "archived" && <button className="skills-button skills-button--quiet" type="button" onClick={() => onStatusChange(path, "archived")}>Archive</button>}
                  {path.status === "archived" && <button className="skills-button" type="button" onClick={() => onStatusChange(path, "active")}>Restore</button>}
                </div>
                <h3>{path.title}</h3>
                <p>{path.description || "A focused plan for continued development."}</p>
                <div className="skills-path-skills">{path.skillIds.map((id) => <span className="skills-chip" key={id}>{skillNames.get(id) ?? "Skill"}</span>)}</div>
                <div className="skills-path-progress"><div><span>Milestones completed</span><b>{completed}/{path.milestones.length}</b></div><span role="progressbar" aria-label={`${path.title} milestone progress`} aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${progress}%` }} /></span></div>
                {!!path.objectives.length && <div className="skills-path-objectives"><b>Objectives</b><ul>{path.objectives.slice(0, 3).map((objective) => <li key={objective}>{objective}</li>)}</ul></div>}
                {!!path.resources.length && <div className="skills-path-resources"><b>Resources</b><ul>{path.resources.map((resource) => <li key={resource}><a href={resource} target="_blank" rel="noreferrer">{resource}</a></li>)}</ul></div>}
                {path.completionCriteria && <div className="skills-path-criteria"><b>Completion criteria</b><p>{path.completionCriteria}</p></div>}
                <div className="skills-path-milestones">
                  {path.milestones.map((milestone, index) => (
                    <label key={`${milestone.title}-${index}`} className={milestone.status === "completed" ? "is-complete" : ""}>
                      <span>{milestone.title}</span>
                      {milestone.targetDate && <time>{formatDate(milestone.targetDate)}</time>}
                      <AppSelect className="skills-select" value={milestone.status} aria-label={`Status for milestone ${milestone.title}`} onChange={(event) => onMilestoneChange(path, index, event.target.value as LearningPath["milestones"][number]["status"])}>
                        <option value="upcoming">Upcoming</option><option value="inProgress">In progress</option><option value="blocked">Blocked</option><option value="completed">Completed</option>
                      </AppSelect>
                    </label>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function LearningAnalytics({
  period,
  onPeriodChange,
  range,
  skills,
  activities,
  categories,
  learningMinutes,
  activityTypes,
  proficiencyDistribution,
  maxActivityType,
  maxProficiency,
  loading,
  error,
  onRetry
}: {
  period: AnalyticsPeriod;
  onPeriodChange: (period: AnalyticsPeriod) => void;
  range: { start: string; end: string };
  skills: SkillRecord[];
  activities: LearningActivity[];
  categories: Array<{ category: string; count: number }>;
  learningMinutes: number;
  activityTypes: Array<{ value: string; label: string; count: number }>;
  proficiencyDistribution: Array<{ level: number; count: number }>;
  maxActivityType: number;
  maxProficiency: number;
  loading: boolean;
  error: string;
  onRetry: () => void;
}) {
  const activeSkills = skills.filter((skill) => !skill.archived);
  const gap = activeSkills.reduce((sum, skill) => sum + Math.max(0, skill.targetLevel - skill.currentLevel), 0);
  const weeklyTotals = new Map<string, number>();
  activities.forEach((activity) => {
    const date = new Date(`${activity.activityDate}T00:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    const week = date.toISOString().slice(0, 10);
    weeklyTotals.set(week, (weeklyTotals.get(week) ?? 0) + activity.durationMinutes);
  });
  const weeklyTrend = [...weeklyTotals.entries()].sort(([left], [right]) => left.localeCompare(right)).slice(-8);
  const maxWeeklyMinutes = Math.max(1, ...weeklyTrend.map(([, minutes]) => minutes));
  const maxCategoryCount = Math.max(1, ...categories.map((item) => item.count));
  return (
    <div className="skills-section">
      <div className="skills-section-heading skills-analytics-heading"><div><h2>Learning insights</h2><p>Based on recorded learning and explicit self-assessments—not an automatic score.</p></div><AppSelect className="skills-select" value={period} onChange={(event) => onPeriodChange(event.target.value as AnalyticsPeriod)} aria-label="Analytics date range"><option value="week">This week</option><option value="month">This month</option><option value="internship">Internship to date</option></AppSelect></div>
      {loading ? <p role="status">Loading complete learning history…</p> : error
        ? <p role="alert">{error} <button className="skills-button" type="button" onClick={onRetry}>Retry insights</button></p>
        : <>
      <p className="skills-period-note">Showing {formatDate(range.start)} – {formatDate(range.end)} · all {activities.length} matching activity record{activities.length === 1 ? "" : "s"}.</p>
      <div className="skills-analytics-summary">
        <div><small>Learning time recorded</small><strong>{formatDuration(learningMinutes)}</strong></div>
        <div><small>Activities in range</small><strong>{activities.length}</strong></div>
        <div><small>Current vs target gap</small><strong>{gap} level{gap === 1 ? "" : "s"}</strong></div>
      </div>
      <div className="skills-analytics-grid">
        <section className="skills-chart-panel"><h3>Proficiency distribution</h3><p>Current self-assessed level across active skills.</p>{proficiencyDistribution.map(({ level, count }) => <div className="skills-bar-row" key={level}><span>{levelNames[level]}</span><span><i style={{ width: `${count / maxProficiency * 100}%` }} /></span><b>{count}</b></div>)}</section>
        <section className="skills-chart-panel"><h3>Learning activity mix</h3><p>Activity types recorded in the selected range.</p>{activityTypes.filter((item) => item.count > 0).length ? activityTypes.map(({ value, label, count }) => <div className="skills-bar-row" key={value}><span>{label}</span><span><i style={{ width: `${count / maxActivityType * 100}%` }} /></span><b>{count}</b></div>) : <p className="skills-chart-empty">No activity records in this range yet.</p>}</section>
        <section className="skills-chart-panel"><h3>Skills by category</h3><p>Active tracked skills across all categories.</p>{categories.length ? categories.map(({ category, count }) => <div className="skills-bar-row" key={category}><span>{category}</span><span><i style={{ width: `${count / maxCategoryCount * 100}%` }} /></span><b>{count}</b></div>) : <p className="skills-chart-empty">Add skills to see category distribution.</p>}</section>
      </div>
      <section className="skills-chart-panel skills-chart-panel--wide"><h3>Current compared with target</h3><p>Targets are user-selected and do not change automatically.</p>
        {activeSkills.length ? activeSkills.slice(0, 12).map((skill) => <div className="skills-target-row" key={skill.id}><span>{skill.name}</span><span className="skills-target-track"><i style={{ width: `${skill.currentLevel * 20}%` }} /><b style={{ left: `${skill.targetLevel * 20}%` }} /></span><small>{levelNames[skill.currentLevel]} → {levelNames[skill.targetLevel]}</small></div>) : <p className="skills-chart-empty">Add skills to compare current and target levels.</p>}
      </section>
      <section className="skills-chart-panel skills-chart-panel--wide"><h3>Weekly learning-time trend</h3><p>Hours from recorded activities, grouped by Monday-starting week.</p>
        {weeklyTrend.length ? weeklyTrend.map(([week, minutes]) => <div className="skills-bar-row" key={week}><span>{formatDate(week)}</span><span><i style={{ width: `${minutes / maxWeeklyMinutes * 100}%` }} /></span><b>{formatDuration(minutes)}</b></div>) : <p className="skills-chart-empty">No learning time recorded in this period yet.</p>}
      </section>
        </>}
    </div>
  );
}

function AssessmentTrendChart({ assessments }: { assessments: SkillAssessment[] }) {
  const ordered = [...assessments].sort((left, right) =>
    left.assessedDate.localeCompare(right.assessedDate) || left.createdAt - right.createdAt
  );
  const points = ordered.map((assessment, index) => {
    const x = ordered.length === 1 ? 150 : 16 + (index / (ordered.length - 1)) * 268;
    const y = 100 - (assessment.currentLevel / 5) * 80;
    return { x, y, assessment };
  });
  return (
    <section className="skills-chart-panel skills-chart-panel--wide">
      <h3>Self-assessment history</h3>
      <p>Current level recorded at each assessment; only loaded history is shown.</p>
      <svg className="skills-assessment-trend" viewBox="0 0 300 120" role="img" aria-label={`Self-assessed proficiency trend across ${ordered.length} loaded assessments`}>
        {[1, 2, 3, 4, 5].map((level) => <line key={level} x1="10" x2="290" y1={100 - (level / 5) * 80} y2={100 - (level / 5) * 80} className="skills-assessment-trend__grid" />)}
        {points.length > 1 && <polyline points={points.map(({ x, y }) => `${x},${y}`).join(" ")} className="skills-assessment-trend__line" />}
        {points.map(({ x, y, assessment }) => <circle key={assessment.id} cx={x} cy={y} r="4" className="skills-assessment-trend__point"><title>{`${formatDate(assessment.assessedDate)}: ${levelNames[assessment.currentLevel]}`}</title></circle>)}
      </svg>
      <div className="skills-assessment-trend__labels"><span>{levelNames[1]}</span><span>{levelNames[5]}</span></div>
    </section>
  );
}

function SkillDetail({
  skill,
  detailTab,
  onTabChange,
  activities,
  assessments,
  hasMoreAssessments,
  loadingMoreAssessments,
  onLoadMoreAssessments,
  evidence,
  hasMoreEvidence,
  loadingMoreEvidence,
  onLoadMoreEvidence,
  detailLoading,
  detailError,
  onClose,
  onAssess,
  onAddEvidence,
  onDeleteEvidence,
  onEdit,
  onArchive,
  onLogActivity,
  onRetryDetail
}: {
  skill: SkillRecord;
  detailTab: DetailTab;
  onTabChange: (tab: DetailTab) => void;
  activities: LearningActivity[];
  assessments: SkillAssessment[];
  hasMoreAssessments: boolean;
  loadingMoreAssessments: boolean;
  onLoadMoreAssessments: () => void;
  evidence: SkillEvidence[];
  hasMoreEvidence: boolean;
  loadingMoreEvidence: boolean;
  onLoadMoreEvidence: () => void;
  detailLoading: boolean;
  detailError: string;
  onClose: () => void;
  onAssess: () => void;
  onAddEvidence: () => void;
  onDeleteEvidence: (evidence: SkillEvidence) => void;
  onEdit: () => void;
  onArchive: () => void;
  onLogActivity: () => void;
  onRetryDetail: () => void;
}) {
  const practicalEvidence = evidence.filter((item) => ["task", "journal", "project", "goal", "deliverable", "feedback"].includes(item.sourceType));
  const visibleEvidence = detailTab === "practical" ? practicalEvidence : evidence;
  return (
    <div className="skills-overlay skills-overlay--form" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="skills-detail-drawer" role="dialog" aria-modal="true" aria-labelledby="skills-detail-title">
        <header className="skills-detail-header"><div><span className="skills-category">{skill.category}</span><h2 id="skills-detail-title">{skill.name}</h2><p>{learningStatusLabels[skill.status]} · Self-assessed</p></div><button type="button" aria-label="Close skill details" onClick={onClose}><X size={19} /></button></header>
        <div className="skills-detail-levels">
          <div><small>Current self-assessment</small><strong>{levelNames[skill.currentLevel]}</strong><LevelDots level={skill.currentLevel} /></div>
          <div><small>Target</small><strong>{levelNames[skill.targetLevel]}</strong><span>Starting level: {levelNames[skill.startingLevel]}</span></div>
        </div>
        <p className="skills-self-assessment-note skills-self-assessment-note--drawer">Self-assessments are personal reflections, not verified qualifications.</p>
        <div className="skills-detail-actions"><button type="button" className="skills-button skills-button--primary" onClick={onAssess}><TrendingUp size={15} /> Update assessment</button><button type="button" className="skills-button" onClick={onEdit}>Edit skill</button><button type="button" className="skills-button skills-button--quiet" onClick={onArchive}>{skill.archived ? "Restore" : "Archive"}</button></div>
        <div className="skills-detail-tabs" role="tablist" aria-label={`${skill.name} details`}>
          {detailTabs.map((item) => <button key={item.id} type="button" role="tab" aria-selected={detailTab === item.id} onClick={() => onTabChange(item.id)}>{item.label}</button>)}
        </div>
        <div className="skills-detail-content">
          {detailTab === "overview" && <div className="skills-detail-overview"><p>{skill.description || "Add a short description of what this skill means for your internship."}</p><div className="skills-detail-stat"><span>Last practised</span><b>{skill.lastPractisedDate ? formatDate(skill.lastPractisedDate) : "Not yet recorded"}</b></div><div className="skills-detail-stat"><span>Linked evidence</span><b>{skill.evidenceCount} record{skill.evidenceCount === 1 ? "" : "s"}</b></div><div className="skills-detail-stat"><span>Last assessed</span><b>{skill.lastAssessedDate ? formatDate(skill.lastAssessedDate) : "Not assessed"}</b></div><h3>Five-level self-assessment</h3><ol>{levelNames.slice(1).map((name, index) => <li key={name}><b>{index + 1}. {name}</b><span>{levelDescriptions[index]}</span></li>)}</ol></div>}
          {detailTab === "activities" && <div className="skills-detail-activities">{activities.length ? activities.map((activity) => <article key={activity.id}><time>{formatDate(activity.activityDate)} · {formatDuration(activity.durationMinutes)}</time><strong>{activity.title}</strong><p>{activity.practicalApplication || activity.keyTakeaways || activity.description}</p></article>) : <EmptyInline title="No activities for this skill" detail="Log a learning session and associate this skill." onAction={onLogActivity} action="Log learning" />}</div>}
          {(detailTab === "evidence" || detailTab === "practical") && <div className="skills-evidence-panel"><div className="skills-section-heading"><div><h3>{detailTab === "practical" ? "Practical experience" : "Evidence"}</h3><p>Linked references stay connected to their original records.</p></div><button className="skills-button" type="button" onClick={onAddEvidence}><Plus size={14} /> Link evidence</button></div>{detailLoading ? <p role="status">Loading linked evidence…</p> : detailError ? <p role="alert">{detailError} <button className="skills-button" type="button" onClick={onRetryDetail}>Retry</button></p> : visibleEvidence.length ? <>{visibleEvidence.map((item) => <EvidenceCard evidence={item} key={item.id} onDelete={() => onDeleteEvidence(item)} />)}{hasMoreEvidence && <button className="skills-button skills-load-more" type="button" onClick={onLoadMoreEvidence} disabled={loadingMoreEvidence}>{loadingMoreEvidence ? "Loading…" : "Load more evidence"}</button>}</> : <EmptyInline title={detailTab === "practical" ? "No practical evidence linked" : "No evidence linked yet"} detail="Link a task, journal entry, project, deliverable, feedback, certificate, or resource." onAction={onAddEvidence} action="Link evidence" />}</div>}
          {detailTab === "history" && <div className="skills-history-panel">
            {detailLoading ? <p role="status">Loading assessment history…</p> : detailError
              ? <p role="alert">{detailError} <button className="skills-button" type="button" onClick={onRetryDetail}>Retry</button></p>
              : assessments.length ? <>
                <AssessmentTrendChart assessments={assessments} />
                {assessments.map((assessment) => <article className="skills-assessment-row" key={assessment.id}>
                  <span className="skills-assessment-row__marker" />
                  <div><time>{formatDate(assessment.assessedDate)}</time><strong>{levelNames[assessment.previousLevel]} → {levelNames[assessment.currentLevel]}</strong>
                    <p>{assessment.reason}</p><small>Confidence: {assessment.confidence}/5 · Target: {levelNames[assessment.targetLevel]}</small>
                    {assessment.evidenceIds.length > 0 && <small>Evidence record IDs: {assessment.evidenceIds.join(", ")}</small>}
                  </div>
                </article>)}
                {hasMoreAssessments && <button className="skills-button skills-load-more" type="button" onClick={onLoadMoreAssessments} disabled={loadingMoreAssessments}>{loadingMoreAssessments ? "Loading…" : "Load older assessments"}</button>}
              </> : <EmptyInline title="No assessment history yet" detail="Record an assessment with a reason to begin a development timeline." onAction={onAssess} action="Assess skill" />}
          </div>}
        </div>
      </section>
    </div>
  );
}

function SkillsFormDialog({
  form,
  editingSkill,
  editingActivity,
  editingPath,
  selectedSkill,
  skills,
  learningPaths,
  today,
  saving,
  skillOptionsLoading,
  skillOptionsError,
  onRetrySkillOptions,
  onClose,
  onSubmit
}: {
  form: SkillForm;
  editingSkill: SkillRecord | null;
  editingActivity: LearningActivity | null;
  editingPath: LearningPath | null;
  selectedSkill: SkillRecord | null;
  skills: SkillRecord[];
  learningPaths: LearningPath[];
  today: string;
  saving: boolean;
  skillOptionsLoading: boolean;
  skillOptionsError: string;
  onRetrySkillOptions: () => void;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const title = form === "skill" ? editingSkill ? "Edit skill" : "Add a skill"
    : form === "activity" ? editingActivity ? "Edit learning activity" : "Log learning activity"
      : form === "path" ? editingPath ? "Edit learning path" : "Create learning path"
        : form === "assessment" ? "Update self-assessment" : "Link evidence";
  return (
    <div className="skills-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="skills-form-dialog" role="dialog" aria-modal="true" aria-labelledby="skills-form-title">
        <header><div><span className="skills-form-eyebrow">SKILLS & LEARNING</span><h2 id="skills-form-title">{title}</h2></div><button type="button" aria-label="Close form" onClick={onClose}><X size={18} /></button></header>
        <form onSubmit={onSubmit}>
          {skillOptionsLoading && <p className="skills-form-note" role="status">Loading all available skills before saving…</p>}
          {skillOptionsError && <p className="skills-form-note" role="alert">{skillOptionsError} <button type="button" className="skills-button" onClick={onRetrySkillOptions}>Retry skill list</button></p>}
          {form === "skill" && (
            <>
              <Field label="Skill name" name="name" defaultValue={editingSkill?.name} required maxLength={100} placeholder="e.g. React" />
              <label className="skills-field"><span>Category</span><AppSelect className="skills-input" name="category" defaultValue={editingSkill?.category ?? "Technical"}><option>Technical</option><option>Professional</option><option>Industry-specific</option><option value="custom">Custom category…</option></AppSelect></label>
              <Field label="Custom category (if selected above)" name="customCategory" maxLength={80} defaultValue={editingSkill && !["Technical", "Professional", "Industry-specific"].includes(editingSkill.category) ? editingSkill.category : ""} />
              <Field label="Description" name="description" defaultValue={editingSkill?.description} maxLength={1000} multiline />
              {editingSkill && <p className="skills-form-note">Starting level is preserved as the original baseline: {levelNames[editingSkill.startingLevel]}.</p>}
              <div className="skills-form-grid">
                {!editingSkill && <LevelField label="Starting level" name="startingLevel" value={1} />}
                <LevelField label="Current level" name="currentLevel" value={editingSkill?.currentLevel ?? 1} allowUnassessed={Boolean(editingSkill?.currentLevel === 0)} />
                <LevelField label="Target level" name="targetLevel" value={editingSkill?.targetLevel ?? 3} allowUnassessed={Boolean(editingSkill?.targetLevel === 0)} />
              </div>
              <label className="skills-field"><span>Learning status</span><AppSelect className="skills-input" name="status" defaultValue={editingSkill?.status ?? "learning"}>{Object.entries(learningStatusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</AppSelect></label>
              {!editingSkill ? <><Field label="Assessment date" name="assessmentDate" type="date" defaultValue={today} required /><Field label="Why are you at this level?" name="assessmentReason" maxLength={1000} multiline required /></> : <Field label="Assessment reason (required only when changing current level)" name="assessmentReason" maxLength={1000} multiline />}
              {editingSkill && <label className="skills-field"><span>Confidence (1–5)</span><AppSelect className="skills-input" name="confidence" defaultValue="3">{[1, 2, 3, 4, 5].map((level) => <option value={level} key={level}>{level}</option>)}</AppSelect></label>}
            </>
          )}
          {form === "activity" && (
            <>
              <Field label="Activity title" name="title" defaultValue={editingActivity?.title} required maxLength={160} placeholder="e.g. React state and effects" />
              <label className="skills-field"><span>Activity type</span><AppSelect className="skills-input" name="activityType" defaultValue={editingActivity?.activityType ?? "course"}>{activityTypeOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</AppSelect></label>
              <Field label="Custom activity type (optional)" name="customType" defaultValue={editingActivity?.customType} maxLength={80} />
              <Field label="Description" name="description" defaultValue={editingActivity?.description} maxLength={2000} multiline />
              {editingActivity ? (
                <div className="skills-form-note">
                  <strong>Linked records are kept unchanged while editing.</strong>
                  <p>Date: {formatDate(editingActivity.activityDate)} · Skills: {editingActivity.skillIds.map((id) => skills.find((skill) => skill.id === id)?.name ?? "Skill").join(", ")}</p>
                  <p>Learning path: {learningPaths.find((path) => path.id === editingActivity.learningPathId)?.title ?? "None"}</p>
                  {!!editingActivity.linkedTaskIds.length && <p>Task IDs: {editingActivity.linkedTaskIds.join(", ")}</p>}
                  {!!editingActivity.linkedJournalDates.length && <p>Journal dates: {editingActivity.linkedJournalDates.join(", ")}</p>}
                </div>
              ) : (
                <>
                  <fieldset className="skills-fieldset"><legend>Skills practised (up to 8)</legend>{skills.filter((skill) => !skill.archived).map((skill) => <label key={skill.id}><input type="checkbox" name="skillIds" value={skill.id} defaultChecked={selectedSkill?.id === skill.id} />{skill.name}</label>)}{!skills.some((skill) => !skill.archived) && <p>Add a skill before logging a learning activity.</p>}</fieldset>
                  <label className="skills-field"><span>Learning path (optional)</span><AppSelect className="skills-input" name="learningPathId" defaultValue=""><option value="">No path</option>{learningPaths.filter((path) => path.status !== "archived").map((path) => <option key={path.id} value={path.id}>{path.title}</option>)}</AppSelect></label>
                </>
              )}
              <Field label="Duration (minutes)" name="durationMinutes" type="number" defaultValue={String(editingActivity?.durationMinutes ?? 60)} min="0" max="1440" />
              {!editingActivity && <Field label="Date" name="activityDate" type="date" defaultValue={today} required />}
              <Field label="Learning resource URL (HTTPS)" name="resourceUrl" type="url" defaultValue={editingActivity?.resourceUrl} maxLength={2048} placeholder="https://" />
              <Field label="Key takeaways" name="keyTakeaways" defaultValue={editingActivity?.keyTakeaways} maxLength={3000} multiline />
              <Field label="How did you apply it?" name="practicalApplication" defaultValue={editingActivity?.practicalApplication} maxLength={3000} multiline />
              {!editingActivity && <>
                <Field label="Linked task IDs (one per line)" name="linkedTaskIds" maxLength={2500} multiline />
                <Field label="Linked journal dates (YYYY-MM-DD, one per line)" name="linkedJournalDates" maxLength={250} multiline />
              </>}
            </>
          )}
          {form === "path" && (
            <>
              <Field label="Path title" name="title" defaultValue={editingPath?.title} required maxLength={160} placeholder="e.g. Frontend development" />
              <Field label="Description" name="description" defaultValue={editingPath?.description} maxLength={2000} multiline />
              <Field label="Target date" name="targetDate" type="date" defaultValue={editingPath?.targetDate ?? ""} />
              <fieldset className="skills-fieldset"><legend>Skills in this path (up to 8)</legend>{skills.filter((skill) => !skill.archived).map((skill) => <label key={skill.id}><input type="checkbox" name="skillIds" value={skill.id} defaultChecked={editingPath?.skillIds.includes(skill.id)} />{skill.name}</label>)}</fieldset>
              <Field label="Objectives (one per line)" name="objectives" defaultValue={editingPath?.objectives.join("\n")} maxLength={6000} multiline />
              <Field label="Resource URLs (one HTTPS URL per line)" name="resources" defaultValue={editingPath?.resources.join("\n")} maxLength={10000} multiline />
              <Field label="Milestones (one per line: title | optional YYYY-MM-DD)" name="milestones" defaultValue={editingPath?.milestones.map((milestone) => `${milestone.title}${milestone.targetDate ? ` | ${milestone.targetDate}` : ""}`).join("\n")} maxLength={4000} multiline />
              <Field label="Completion criteria" name="completionCriteria" defaultValue={editingPath?.completionCriteria} maxLength={1000} multiline />
              {editingPath && <label className="skills-field"><span>Status</span><AppSelect className="skills-input" name="status" defaultValue={editingPath.status}><option value="active">Active</option><option value="paused">Paused</option><option value="completed">Completed</option><option value="archived">Archived</option></AppSelect></label>}
            </>
          )}
          {form === "assessment" && selectedSkill && (
            <>
              <p className="skills-form-note">A learning activity will not change this level. Choose the level that best reflects your current ability.</p>
              <div className="skills-form-grid"><LevelField label="Current level" name="currentLevel" value={selectedSkill.currentLevel} /><LevelField label="Target level" name="targetLevel" value={selectedSkill.targetLevel} /></div>
              <Field label="Assessment date" name="assessedDate" type="date" defaultValue={today} required />
              <label className="skills-field"><span>Confidence (1–5)</span><AppSelect className="skills-input" name="confidence" defaultValue="3">{[1, 2, 3, 4, 5].map((level) => <option value={level} key={level}>{level}</option>)}</AppSelect></label>
              <Field label="Reason for this assessment" name="reason" maxLength={1000} multiline required placeholder="What practical work or feedback informed this self-assessment?" />
                  <p className="skills-form-note">Use evidence record IDs shown in this skill's Evidence tab. Each ID is checked before saving.</p>
                  <Field label="Supporting evidence IDs (up to 8, one per line)" name="evidenceIds" maxLength={1040} multiline />
            </>
          )}
          {form === "evidence" && (
            <>
              <p className="skills-form-note">This keeps a reference to the original record. Optional files are stored privately in your account.</p>
              <label className="skills-field"><span>Source type</span><AppSelect className="skills-input" name="sourceType" defaultValue="task">{evidenceTypeOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</AppSelect></label>
              <Field label="Original record ID or URL" name="sourceId" maxLength={128} placeholder="Task, journal, project, or evidence ID" />
              <Field label="Evidence title" name="title" required maxLength={160} />
              <Field label="Date" name="date" type="date" defaultValue={today} required />
              <Field label="What does this demonstrate?" name="description" maxLength={2000} multiline />
              <Field label="HTTPS resource URL (optional)" name="resourceUrl" type="url" maxLength={2048} placeholder="https://" />
              <label className="skills-field"><span>Attachment (optional, max 10 MB)</span><input className="skills-input" type="file" name="attachment" accept="image/jpeg,image/png,image/webp,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" /></label>
              <p className="skills-form-note">Accepted: JPEG, PNG, WebP, PDF, plain text, or DOCX.</p>
            </>
          )}
          <div className="skills-form-actions"><button className="skills-button" type="button" onClick={onClose}>Cancel</button><button className="skills-button skills-button--primary" type="submit" disabled={saving || skillOptionsLoading || Boolean(skillOptionsError)}>{saving ? "Saving…" : skillOptionsLoading ? "Loading skills…" : form === "assessment" ? "Save assessment" : form === "evidence" ? "Link evidence" : (editingActivity && form === "activity") || (editingPath && form === "path") ? "Save changes" : "Save"}</button></div>
        </form>
      </section>
    </div>
  );
}

function Metric({ label, value, detail, Icon }: { label: string; value: string | number; detail: string; Icon: typeof GraduationCap }) {
  return <article className="skills-metric"><span className="skills-metric__icon"><Icon size={17} aria-hidden="true" /></span><div><small>{label}</small><strong>{value}</strong><span>{detail}</span></div></article>;
}

function EvidenceCard({ evidence, onDelete }: { evidence: SkillEvidence; onDelete: () => void }) {
  const [downloadError, setDownloadError] = useState("");

  async function downloadAttachment() {
    if (!evidence.storagePath) return;
    setDownloadError("");
    try {
      const blob = await getSkillEvidenceBlob(evidence.storagePath);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = evidence.fileName || evidence.title;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setDownloadError(reason instanceof Error ? reason.message : "The attachment could not be downloaded.");
    }
  }

  const sourceHref = getEvidenceSourceHref(evidence);
  return <article className="skills-evidence-card"><div><span>{evidenceTypeOptions.find(([value]) => value === evidence.sourceType)?.[1] ?? evidence.sourceType}</span><time>{formatDate(evidence.date)}</time></div><strong>{evidence.title}</strong>{evidence.description && <p>{evidence.description}</p>}{evidence.resourceUrl && <a href={evidence.resourceUrl} target="_blank" rel="noreferrer">Open linked resource <ArrowUpRight size={13} /></a>}{sourceHref ? <a href={sourceHref}>Open original record <ArrowUpRight size={13} /></a> : evidence.sourceId ? <small>Original record · {evidence.sourceId}</small> : null}{evidence.storagePath && <button className="skills-button" type="button" onClick={() => void downloadAttachment()}><Download size={14} /> Download {evidence.fileName || "attachment"}</button>}{downloadError && <p role="alert">{downloadError}</p>}<button className="skills-button skills-button--quiet" type="button" onClick={onDelete} aria-label={`Remove ${evidence.title} evidence`}>Remove evidence link</button></article>;
}

function Field({
  label,
  multiline,
  ...props
}: {
  label: string;
  multiline?: boolean;
  name: string;
  defaultValue?: string;
  required?: boolean;
  maxLength?: number;
  type?: string;
  placeholder?: string;
  min?: string;
  max?: string;
}) {
  return <label className="skills-field"><span>{label}</span>{multiline ? <textarea className="skills-input" name={props.name} defaultValue={props.defaultValue} required={props.required} maxLength={props.maxLength} placeholder={props.placeholder} rows={3} /> : <input className="skills-input" {...props} />}</label>;
}

function LevelField({ label, name, value, allowUnassessed = false }: { label: string; name: string; value: number; allowUnassessed?: boolean }) {
  return <label className="skills-field"><span>{label}</span><AppSelect className="skills-input" name={name} defaultValue={String(value)}>{allowUnassessed && <option value="0">Not assessed</option>}{levelNames.slice(1).map((name, index) => <option key={name} value={index + 1}>{name}</option>)}</AppSelect></label>;
}

function LevelDots({ level }: { level: number }) {
  return <span className="skills-level-dots" aria-label={`Level ${level} of 5`}>{[1, 2, 3, 4, 5].map((item) => <i key={item} className={item <= level ? "is-filled" : ""} />)}</span>;
}

function EmptyInline({ title, detail, onAction, action }: { title: string; detail: string; onAction: () => void; action: string }) {
  return <div className="skills-empty skills-empty--inline"><h3>{title}</h3><p>{detail}</p><button className="skills-button" type="button" onClick={onAction}><Plus size={14} /> {action}</button></div>;
}

const levelDescriptions = [
  "Understands basic concepts and terminology.",
  "Can complete simple tasks with guidance.",
  "Can complete practical tasks independently.",
  "Can solve complex problems and guide others.",
  "Demonstrates deep knowledge and expertise."
];

function groupSkillsByCategory(skills: SkillRecord[]): Array<[string, SkillRecord[]]> {
  const groups = new Map<string, SkillRecord[]>();
  skills.forEach((skill) => groups.set(skill.category, [...(groups.get(skill.category) ?? []), skill]));
  return [...groups.entries()].sort(([left], [right]) => left.localeCompare(right));
}

function getPeriodRange(period: AnalyticsPeriod, today: string, startDate: string, endDate: string): { start: string; end: string } {
  if (period === "internship") return { start: startDate, end: today < endDate ? today : endDate };
  const days = period === "week" ? 6 : 29;
  const start = new Date(`${today}T00:00:00.000Z`);
  start.setUTCDate(start.getUTCDate() - days);
  return { start: start.toISOString().slice(0, 10), end: today };
}

function formatDate(value: string): string {
  if (!value) return "Not set";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" })
    .format(new Date(`${value}T00:00:00.000Z`));
}

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return [hours ? `${hours}h` : "", remainder ? `${remainder}m` : ""].filter(Boolean).join(" ") || "0m";
}

function formatActivityType(activity: LearningActivity): string {
  if (activity.activityType === "custom") return activity.customType || "Custom activity";
  return activityTypeOptions.find(([value]) => value === activity.activityType)?.[1] ?? activity.activityType;
}

function getEvidenceSourceHref(evidence: SkillEvidence): string | null {
  if (!evidence.sourceId) return null;
  if (evidence.sourceType === "task") return `/tasks?taskId=${encodeURIComponent(evidence.sourceId)}`;
  if (evidence.sourceType === "journal") return `/journal?date=${encodeURIComponent(evidence.sourceId)}`;
  if (evidence.sourceType === "goal") return `/goals?goalId=${encodeURIComponent(evidence.sourceId)}`;
  return null;
}

function splitLines(value: FormDataEntryValue | null): string[] {
  return String(value ?? "").split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
}

function splitMilestones(value: FormDataEntryValue | null): LearningPathInput["milestones"] {
  return splitLines(value).map((line) => {
    const [title, date] = line.split("|").map((part) => part.trim());
    return { title: title ?? "", targetDate: date || null, status: "upcoming" as const };
  });
}

async function getFirestoreForUser() {
  const client = await getFirebaseClient();
  if (!client) throw new Error("Your session is no longer available.");
  return client.getFirestore();
}
