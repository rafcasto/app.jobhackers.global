"use client";

import { useEffect, useRef, useState } from "react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import { displayReport } from "@/lib/pipeline/evaluation";
import { effectiveStatus, TIMED_OUT, type EvaluationRun } from "@/lib/pipeline/evaluationRunState";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import { Report } from "./shared";
import { AddingWord as Word } from "@/components/pipeline/Words";

// Evaluate on a pitch row (no posting): career-ops' gambit runs as the evaluation, on the server, like any evaluation —
// the same run document, the same "Evaluating…" badge. It researches the company, ranks the role ideas, takes the top one,
// and saves the report: Evaluated (recommend send or hold) or SKIP (recommend skip). Nothing is sent; Speculative comes
// only from "I sent the pitch" in the Application kit.
export default function PitchEvaluateSheet({ pipeline, app, onClose, onSaved }: { pipeline: Pipeline; app: Application; onClose: () => void; onSaved?: (id: string) => void }) {
  const resumable = app.evaluationRun && app.evaluationRun.status !== "done" ? app.evaluationRun : null;
  const [runId, setRunId] = useState<string | null>(resumable?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const { data: run } = useLiveDoc<EvaluationRun>(pipeline.uid && runId ? paths.evaluationRun(pipeline.uid, runId) : null);
  const status = run && runId ? effectiveStatus(run, now) : null;
  const running = starting || status === "running";

  useEffect(() => {
    if (status !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, [status]);

  // A saved run hands over, as the posting sheet does.
  const handed = useRef<string | null>(null);
  useEffect(() => {
    if (status !== "done" || !run?.saved || !runId || handed.current === runId) return;
    handed.current = runId;
    onSaved?.(app.id);
    onClose();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once per saved run
  }, [status, runId]);

  async function start() {
    if (!pipeline.user) return;
    setStarting(true); setError(null);
    try {
      const token = await pipeline.user.getIdToken();
      const res = await fetch("/api/evaluate", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ applicationId: app.id, today: pipeline.today }) });
      if (!res.ok) throw new Error((await res.text()) || `The evaluation answered ${res.status}.`);
      setRunId(((await res.json()) as { runId: string }).runId);
    } catch (e) { setError(e instanceof Error ? e.message : "The evaluation didn't start."); }
    finally { setStarting(false); }
  }

  const problem = status === "error" ? (run?.status === "running" ? TIMED_OUT : run?.error ?? "The evaluation didn't complete.")
    : status === "review" ? `The report can't be saved as is — ${(run?.reasons ?? []).join(", ") || "it's missing part of the pitch report"}. Evaluate again.` : null;
  const footer = <SheetFooter primary={{ label: running ? <Word k="adding.pitch.evaluating" /> : runId ? <Word k="adding.pitch.evaluate-again" /> : <Word k="adding.pitch.evaluate-the-pitch" />, onClick: () => void start(), disabled: running, busy: running }} secondary={{ label: <Word k="adding.pitch.close" />, onClick: onClose }} />;

  return (
    <Sheet title={<Word k="adding.pitch.evaluate-the-pitch-2" v={{ company: app.company }} />} eyebrow="Pipeline · Pitch" size="xl" onClose={onClose} footer={footer}
      description={<Word k="adding.pitch.no-posting-to-read-jobhackers-researches" />}>
      <div className="space-y-4">
        {!runId && (
          <p className="fact">
            <span className="font-semibold text-jh-ink">{app.company}</span>{app.role && app.role !== "Create-a-role pitch" ? <>{" "}<Word k="adding.pitch.your-idea" v={{ role: app.role }} /></> : <>{" "}<Word k="adding.pitch.no-role-idea-yet-well-suggest" /></>}.{" "}
            Send or hold → Evaluated; skip (no evidenced need) → SKIP. Nothing is sent for you.
          </p>
        )}
        {running && <p role="status" className="text-xs text-jh-mute"><Word k="adding.pitch.running-on-our-server-you-can" /></p>}
        {problem && <p role="alert" className="text-sm text-jh-red">{problem}</p>}
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
        {run?.text ? <Report markdown={status === "running" ? run.text : displayReport(run.text)} /> : running ? <p className="flex items-center gap-2 text-sm text-jh-mute"><span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-jh-mute" aria-hidden />{" "}<Word k="adding.pitch.researching" v={{ company: app.company }} /></p> : null}
      </div>
    </Sheet>
  );
}
