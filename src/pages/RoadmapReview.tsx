import { useCallback, useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";
import { Field, Notice, SectionTitle, textareaClass } from "./admin/ui";

interface ReviewItem {
  roadmapId: string;
  targetRole: string;
  learnerId: string;
  attemptId: string;
  milestoneId: string;
  milestoneTitle: string;
  activityId: string;
  activityTitle: string;
  passCriteria: string;
  passThreshold: number;
  attemptNumber: number;
  evidenceText: string;
  evidenceUrl: string | null;
  trustedEvaluationResults: { id: string; kind: string; result: Record<string, unknown>; config: Record<string, unknown>; model: string | null; videoUrl: string }[];
  evaluationReference: null | {
    type: "concept" | "project" | "custom";
    id: number;
    videoUrl: string | null;
    conceptAccuracy: number | null;
    conceptAccuracyFeedback: string | null;
    abilityLevel: string | null;
    abilityFeedback: string | null;
    projectFeedback: string | null;
    projectEvaluationJson: string | null;
    customFeedback: string | null;
    customEvaluationJson: string | null;
  };
  createdAt: string;
}

async function jsonRequest<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await apiFetch(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error || `Request failed (${response.status})`);
  return payload as T;
}

export default function RoadmapReview() {
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [loading, setLoading] = useState(true);

  const loadQueue = useCallback(async () => {
    setError("");
    try { setItems(await jsonRequest<ReviewItem[]>("/api/roadmaps/review-queue")); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load review queue"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadQueue(); }, [loadQueue]);

  const assess = async (item: ReviewItem) => {
    const score = Number(scores[item.attemptId] ?? item.passThreshold);
    const comments = feedback[item.attemptId]?.trim() ?? "";
    if (!Number.isInteger(score) || score < 0 || score > 100 || comments.length < 3) {
      setError("Enter a whole-number score from 0 to 100 and feedback of at least 3 characters.");
      return;
    }
    setBusyId(item.attemptId); setError("");
    try {
      await jsonRequest(`/api/roadmaps/${item.roadmapId}/attempts/${item.attemptId}/review`, "POST", { score, feedback: comments });
      setItems((current) => current.filter((entry) => entry.attemptId !== item.attemptId));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not submit review"); }
    finally { setBusyId(""); }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="container mx-auto w-full max-w-5xl px-4 py-8 flex-1 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-4xl font-black uppercase">Roadmap evidence review</h1>
            <p className="mt-2 font-bold text-muted-foreground">Review evidence against the activity rubric. Passing scores are compared with the milestone threshold.</p>
          </div>
          <Button variant="outline" disabled={!!busyId} onClick={() => void loadQueue()}>Refresh</Button>
        </div>
        <Notice kind="error">{error}</Notice>
        {loading && <p>Loading review queue…</p>}
        {!loading && !items.length && <Card className="p-8 text-center font-bold">No pending roadmap evidence to review.</Card>}
        {items.map((item) => (
          <Card key={item.attemptId} className="p-6 space-y-4">
            <div className="flex flex-wrap justify-between gap-2">
              <div>
                <h2 className="text-xl font-black">{item.targetRole} · {item.milestoneTitle}</h2>
                <p className="text-sm text-muted-foreground">Learner {item.learnerId.slice(0, 8)} · {item.activityTitle} · Attempt {item.attemptNumber}</p>
              </div>
              <span className="text-xs font-bold text-muted-foreground">{new Date(item.createdAt).toLocaleString()}</span>
            </div>
            <div className="rounded border-2 border-muted p-4 whitespace-pre-wrap">{item.evidenceText}</div>
            {item.evidenceUrl && <a className="font-bold underline" href={item.evidenceUrl} target="_blank" rel="noreferrer">Open submitted evidence link</a>}
            {item.trustedEvaluationResults?.length > 0 && (
              <div className="space-y-3 rounded border-2 border-green-600/40 bg-green-50 p-4">
                <h3 className="font-black">Server-verified YouTube Analyzer result(s)</h3>
                {item.trustedEvaluationResults.map((receipt) => (
                  <div key={receipt.id} className="space-y-1 border-t border-green-700/20 pt-2">
                    <p className="font-bold">{receipt.kind.replaceAll("_", " ")} · {receipt.model ?? "model unavailable"}</p>
                    <a className="font-bold underline" href={receipt.videoUrl} target="_blank" rel="noreferrer">Review analyzed YouTube video</a>
                    <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify(receipt.result, null, 2)}</pre>
                    <p className="text-xs text-muted-foreground">Prompt/rubric config: {JSON.stringify(receipt.config)}</p>
                  </div>
                ))}
                <p className="text-xs font-bold">Results came from the server's configured prompt, but verify the video and rubric before scoring. The submitted score is still a human assessment.</p>
              </div>
            )}
            {item.evaluationReference && (
              <div className="space-y-2 rounded border-2 border-primary/40 bg-muted/40 p-4">
                <h3 className="font-black">Saved analyzer record (evidence only; score is not imported)</h3>
                {item.evaluationReference.videoUrl && <a className="font-bold underline" href={item.evaluationReference.videoUrl} target="_blank" rel="noreferrer">Review original video</a>}
                {item.evaluationReference.type === "concept" && <div className="space-y-1 text-sm"><p>Stored accuracy value: {item.evaluationReference.conceptAccuracy ?? "—"}</p><p>{item.evaluationReference.conceptAccuracyFeedback}</p><p>Stored ability level: {item.evaluationReference.abilityLevel ?? "—"}</p><p>{item.evaluationReference.abilityFeedback}</p></div>}
                {item.evaluationReference.type === "project" && <><p className="text-sm">{item.evaluationReference.projectFeedback}</p>{item.evaluationReference.projectEvaluationJson && <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-xs">{item.evaluationReference.projectEvaluationJson}</pre>}</>}
                {item.evaluationReference.type === "custom" && <><p className="text-sm">{item.evaluationReference.customFeedback}</p>{item.evaluationReference.customEvaluationJson && <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-xs">{item.evaluationReference.customEvaluationJson}</pre>}</>}
                <p className="text-xs font-bold">Verify the original video and rubric before scoring. The legacy save endpoint can accept client-provided evaluation data.</p>
              </div>
            )}
            <p><strong>Pass criteria:</strong> {item.passCriteria}</p>
            <p><strong>Pass threshold:</strong> {item.passThreshold}/100</p>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Score (0–100)"><Input type="number" min={0} max={100} step={1} value={scores[item.attemptId] ?? String(item.passThreshold)} onChange={(event) => setScores({ ...scores, [item.attemptId]: event.target.value })} /></Field>
              <Field label="Reviewer feedback"><textarea className={textareaClass} rows={3} minLength={3} maxLength={2000} value={feedback[item.attemptId] ?? ""} onChange={(event) => setFeedback({ ...feedback, [item.attemptId]: event.target.value })} /></Field>
            </div>
            <Button disabled={busyId === item.attemptId} onClick={() => void assess(item)}>{busyId === item.attemptId ? "Submitting…" : "Submit assessment"}</Button>
          </Card>
        ))}
      </main>
      <Footer />
    </div>
  );
}