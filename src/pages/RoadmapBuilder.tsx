import { FormEvent, useContext, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Trash2 } from "lucide-react";
import { VideoRecorder, type VideoEvaluationOutcome } from "@/components/VideoRecorder";
import { ApiKeyContext } from "@/App";
import { supabase } from "@/integrations/supabase/client";
import { apiFetch } from "@/lib/api";
import { Field, Notice, SectionTitle, selectClass, textareaClass } from "./admin/ui";

interface RoadmapActivity {
  id: string;
  title: string;
  tool: string;
  objective: string;
  lessonContent?: string;
  practicePrompt?: string;
  instructions: string[];
  evidence: string;
  passCriteria: string;
  passThreshold: number;
  estimatedMinutes?: number;
  practiceType?: "lesson" | "role_play" | "real_world" | "reflection" | "assessment";
}

interface WeeklyPlanEntry {
  week: number;
  phase: string;
  phase_note?: string;
  focus: string;
  estimatedMinutes: number;
  evidence: string;
  checkpoint: string;
}

interface RoadmapMilestone {
  id: string;
  title: string;
  outcome: string;
  required: boolean;
  competencies: string[];
  activities: RoadmapActivity[];
  timeframe?: string;
  reviewCheckpoint?: string;
}

interface GeneratedRoadmap {
  targetRole: string;
  summary: string;
  minimumSuccessOutcome?: string;
  stretchOutcome?: string;
  fallbackPlan?: string;
  safetyAndConstraintsNote?: string;
  weeklyPlan?: WeeklyPlanEntry[];
  milestones: RoadmapMilestone[];
}

interface SavedRoadmap { id: string; target_role: string; created_at: string; updated_at: string; milestone_count: number; passed_count: number }
interface SavedProfile {
  id: string;
  profile_name: string;
  relationship: string;
  profile_data: {
    name: string;
    age: number;
    gender: string;
    education: string;
    currentStatus: string;
    currentAbility: string;
    currentStrengths: string;
    biggestChallenges: string;
    dailyHours: number;
    practicePreference: string;
    supportEnvironment: string;
    constraints: string;
  };
}
interface MilestoneProgress { milestone_id: string; status: string; skip_reason: string | null }
interface EvaluationReference { type: "concept" | "project" | "custom"; id: number }
interface TrustedEvaluationReceipt { id: string; kind: string; result: Record<string, unknown>; config: Record<string, unknown>; model: string | null; videoUrl: string }
interface ActivityAttempt { id: string; milestone_id: string; activity_id: string; attempt_number: number; status: string; score: number | null; evidence_text: string; evidence_url: string | null; assessor_feedback: string | null; evaluationReference: EvaluationReference | null; trustedEvaluationResults: TrustedEvaluationReceipt[]; created_at: string }

function youtubeVideoId(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (host === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] ?? null;
    if (!["youtube.com", "www.youtube.com", "m.youtube.com"].includes(host)) return null;
    if (url.pathname === "/watch") return url.searchParams.get("v");
    return url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] ?? null;
  } catch {
    return null;
  }
}

function safeEvidenceUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

const initialForm = {
  profileName: "My profile", relationship: "self", name: "", age: "18", gender: "", education: "", currentStatus: "student",
  goalScope: "personal", goalCategory: "confidence", specificGoal: "", targetSituations: "", targetDate: "",
  currentAbility: "beginner", currentStrengths: "", biggestChallenges: "",
  dailyHours: "1", practicePreference: "mixed", supportEnvironment: "",
  constraints: "", successEvidence: "", salesContext: "", consent: false,
};

const ROADMAP_DRAFT_KEY = "my_goal_achiever_oauth_draft";

const GOAL_CATEGORY_OPTIONS = {
  personal: [
    { value: "confidence", label: "Confidence and self-expression" },
    { value: "communication", label: "Communication or language" },
    { value: "health", label: "Health and wellbeing" },
    { value: "personal_finance", label: "Personal finance" },
    { value: "other", label: "Other personal goal" },
  ],
  family: [
    { value: "communication", label: "Family communication" },
    { value: "school", label: "School or parent communication" },
    { value: "health", label: "Health and wellbeing" },
    { value: "personal_finance", label: "Household finances" },
    { value: "travel", label: "Family travel" },
    { value: "other", label: "Other family goal" },
  ],
  friends: [
    { value: "communication", label: "Communication" },
    { value: "confidence", label: "Confidence and social skills" },
    { value: "travel", label: "Travel together" },
    { value: "other", label: "Other shared goal" },
  ],
  education: [
    { value: "school", label: "School or exams" },
    { value: "education", label: "Further education and study skills" },
    { value: "career", label: "Career preparation" },
    { value: "communication", label: "Communication" },
    { value: "confidence", label: "Confidence and self-expression" },
    { value: "other", label: "Other education goal" },
  ],
  career: [
    { value: "career", label: "Career or job" },
    { value: "communication", label: "Workplace communication" },
    { value: "confidence", label: "Confidence and self-expression" },
    { value: "sales", label: "Sales or customer communication" },
    { value: "business", label: "Business or self-employment" },
    { value: "other", label: "Other career goal" },
  ],
  business: [
    { value: "business", label: "Business or self-employment" },
    { value: "sales", label: "Sales or customer communication" },
    { value: "communication", label: "Business communication" },
    { value: "personal_finance", label: "Business finances" },
    { value: "career", label: "Career development" },
    { value: "other", label: "Other business goal" },
  ],
  community: [
    { value: "community_development", label: "Community development" },
    { value: "communication", label: "Community communication" },
    { value: "education", label: "Education and learning" },
    { value: "health", label: "Community health and wellbeing" },
    { value: "other", label: "Other community goal" },
  ],
  society: [
    { value: "community_development", label: "Civic or social initiative" },
    { value: "communication", label: "Public communication" },
    { value: "education", label: "Education and learning" },
    { value: "health", label: "Public health and wellbeing" },
    { value: "other", label: "Other social goal" },
  ],
  health: [
    { value: "health", label: "Health and wellbeing" },
    { value: "confidence", label: "Confidence and self-expression" },
    { value: "communication", label: "Health communication" },
    { value: "other", label: "Other health goal" },
  ],
  travel: [
    { value: "travel", label: "Independent travel" },
    { value: "communication", label: "Language or travel communication" },
    { value: "confidence", label: "Confidence while travelling" },
    { value: "other", label: "Other travel goal" },
  ],
  other: [
    { value: "career", label: "Career or job" },
    { value: "communication", label: "Communication or language" },
    { value: "confidence", label: "Confidence and self-expression" },
    { value: "travel", label: "Independent travel" },
    { value: "sales", label: "Sales or customer communication" },
    { value: "school", label: "School or parent communication" },
    { value: "education", label: "Further education and study skills" },
    { value: "business", label: "Business or self-employment" },
    { value: "health", label: "Health and wellbeing" },
    { value: "personal_finance", label: "Personal finance" },
    { value: "community_development", label: "Community development" },
    { value: "other", label: "Other life skill" },
  ],
} as const;

