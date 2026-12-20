"use client";

import { useEffect, useRef, useState } from "react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import { displayReport } from "@/lib/pipeline/evaluation";
import { effectiveStatus, TIMED_OUT, type EvaluationRun } from "@/lib/pipeline/evaluationRunState";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import { Report } from "./shared";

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
    : status === "review" ? `The report can't be saved as is — ${(run?.reasons ?? []).join(", ") || "it departs from the gambit format"}. Evaluate again.` : null;
  const footer = <SheetFooter primary={{ label: running ? "Evaluating…" : runId ? "Evaluate again" : "Evaluate the pitch", onClick: () => void start(), disabled: running, busy: running }} secondary={{ label: "Close", onClick: onClose }} />;

  return (
    <Sheet title={`Evaluate the pitch: ${app.company}`} eyebrow="Pipeline · Pitch (gambit)" size="xl" onClose={onClose} footer={footer}
      description="No posting to read: career-ops' gambit researches the company, ranks the roles it could need, takes the top one, and scores your conviction. The report includes the pitch package and who to send it to.">
      <div className="space-y-4">
        {!runId && (
          <p className="fact">
            <span className="font-semibold text-jh-ink">{app.company}</span>{app.role && app.role !== "Create-a-role pitch" ? <> · your idea: {app.role}</> : " · no role idea yet: the gambit proposes one"}.{" "}
            Send or hold → Evaluated; skip (no evidenced need) → SKIP. Nothing is sent for you.
          </p>
        )}
        {running && <p role="status" className="text-xs text-jh-mute">Running on our server — you can close this. The row shows &ldquo;Evaluating…&rdquo; until it&rsquo;s done.</p>}
        {problem && <p role="alert" className="text-sm text-jh-red">{problem}</p>}
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
        {run?.text ? <Report markdown={status === "running" ? run.text : displayReport(run.text)} /> : running ? <p className="flex items-center gap-2 text-sm text-jh-mute"><span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-jh-mute" aria-hidden /> Researching {app.company}…</p> : null}
      </div>
    </Sheet>
  );
}