type GoalScope = keyof typeof GOAL_CATEGORY_OPTIONS;

function normalizeGoalSelection<T extends { goalScope: string; goalCategory: string }>(form: T): T {
  const goalScope = form.goalScope in GOAL_CATEGORY_OPTIONS ? form.goalScope as GoalScope : "other";
  const categories = GOAL_CATEGORY_OPTIONS[goalScope];
  const goalCategory = categories.some((category) => category.value === form.goalCategory)
    ? form.goalCategory
    : categories[0].value;
  return { ...form, goalScope, goalCategory };
}

function readRoadmapDraft() {
  try {
    const saved = sessionStorage.getItem(ROADMAP_DRAFT_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? normalizeGoalSelection({ ...initialForm, ...parsed })
      : null;
  } catch {
    try { sessionStorage.removeItem(ROADMAP_DRAFT_KEY); } catch { /* storage unavailable */ }
    return null;
  }
}

async function requestJson<T>(path: string, method = "GET", body?: unknown, headers?: HeadersInit): Promise<T> {
  const requestHeaders = new Headers(headers);
  if (body !== undefined) requestHeaders.set("Content-Type", "application/json");
  const response = await apiFetch(path, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const validationDetails = Array.isArray(payload?.details) ? `\n${payload.details.join("\n")}` : "";
    const responseDetails = payload?.details && typeof payload.details === "object" && !Array.isArray(payload.details)
      ? payload.details
      : {};
    throw new ApiRequestError(
      `${payload?.error || payload?.message || `Request failed (${response.status})`}${validationDetails}`,
      response.status,
      {
        code: typeof responseDetails.code === "string" ? responseDetails.code : undefined,
        keySource: typeof responseDetails.keySource === "string" ? responseDetails.keySource : undefined,
        model: typeof responseDetails.model === "string" ? responseDetails.model : undefined,
        upstreamStatus: typeof responseDetails.upstreamStatus === "number" ? responseDetails.upstreamStatus : undefined,
        modelsTried: typeof responseDetails.modelsTried === "number" ? responseDetails.modelsTried : undefined,
        enableUrl: typeof responseDetails.enableUrl === "string" ? responseDetails.enableUrl : undefined,
      },
    );
  }
  return payload as T;
}

interface ApiErrorDetails {
  code?: string;
  keySource?: string;
  model?: string;
  upstreamStatus?: number;
  modelsTried?: number;
  enableUrl?: string;
}

class ApiRequestError extends Error {
  constructor(message: string, readonly status: number, readonly details: ApiErrorDetails = {}) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export default function RoadmapBuilder() {
  const location = useLocation();
  const { apiKey } = useContext(ApiKeyContext);
  const routeEvaluationRef = (location.state as { evaluationRef?: EvaluationReference } | null)?.evaluationRef;
  const routeTrustedReceipts = (location.state as { trustedEvaluationReceiptIds?: string[] } | null)?.trustedEvaluationReceiptIds ?? [];
  const [restoredDraft, setRestoredDraft] = useState(() => Boolean(readRoadmapDraft()));
  const [form, setForm] = useState(() => readRoadmapDraft() ?? initialForm);
  const [accessState, setAccessState] = useState<"loading" | "signed_out" | "public" | "institution">("loading");
  const [roadmap, setRoadmap] = useState<GeneratedRoadmap | null>(null);
  const [roadmapId, setRoadmapId] = useState("");
  const [savedRoadmaps, setSavedRoadmaps] = useState<SavedRoadmap[]>([]);
  const [savedProfiles, setSavedProfiles] = useState<SavedProfile[]>([]);
  const [progress, setProgress] = useState<MilestoneProgress[]>([]);
  const [attempts, setAttempts] = useState<ActivityAttempt[]>([]);
  const [practiceReady, setPracticeReady] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<GeneratedRoadmap | null>(null);
  const [evidenceDrafts, setEvidenceDrafts] = useState<Record<string, { evidenceText: string; evidenceUrl: string }>>({});
  const [evaluationRefType, setEvaluationRefType] = useState<EvaluationReference["type"] | "">(routeEvaluationRef?.type ?? "");
  const [evaluationRefId, setEvaluationRefId] = useState(routeEvaluationRef?.id ? String(routeEvaluationRef.id) : "");
  const [trustedReceiptIds, setTrustedReceiptIds] = useState<string[]>(routeTrustedReceipts);
  const [disclaimer, setDisclaimer] = useState("");
  const [error, setError] = useState("");
  const [errorDetails, setErrorDetails] = useState<ApiErrorDetails & { status: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshSaved = async () => {
    try {
      const [roadmaps, profiles] = await Promise.all([
        requestJson<SavedRoadmap[]>("/api/roadmaps"),
        requestJson<SavedProfile[]>("/api/roadmaps/profiles"),
      ]);
      setSavedRoadmaps(roadmaps);
      setSavedProfiles(profiles);
    } catch { /* Saved items are unavailable until sign-in succeeds. */ }
  };

  useEffect(() => {
    let active = true;
    const loadAccess = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!active) return;
      if (!session) {
        setAccessState("signed_out");
        return;
      }
      try {
        const access = await requestJson<{ isPublicLearner: boolean }>("/api/roadmaps/access");
        if (active) setAccessState(access.isPublicLearner ? "public" : "institution");
      } catch {
        if (active) setAccessState("institution");
      }
    };
    void loadAccess();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setAccessState("signed_out");
        return;
      }
      setAccessState("loading");
      window.setTimeout(() => { if (active) void loadAccess(); }, 0);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (accessState === "public" || accessState === "institution") {
      void refreshSaved();
      if (restoredDraft) sessionStorage.removeItem(ROADMAP_DRAFT_KEY);
    }
  }, [accessState, restoredDraft]);

  const signInForRoadmap = async () => {
    try {
      sessionStorage.setItem(ROADMAP_DRAFT_KEY, JSON.stringify(form));
      const { error: signInError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: new URL("/roadmap", window.location.origin).toString() },
      });
      if (signInError) throw signInError;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Google sign-in could not be started");
    }
  };

  const applyProfile = (savedProfile: SavedProfile) => {
    const profile = savedProfile.profile_data;
    setForm((current) => ({
      ...current,
      profileName: savedProfile.profile_name,
      relationship: savedProfile.relationship,
      name: profile.name,
      age: String(profile.age),
      gender: profile.gender,
      education: profile.education,
      currentStatus: profile.currentStatus,
      currentAbility: profile.currentAbility,
      currentStrengths: profile.currentStrengths,
      biggestChallenges: profile.biggestChallenges,
      dailyHours: String(profile.dailyHours),
      practicePreference: profile.practicePreference,
      supportEnvironment: profile.supportEnvironment,
      constraints: profile.constraints,
      consent: false,
    }));
    setError("");
  };

  const saveProfile = async () => {
    if (!form.profileName.trim() || !form.name.trim()) return;
    if (accessState === "signed_out") {
      await signInForRoadmap();
      return;
    }
    if (accessState === "public" && Number(form.age) < 18) {
      setError("Public My Goal Achiever currently supports adult learners only; child profiles require a guardian-consent flow.");
      return;
    }
    setBusy(true); setError(""); setErrorDetails(null);
    try {
      await requestJson("/api/roadmaps/profiles", "POST", {
        profileName: form.profileName.trim(),
        relationship: form.relationship,
        profile: {
          name: form.name.trim(), age: Number(form.age), gender: form.gender,
          education: form.education.trim(), currentStatus: form.currentStatus,
          currentAbility: form.currentAbility, currentStrengths: form.currentStrengths.trim(),
          biggestChallenges: form.biggestChallenges.trim(), dailyHours: Number(form.dailyHours),
          practicePreference: form.practicePreference, supportEnvironment: form.supportEnvironment.trim(),
          constraints: form.constraints.trim(),
        },
      });
      await refreshSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save profile"); }
    finally { setBusy(false); }
  };

  const deleteProfile = async (profile: SavedProfile) => {
    if (!window.confirm(`Delete saved profile “${profile.profile_name}”?`)) return;
    setBusy(true); setError("");
    try {
      await requestJson(`/api/roadmaps/profiles/${encodeURIComponent(profile.id)}`, "DELETE");
      await refreshSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not delete profile"); }
    finally { setBusy(false); }
  };

  const openRoadmap = async (id: string) => {
    setBusy(true); setError("");
    try {
      const saved = await requestJson<{
        id: string;
        learnerContext?: Record<string, unknown>;
        roadmap: GeneratedRoadmap;
        progress: MilestoneProgress[];
        attempts: ActivityAttempt[];
        practiceReady: boolean;
      }>(`/api/roadmaps/${id}`);
      const context = saved.learnerContext;
      if (context) {
        const weeklyHours = Number(context.weeklyHours) || 7;
        setForm((current) => normalizeGoalSelection({
          ...current,
          profileName: String(context.profileName ?? current.profileName),
          relationship: String(context.relationship ?? current.relationship),
          name: String(context.name ?? current.name),
          age: String(context.age ?? current.age),
          gender: String(context.gender ?? current.gender),
          education: String(context.educationAndExperience ?? current.education),
          currentStatus: String(context.currentStatus ?? current.currentStatus),
          goalScope: String(context.goalScope ?? current.goalScope),
          goalCategory: String(context.goalCategory ?? current.goalCategory),
          specificGoal: String(context.specificGoal ?? current.specificGoal),
          targetSituations: String(context.targetSituations ?? current.targetSituations),
          targetDate: String(context.targetDate ?? current.targetDate),
          currentAbility: String(context.currentAbility ?? current.currentAbility),
          currentStrengths: String(context.currentStrengths ?? current.currentStrengths),
          biggestChallenges: String(context.biggestChallenges ?? current.biggestChallenges),
          dailyHours: String(context.dailyHours ?? weeklyHours / 7),
          practicePreference: String(context.practicePreference ?? current.practicePreference),
          supportEnvironment: String(context.supportEnvironment ?? current.supportEnvironment),
          constraints: String(context.constraints ?? current.constraints),
          successEvidence: String(context.successEvidence ?? current.successEvidence),
          salesContext: String(context.salesContext ?? current.salesContext),
          consent: false,
        }));
      }
      setRoadmapId(saved.id); setRoadmap(saved.roadmap); setProgress(saved.progress); setAttempts(saved.attempts);
      setPracticeReady(saved.practiceReady);
      setEditing(false); setDraft(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load roadmap"); }
    finally { setBusy(false); }
  };

  const refreshProgress = async (id = roadmapId) => {
    const saved = await requestJson<{ roadmap: GeneratedRoadmap; progress: MilestoneProgress[]; attempts: ActivityAttempt[]; practiceReady: boolean }>(`/api/roadmaps/${id}`);
    setRoadmap(saved.roadmap); setProgress(saved.progress); setAttempts(saved.attempts);
    setPracticeReady(saved.practiceReady);
  };

  const generate = async (event: FormEvent) => {
    event.preventDefault();
    if (accessState === "signed_out") {
      await signInForRoadmap();
      return;
    }
    if (accessState === "loading") return;
    if (accessState === "public" && Number(form.age) < 18) {
      setError("Public My Goal Achiever currently supports adult learners only; child profiles require a guardian-consent flow.");
      return;
    }
    setBusy(true); setError(""); setRoadmap(null);
    try {
      const payload = await requestJson<{ id: string; roadmap: GeneratedRoadmap; disclaimer: string }>("/api/roadmaps/generate", "POST", {
          profileName: form.profileName.trim(), relationship: form.relationship,
          name: form.name.trim(), age: Number(form.age), gender: form.gender,
          education: form.education.trim(), currentStatus: form.currentStatus,
          goalScope: form.goalScope, goalCategory: form.goalCategory, specificGoal: form.specificGoal.trim(),
          targetSituations: form.targetSituations.trim(), targetDate: form.targetDate,
          currentAbility: form.currentAbility, currentStrengths: form.currentStrengths.trim(),
          biggestChallenges: form.biggestChallenges.trim(), weeklyHours: Number(form.dailyHours) * 7,
          practicePreference: form.practicePreference, supportEnvironment: form.supportEnvironment.trim(),
          constraints: form.constraints.trim(), successEvidence: form.successEvidence.trim(),
          salesContext: form.salesContext.trim(), consentToAIProcessing: form.consent,
      });
      setRoadmapId(payload.id);
      setRoadmap(payload.roadmap as GeneratedRoadmap);
      setPracticeReady(false);
      setDisclaimer(payload.disclaimer || "Practice guidance only; not a job guarantee.");
      setProgress(payload.roadmap.milestones.map((milestone) => ({ milestone_id: milestone.id, status: "not_started", skip_reason: null })));
      setAttempts([]); setEditing(false); setDraft(null);
      setRestoredDraft(false);
      await refreshSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not generate roadmap");
    } finally { setBusy(false); }
  };

  const beginEditing = () => {
    if (!roadmap) return;
    setDraft(JSON.parse(JSON.stringify(roadmap)) as GeneratedRoadmap);
    setEditing(true);
  };

  const updateActivity = (milestoneId: string, activityId: string, patch: Partial<RoadmapActivity>) => {
    setDraft((current) => current && ({
      ...current,
      milestones: current.milestones.map((milestone) => milestone.id !== milestoneId ? milestone : {
        ...milestone,
        activities: milestone.activities.map((activity) => activity.id === activityId ? { ...activity, ...patch } : activity),
      }),
    }));
  };

  const moveMilestone = (index: number, offset: number) => {
    setDraft((current) => {
      if (!current) return current;
      const next = [...current.milestones];
      const target = index + offset;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, milestones: next };
    });
  };

  const moveActivity = (milestoneId: string, index: number, offset: number) => {
    setDraft((current) => current && ({
      ...current,
      milestones: current.milestones.map((milestone) => {
        if (milestone.id !== milestoneId) return milestone;
        const activities = [...milestone.activities];
        const target = index + offset;
        if (target < 0 || target >= activities.length) return milestone;
        [activities[index], activities[target]] = [activities[target], activities[index]];
        return { ...milestone, activities };
      }),
    }));
  };

  const saveEdits = async () => {
    if (!draft || !roadmapId) return;
    setBusy(true); setError("");
    try {
      const result = await requestJson<{ roadmap: GeneratedRoadmap }>(`/api/roadmaps/${roadmapId}`, "PATCH", { roadmap: draft });
      setRoadmap(result.roadmap); setDraft(null); setEditing(false); await refreshSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save edits"); }
    finally { setBusy(false); }
  };

  const skipMilestone = async (milestone: RoadmapMilestone) => {
    const reason = window.prompt(`Why do you want to skip optional milestone “${milestone.title}”?`);
    if (!reason?.trim() || !roadmapId) return;
    setBusy(true); setError("");
    try {
      await requestJson(`/api/roadmaps/${roadmapId}/milestones/${encodeURIComponent(milestone.id)}/skip`, "POST", { reason: reason.trim() });
      await refreshProgress();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not skip milestone"); }
    finally { setBusy(false); }
  };

  const resumeMilestone = async (milestoneId: string) => {
    if (!roadmapId) return;
    setBusy(true); setError(""); setErrorDetails(null);
    try {
      await requestJson(`/api/roadmaps/${roadmapId}/milestones/${encodeURIComponent(milestoneId)}/skip`, "DELETE");
      await refreshProgress();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not resume milestone"); }
    finally { setBusy(false); }
  };

  const submitAttempt = async (
    milestoneId: string,
    activityId: string,
    uploadedVideoUrl?: string,
    onEvaluationStatus?: (status: string) => void,
  ): Promise<VideoEvaluationOutcome | undefined> => {
    if (!roadmapId) return;
    const key = `${milestoneId}:${activityId}`;
    const evidence = evidenceDrafts[key];
    const evidenceText = evidence?.evidenceText.trim() || (uploadedVideoUrl ? "Recorded a video demonstration for this activity." : "");
    if (!evidenceText) return;
    const evidenceUrl = uploadedVideoUrl || evidence?.evidenceUrl.trim() || "";
    const activityTool = roadmap?.milestones
      .find((milestone) => milestone.id === milestoneId)
      ?.activities.find((activity) => activity.id === activityId)?.tool;
    const institutionAnalyzerAttachment = activityTool !== "self_practice";
    const progressId = uploadedVideoUrl && onEvaluationStatus ? crypto.randomUUID() : null;
    let keepPollingProgress = Boolean(progressId);
    let progressTimer: number | undefined;
    const pollEvaluationProgress = async () => {
      if (!progressId) return;
      try {
        const progressState = await requestJson<{ status: string }>(`/api/roadmaps/video-evaluation-progress/${progressId}`);
        if (keepPollingProgress) onEvaluationStatus?.(progressState.status);
      } catch {
        // The attempt request can arrive before the first progress update is registered.
      }
      if (keepPollingProgress) {
        progressTimer = window.setTimeout(() => void pollEvaluationProgress(), 1000);
      }
    };
    if (progressId) void pollEvaluationProgress();
    setBusy(true); setError("");
    try {
      const savedAttempt = await requestJson<ActivityAttempt>(`/api/roadmaps/${roadmapId}/milestones/${encodeURIComponent(milestoneId)}/activities/${encodeURIComponent(activityId)}/attempts`, "POST", {
        evidenceText, ...(evidenceUrl ? { evidenceUrl } : {}),
        ...(progressId ? { progressId } : {}),
        ...(apiKey ? { apiKey } : {}),
        ...(institutionAnalyzerAttachment && trustedReceiptIds.length ? { trustedReceiptIds } : {}),
        ...(institutionAnalyzerAttachment && evaluationRefType && Number.isInteger(Number(evaluationRefId)) && Number(evaluationRefId) > 0
          ? { evaluationRef: { type: evaluationRefType, id: Number(evaluationRefId) } }
          : {}),
      });
      setEvidenceDrafts((current) => ({ ...current, [key]: { evidenceText: "", evidenceUrl: "" } }));
      setTrustedReceiptIds([]);
      setEvaluationRefType(""); setEvaluationRefId("");
      await refreshProgress();
      return {
        status: savedAttempt.status === "passed" ? "passed" : "needs_work",
        score: savedAttempt.score ?? undefined,
        feedback: savedAttempt.assessor_feedback ?? undefined,
      };
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not submit attempt");
      const diagnostics = cause instanceof ApiRequestError ? { status: cause.status, ...cause.details } : null;
      setErrorDetails(diagnostics);
      if (diagnostics) {
        console.error("[My Goal Achiever] Video evaluation failed", {
          status: diagnostics.status,
          code: diagnostics.code || "unknown",
          keySource: diagnostics.keySource || "unknown",
          model: diagnostics.model || "unknown",
          upstreamStatus: diagnostics.upstreamStatus || null,
          modelsTried: diagnostics.modelsTried || null,
        });
      }
      return { status: "failed", message: cause instanceof Error ? cause.message : "Could not submit attempt" };
    }
    finally {
      keepPollingProgress = false;
      if (progressTimer !== undefined) window.clearTimeout(progressTimer);
      setBusy(false);
    }
  };

  const deleteRoadmap = async () => {
    if (!roadmapId || !window.confirm("Delete this roadmap and its saved attempts? This cannot be undone.")) return;
    setBusy(true); setError("");
    try {
      await requestJson(`/api/roadmaps/${roadmapId}`, "DELETE");
      setRoadmapId(""); setRoadmap(null); setProgress([]); setAttempts([]); setPracticeReady(false); setDraft(null); setEditing(false);
      await refreshSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not delete roadmap"); }
    finally { setBusy(false); }
  };

  const deleteAttempt = async (attempt: ActivityAttempt) => {
    if (!roadmapId || !window.confirm(`Delete attempt ${attempt.attempt_number}? This cannot be undone.`)) return;
    setBusy(true); setError("");
    try {
      await requestJson(`/api/roadmaps/${roadmapId}/attempts/${attempt.id}`, "DELETE");
      await refreshProgress();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete attempt");
    } finally { setBusy(false); }
  };

  const displayedRoadmap = editing ? draft : roadmap;
  const progressFor = (milestoneId: string) => progress.find((item) => item.milestone_id === milestoneId);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="container mx-auto w-full max-w-5xl px-4 py-8 flex-1 space-y-6">
        <div>
          <h1 className="text-4xl font-black uppercase">My Goal Achiever</h1>
          <p className="mt-2 text-lg font-bold text-muted-foreground">Your companion for turning goals into measurable progress</p>
          <p className="mt-1 text-sm text-muted-foreground">Describe your current situation and your goal to get a first practice roadmap.</p>
        </div>
        {accessState === "signed_out" && <div className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-primary bg-muted p-4" role="status">
          <div>
            <p className="font-bold">Google sign-in is required to generate and save your roadmap. No institution membership is needed.</p>
            <p className="mt-1 text-sm text-muted-foreground">Your form will be restored after sign-in. Public accounts are currently for adults aged 18 and over; saved data belongs to your account.</p>
          </div>
          <Button type="button" variant="outline" disabled={busy} onClick={() => void signInForRoadmap()}>Sign in with Google</Button>
        </div>}
        {accessState === "public" && <p className="border-l-4 border-primary bg-muted p-3 text-sm" role="status">
          You are using a personal account. Roadmaps and profiles are private to your account; public access is currently limited to adults aged 18 and over.
        </p>}
        {restoredDraft && accessState !== "signed_out" && accessState !== "loading" && <p className="text-sm font-bold text-green-700" role="status">
          Your form was restored after sign-in. Review it and submit to generate your roadmap.
        </p>}
        {(error || errorDetails) && <Notice kind="error">
          {error && <>{error}</>}
          {errorDetails && <div className="mt-2 text-sm font-normal" role="status">
            <p>Request status: {errorDetails.status}{errorDetails.upstreamStatus ? ` · Gemini status: ${errorDetails.upstreamStatus}` : ""}</p>
            {errorDetails.code && <p>Diagnostic code: {errorDetails.code}</p>}
            {errorDetails.keySource && <p>Key source: {errorDetails.keySource}</p>}
            {errorDetails.model && <p>Model: {errorDetails.model}</p>}
            {errorDetails.modelsTried && <p>Models tried: {errorDetails.modelsTried}</p>}
            {errorDetails.enableUrl && <a className="font-bold underline" href={errorDetails.enableUrl} target="_blank" rel="noreferrer">Check Generative Language API access</a>}
          </div>}
        </Notice>}
        <Card className="p-5 space-y-3">
          <h2 className="font-black uppercase">Who is this goal for?</h2>
          <p className="text-sm text-muted-foreground">Choose a goal type. You can create separate plans for yourself or people you support.</p>
          <div className="flex flex-wrap gap-2">
            {[
              ["personal", "Personal", "Confidence, wellbeing, habits, or independence"],
              ["family", "Family", "Child education, parenting, or household goals"],
              ["friends", "Friends", "Shared learning, communication, or a group challenge"],
              ["education", "Education", "School, college, entrance exams, or scholarships"],
              ["career", "Career", "Jobs, interviews, promotion, or professional skills"],
              ["business", "Business", "Startup, self-employment, or income growth"],
              ["community", "Community", "Local groups, volunteering, or neighbourhood projects"],
              ["society", "Society", "Public service, civic action, or social initiatives"],
              ["health", "Health", "Fitness, nutrition, sleep, or healthy routines"],
              ["travel", "Travel", "Safe independent travel or language preparation"],
              ["other", "Other", "Any meaningful goal not listed above"],
            ].map(([value, label, description]) => <Button key={value} type="button" size="sm" variant={form.goalScope === value ? "default" : "outline"} onClick={() => setForm((current) => normalizeGoalSelection({ ...current, goalScope: value }))} title={description}>{label}</Button>)}
          </div>
          <p className="text-xs text-muted-foreground">Selected: <strong>{form.goalScope}</strong></p>
        </Card>
        {savedProfiles.length > 0 && (
          <Card className="p-5 space-y-3">
            <h2 className="font-black uppercase">Saved profiles</h2>
            <p className="text-sm text-muted-foreground">Load a saved person instead of entering their background again.</p>
            <div className="flex flex-wrap gap-2">
              {savedProfiles.map((profile) => <div key={profile.id} className="flex items-center gap-1 border-2 border-foreground p-1">
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => applyProfile(profile)}>{profile.profile_name} · {profile.relationship.replace(/_/g, " ")}</Button>
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => deleteProfile(profile)} aria-label={`Delete ${profile.profile_name}`}>Delete</Button>
              </div>)}
            </div>
          </Card>
        )}
        {savedRoadmaps.length > 0 && (
          <Card className="p-5 space-y-3">
            <h2 className="font-black uppercase">Your saved roadmaps</h2>
            <div className="flex flex-wrap gap-2">
              {savedRoadmaps.map((saved) => <Button key={saved.id} variant={roadmapId === saved.id ? "default" : "outline"} size="sm" disabled={busy} onClick={() => openRoadmap(saved.id)}>
                {saved.target_role} · {saved.passed_count}/{saved.milestone_count} passed
              </Button>)}
            </div>
          </Card>
        )}
        <Card className="p-6">
          <form onSubmit={generate} className="space-y-5">
            <SectionTitle>Your starting point and goal</SectionTitle>
            <p className="-mt-3 text-sm text-muted-foreground">Write as specifically as you can. Examples are shown to help you describe your situation; you do not need perfect English.</p>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Profile name" hint="For example: My profile, Aadiraj, or My parent.">
                <Input required maxLength={80} value={form.profileName} onChange={(event) => setForm({ ...form, profileName: event.target.value })} />
              </Field>
              <Field label="Relationship">
                <select className={selectClass} value={form.relationship} onChange={(event) => setForm({ ...form, relationship: event.target.value })}>
                  <option value="self">Myself</option>
                  <option value="spouse">Spouse</option>
                  <option value="child" disabled={accessState === "public"}>Child{accessState === "public" ? " (not available for public accounts)" : ""}</option>
                  <option value="parent">Parent</option>
                  <option value="sibling">Sibling</option>
                  <option value="friend">Friend</option>
                  <option value="relative">Relative</option>
                  <option value="team_member">Team member</option>
                  <option value="community_member">Community member</option>
                  <option value="other">Other</option>
                </select>
              </Field>
              <Field label="Name">
                <Input required maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
              </Field>
                <Field label="Age" hint={accessState === "public" ? "Public accounts are for adult learners aged 18 and over. Child profiles require guardian consent." : "Enter the learner's age."}>
                <Input required type="number" min={accessState === "public" ? 18 : 3} max={100} value={form.age} onChange={(event) => setForm({ ...form, age: event.target.value })} />
              </Field>
              <Field label="Gender">
                <Input required maxLength={80} value={form.gender} onChange={(event) => setForm({ ...form, gender: event.target.value })} placeholder="Enter your gender or preference" />
              </Field>
              <Field label="What do you do now?">
                <select className={selectClass} value={form.currentStatus} onChange={(event) => setForm({ ...form, currentStatus: event.target.value })}>
                  <option value="student">Student</option>
                  <option value="job_seeker">Job seeker</option>
                  <option value="working">Currently working</option>
                  <option value="homemaker">Homemaker</option>
                  <option value="self_employed">Self-employed</option>
                  <option value="other">Other</option>
                </select>
              </Field>
              <div className="md:col-span-2">
                <Field label="Education, experience, and skills so far" hint="Example: I completed Class 12, know basic English, and have worked in a shop for one year.">
                  <textarea className={textareaClass} rows={3} maxLength={500} required value={form.education} onChange={(event) => setForm({ ...form, education: event.target.value })} placeholder="Describe your education, experience, and anything you already practise" />
                </Field>
              </div>
              <Field label="What kind of goal is this?">
                <select className={selectClass} value={form.goalCategory} onChange={(event) => setForm({ ...form, goalCategory: event.target.value })}>
                  {(GOAL_CATEGORY_OPTIONS[form.goalScope in GOAL_CATEGORY_OPTIONS ? form.goalScope as GoalScope : "other"] ?? GOAL_CATEGORY_OPTIONS.other).map((category) => (
                    <option key={category.value} value={category.value}>{category.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Target date" hint="Choose a realistic date when you want to demonstrate the result.">
                <Input required type="date" value={form.targetDate} onChange={(event) => setForm({ ...form, targetDate: event.target.value })} />
              </Field>
              <div className="md:col-span-2">
                <Field label="What do you want to be able to do?" hint="Examples: Speak English confidently at an airport; explain products clearly to customers; communicate with my child's teacher; travel alone safely.">
                  <textarea className={textareaClass} rows={3} maxLength={500} required value={form.specificGoal} onChange={(event) => setForm({ ...form, specificGoal: event.target.value })} placeholder="Describe the result you want in one or two sentences" />
                </Field>
              </div>
              {!["career", "other"].includes(form.goalCategory) && <div className="md:col-span-2">
                <Field label="Where will you use this skill?" hint="Examples: shop counters, parent-teacher meetings, airports, hotels, taxis, phone calls, interviews, or online meetings.">
                  <textarea className={textareaClass} rows={2} maxLength={400} required value={form.targetSituations} onChange={(event) => setForm({ ...form, targetSituations: event.target.value })} placeholder="List the real situations where you want to perform better" />
                </Field>
              </div>}
              <Field label="Your current ability">
                <select className={selectClass} value={form.currentAbility} onChange={(event) => setForm({ ...form, currentAbility: event.target.value })}>
                  <option value="beginner">Beginner: I need step-by-step guidance</option>
                  <option value="developing">Developing: I can try but lack confidence</option>
                  <option value="confident">Confident: I need refinement and practice</option>
                  <option value="advanced">Advanced: I want specialised improvement</option>
                </select>
              </Field>
              <Field label="Hours you can practise each day" hint="Enter the amount you can realistically practise every day. The roadmap calculates the weekly capacity automatically.">
                <Input required type="number" min={0.5} max={16} step={0.5} value={form.dailyHours} onChange={(event) => setForm({ ...form, dailyHours: event.target.value })} />
              </Field>
              <div className="md:col-span-2">
                <Field label="What can you already do well?" hint="Example: I can understand simple English and explain a product's price, but I struggle when customers ask detailed questions.">
                  <textarea className={textareaClass} rows={2} maxLength={400} required value={form.currentStrengths} onChange={(event) => setForm({ ...form, currentStrengths: event.target.value })} placeholder="Describe your existing strengths or useful experience" />
                </Field>
              </div>
              <div className="md:col-span-2">
                <Field label="What is hardest for you today?" hint="Examples: fear of making mistakes, limited vocabulary, shyness, lack of practice, safety concerns, or difficulty understanding replies.">
                  <textarea className={textareaClass} rows={3} maxLength={500} required value={form.biggestChallenges} onChange={(event) => setForm({ ...form, biggestChallenges: event.target.value })} placeholder="Describe the main barrier or barriers" />
                </Field>
              </div>
              <Field label="How do you learn best?">
                <select className={selectClass} value={form.practicePreference} onChange={(event) => setForm({ ...form, practicePreference: event.target.value })}>
                  <option value="mixed">A mix of lessons and practice</option>
                  <option value="video">Videos and demonstrations</option>
                  <option value="reading">Reading and written exercises</option>
                  <option value="role_play">Role-play and conversation practice</option>
                  <option value="projects">Projects and real-life tasks</option>
                  <option value="mentor">Mentor or guided feedback</option>
                </select>
              </Field>
              <Field label="Who can support your practice?" hint="Example: my spouse can role-play with me, my manager can give feedback, or I will practise alone.">
                <Input required maxLength={300} value={form.supportEnvironment} onChange={(event) => setForm({ ...form, supportEnvironment: event.target.value })} placeholder="Family, friends, teacher, manager, mentor, or solo practice" />
              </Field>
              <div className="md:col-span-2">
                <Field label="Time, device, internet, budget, or other limits (optional)" hint="Add these only when they may change the plan. Example: limited internet, a small budget, or access to only a smartphone.">
                  <textarea className={textareaClass} rows={2} maxLength={500} value={form.constraints} onChange={(event) => setForm({ ...form, constraints: event.target.value })} placeholder="Leave blank if there are no material limits" />
                </Field>
              </div>
              <div className="md:col-span-2">
                <Field label="How will you know the roadmap worked?" hint="Examples: complete 10 customer conversations, record a five-minute English conversation, travel alone using a checklist, or improve sales conversion from 18% to 25%.">
                  <textarea className={textareaClass} rows={3} maxLength={500} required value={form.successEvidence} onChange={(event) => setForm({ ...form, successEvidence: event.target.value })} placeholder="Describe a measurable result and evidence you can show" />
                </Field>
              </div>
              {form.goalCategory === "sales" && <div className="md:col-span-2">
                <Field label="Sales context" hint="Include shop type, customer languages, products, common objections, current conversion, and target conversion if known.">
                  <textarea className={textareaClass} rows={3} maxLength={600} value={form.salesContext} onChange={(event) => setForm({ ...form, salesContext: event.target.value })} placeholder="Example: Mobile accessories shop; customers speak Hindi and English; 40 customers daily; current conversion 18%; target 25%" />
                </Field>
              </div>}
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t-2 border-foreground pt-4">
              <Button type="button" variant="outline" disabled={busy || !form.profileName.trim() || !form.name.trim()} onClick={saveProfile}>Save this profile</Button>
              <p className="text-sm text-muted-foreground">Save the person’s reusable details once, then load them for a new goal.</p>
            </div>
            <label className="flex items-start gap-3 text-sm font-bold">
              <input className="mt-1" type="checkbox" required checked={form.consent} onChange={(event) => setForm({ ...form, consent: event.target.checked })} />
              <span>I agree to send my goal, background, practice capacity, and constraints to the configured AI provider to generate this roadmap. My separate name, age, and gender fields are not sent to the provider. Read the <Link className="underline underline-offset-2" to="/privacy">Privacy Notice</Link>.</span>
            </label>
            <Button type="submit" disabled={busy || !form.consent || accessState === "loading"}>
              {busy ? "Building roadmap…" : accessState === "signed_out" ? "Sign in to continue" : "Generate roadmap"}
            </Button>
          </form>
        </Card>

        {displayedRoadmap && (
          <section className="space-y-4" aria-live="polite">
            <Card className="p-6 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SectionTitle>{displayedRoadmap.targetRole}</SectionTitle>
                <div className="flex flex-wrap gap-2">
                  {!editing && <Button variant="outline" disabled={busy} onClick={beginEditing}>Edit activities/order</Button>}
                  {editing && <><Button disabled={busy} onClick={saveEdits}>Save edits</Button><Button variant="outline" disabled={busy} onClick={() => { setEditing(false); setDraft(null); }}>Cancel</Button></>}
                  {!editing && roadmapId && <Button variant="outline" disabled={busy} onClick={deleteRoadmap}>Delete roadmap</Button>}
                </div>
              </div>
              <p>{displayedRoadmap.summary}</p>
              {displayedRoadmap.minimumSuccessOutcome && <p><strong>Minimum success:</strong> {displayedRoadmap.minimumSuccessOutcome}</p>}
              {displayedRoadmap.stretchOutcome && <p><strong>Stretch outcome:</strong> {displayedRoadmap.stretchOutcome}</p>}
              {displayedRoadmap.fallbackPlan && <p><strong>Fallback plan:</strong> {displayedRoadmap.fallbackPlan}</p>}
              {displayedRoadmap.safetyAndConstraintsNote && <p><strong>Safety and constraints:</strong> {displayedRoadmap.safetyAndConstraintsNote}</p>}
              <p className="text-sm font-bold text-muted-foreground">{disclaimer}</p>
              {!editing && roadmapId && <p className={`font-black ${practiceReady ? "text-green-700" : "text-amber-700"}`}>{practiceReady ? "Practice-ready for the defined milestones." : "Not yet practice-ready: required milestones need passing evidence reviews."}</p>}
            </Card>
            {displayedRoadmap.weeklyPlan && <Card className="p-6 space-y-3">
              <SectionTitle>Week-by-week plan</SectionTitle>
              <p className="text-sm text-muted-foreground">{displayedRoadmap.weeklyPlan.length} measurable weeks from the current ability to the target outcome.</p>
              <div className="max-h-[32rem] overflow-y-auto border-2 border-foreground">
                {displayedRoadmap.weeklyPlan.map((week) => <div key={week.week} className="grid gap-2 border-b-2 border-foreground p-3 last:border-b-0 md:grid-cols-[5rem_9rem_1fr]">
                  <span className="font-black">Week {week.week}</span>
                  <span className="text-xs font-bold uppercase text-muted-foreground">{week.phase} · {week.estimatedMinutes} min</span>
                  <div><p className="font-bold">{week.focus}</p>{week.phase_note && <p className="text-sm text-muted-foreground">{week.phase_note}</p>}<p className="text-sm"><strong>Evidence:</strong> {week.evidence}</p><p className="text-sm"><strong>Checkpoint:</strong> {week.checkpoint}</p></div>
                </div>)}
              </div>
            </Card>}
            {displayedRoadmap.milestones.map((milestone, index) => (
              <Card key={milestone.id} className="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-black">{index + 1}. {milestone.title}</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="border-2 border-foreground px-2 py-1 text-xs font-black uppercase">{milestone.required ? "Required" : "Optional"}</span>
                    {!editing && <span className="bg-muted px-2 py-1 text-xs font-black uppercase">{progressFor(milestone.id)?.status ?? "not started"}</span>}
                    {editing && <div className="flex gap-1"><Button size="sm" variant="outline" disabled={index === 0} onClick={() => moveMilestone(index, -1)}>↑</Button><Button size="sm" variant="outline" disabled={index === displayedRoadmap.milestones.length - 1} onClick={() => moveMilestone(index, 1)}>↓</Button></div>}
                    {!editing && !milestone.required && progressFor(milestone.id)?.status !== "skipped" && <Button size="sm" variant="outline" disabled={busy} onClick={() => skipMilestone(milestone)}>Skip optional</Button>}
                    {!editing && !milestone.required && progressFor(milestone.id)?.status === "skipped" && <Button size="sm" variant="outline" disabled={busy} onClick={() => resumeMilestone(milestone.id)}>Resume</Button>}
                  </div>
                </div>
                <p>{milestone.outcome}</p>
                {milestone.timeframe && <p className="text-sm font-bold text-muted-foreground">Phase: {milestone.timeframe}</p>}
                {milestone.reviewCheckpoint && <p className="border-l-4 border-primary pl-3 text-sm"><span className="font-black">Review checkpoint:</span> {milestone.reviewCheckpoint}</p>}
                <div>
                  <h3 className="font-black">Skills to practise</h3>
                  <ul className="list-disc pl-5">{milestone.competencies.map((skill) => <li key={skill}>{skill}</li>)}</ul>
                </div>
                {milestone.activities.map((activity, activityIndex) => {
                  const key = `${milestone.id}:${activity.id}`;
                  const activityAttempts = attempts.filter((attempt) => attempt.milestone_id === milestone.id && attempt.activity_id === activity.id);
                  const evidence = evidenceDrafts[key] ?? { evidenceText: "", evidenceUrl: "" };
                  return (
                    <div key={activity.id} className="border-l-4 border-primary pl-4 space-y-2">
                      {editing ? <>
                        <div className="flex items-center justify-between gap-2"><Input value={activity.title} onChange={(event) => updateActivity(milestone.id, activity.id, { title: event.target.value })} /><div className="flex gap-1"><Button size="sm" variant="outline" disabled={activityIndex === 0} onClick={() => moveActivity(milestone.id, activityIndex, -1)}>↑</Button><Button size="sm" variant="outline" disabled={activityIndex === milestone.activities.length - 1} onClick={() => moveActivity(milestone.id, activityIndex, 1)}>↓</Button></div></div>
                        <p className="text-xs uppercase text-muted-foreground">{activity.tool.replace(/_/g, " ")}</p>
                        <Field label="Objective"><textarea className={textareaClass} rows={2} value={activity.objective} onChange={(event) => updateActivity(milestone.id, activity.id, { objective: event.target.value })} /></Field>
                        <Field label="Instructions (one per line)"><textarea className={textareaClass} rows={4} value={activity.instructions.join("\n")} onChange={(event) => updateActivity(milestone.id, activity.id, { instructions: event.target.value.split("\n").slice(0, 10) })} /></Field>
                        <Field label="Evidence to submit"><textarea className={textareaClass} rows={2} value={activity.evidence} onChange={(event) => updateActivity(milestone.id, activity.id, { evidence: event.target.value })} /></Field>
                        <p className="text-sm"><strong>Pass criteria (fixed):</strong> {activity.passCriteria} · {activity.passThreshold}/100</p>
                      </> : <>
                        <h3 className="font-black">{activity.title} <span className="text-xs uppercase text-muted-foreground">· {activity.tool.replace(/_/g, " ")}{activity.estimatedMinutes ? ` · ${activity.estimatedMinutes} minutes` : ""}{activity.practiceType ? ` · ${activity.practiceType.replace(/_/g, " ")}` : ""}</span></h3>
                        <p>{activity.objective}</p>
                        {activity.lessonContent && <div className="border-2 border-foreground bg-muted p-4 space-y-2"><h4 className="font-black uppercase">Learn here</h4><p className="whitespace-pre-wrap">{activity.lessonContent}</p></div>}
                        {activity.practicePrompt && <div className="border-l-4 border-primary pl-4"><p className="font-black">Practice now</p><p>{activity.practicePrompt}</p></div>}
                        <ol className="list-decimal pl-5">{activity.instructions.map((instruction, instructionIndex) => <li key={`${activity.id}-${instructionIndex}`}>{instruction}</li>)}</ol>
                        <p><strong>Evidence:</strong> {activity.evidence}</p>
                        <p><strong>Pass criteria:</strong> {activity.passCriteria} (practice threshold: {activity.passThreshold}/100)</p>
                        {activity.tool === "self_practice" && progressFor(milestone.id)?.status !== "skipped" && <VideoRecorder
                          title={`${activity.title} - ${form.name || "My Goal Achiever"}`}
                          description={`Practice evidence for ${activity.objective}`}
                          disabled={busy}
                          onUploaded={async (videoUrl, _videoId, onEvaluationStatus) =>
                            (await submitAttempt(milestone.id, activity.id, videoUrl, onEvaluationStatus)) ?? {
                              status: "failed",
                              message: "The evaluation could not be submitted.",
                            }}
                        />}
                        {activityAttempts.length > 0 && <ol className="space-y-2" aria-label={`${activity.title} attempts`}>
                          {activityAttempts.map((attempt) => {
                            const videoId = youtubeVideoId(attempt.evidence_url);
                            const resourceUrl = safeEvidenceUrl(attempt.evidence_url);
                            return <li key={attempt.id} className="border-2 border-muted p-3 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <strong>Attempt {attempt.attempt_number}</strong>
                                <span className={`font-black uppercase ${attempt.status === "passed" ? "text-green-700" : attempt.status === "needs_work" ? "text-amber-700" : "text-muted-foreground"}`}>
                                  {attempt.status.replace(/_/g, " ")}{attempt.score !== null ? ` · ${attempt.score}/100` : ""}
                                </span>
                              </div>
                              <Button type="button" size="sm" variant="outline" disabled={busy} title="Delete attempt" onClick={() => void deleteAttempt(attempt)}>
                                <Trash2 className="mr-1 h-4 w-4" aria-hidden="true" />Delete
                              </Button>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">{new Date(attempt.created_at).toLocaleString()}{attempt.evaluationReference ? ` · linked ${attempt.evaluationReference.type} evaluation #${attempt.evaluationReference.id}` : ""}</p>
                            {attempt.evidence_text && <details className="mt-2">
                              <summary className="cursor-pointer font-bold">Submitted response</summary>
                              <p className="mt-1 whitespace-pre-wrap">{attempt.evidence_text}</p>
                            </details>}
                            {videoId && <div className="mt-3 space-y-1">
                              <iframe
                                className="aspect-video w-full border-2 border-muted"
                                src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`}
                                title={`Attempt ${attempt.attempt_number} submitted video`}
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                referrerPolicy="strict-origin-when-cross-origin"
                                allowFullScreen
                              />
                              {resourceUrl && <a className="inline-block font-bold underline" href={resourceUrl} target="_blank" rel="noreferrer">Open video on YouTube</a>}
                            </div>}
                            {!videoId && resourceUrl && <p className="mt-2"><a className="font-bold underline" href={resourceUrl} target="_blank" rel="noreferrer">Open submitted resource</a></p>}
                            {attempt.assessor_feedback && <p className="mt-2 whitespace-pre-wrap">{attempt.assessor_feedback}</p>}
                          </li>;
                          })}
                        </ol>}
                      </>}
                    </div>
                  );
                })}
              </Card>
            ))}
            <p className="text-xs text-muted-foreground">Each new activity includes a built-in lesson and practice task. The AI Learning Lab evaluates submissions immediately; below-threshold attempts can be revised and submitted again without using external resources.</p>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}