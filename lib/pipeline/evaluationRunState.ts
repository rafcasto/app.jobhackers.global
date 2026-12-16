/** lib/pipeline/evaluation.ts NeedsConfirmation, restated: types.ts (read by the extension) imports this file, and must not pull in the report parser. */
interface RunGate { gate: string; detail: string; resume: string; line: string }

// The server evaluation's record (`users/{uid}/evaluationRuns/{runId}`, written by lib/server/evaluate.ts) and how the
// browser reads it. Pure — shared by the server, the Evaluate sheet and the row badges.

/** running → done (saved) · review (the member saves or evaluates again) · gate (waits for the member's answer) · error. */
export type EvaluationRunStatus = "running" | "done" | "review" | "gate" | "error";

export interface EvaluationRun {
  status: EvaluationRunStatus;
  applicationId: string;
  startedAt: number;
  updatedAt: number;
  /** The report as it streams; the finished report once done or in review. */
  text: string;
  gate?: RunGate;
  error?: string;
  /** Why a report waits for the member instead of saving itself. */
  reasons?: string[];
  saved?: boolean;
  score?: number | null;
  /** The row's state after the save. */
  to?: string;
  /** Kept from the start so the sheet can pick the run up again: the posting and the options it ran with. */
  input?: { url: string; jd: string; sections: string[] | null; autoPipeline: boolean };
}

/** What the row carries, for the lists. */
export interface RowEvaluationRun { id: string; status: EvaluationRunStatus; startedAt: number; updatedAt: number }

/** The route's maxDuration (app/api/evaluate/route.ts) plus a margin: a run still "running" after this was cut off. */
export const RUN_LIMIT_MS = 330_000;

/** The status as the member should see it: a run past the time limit reads as an error, whatever the document says. */
export function effectiveStatus(r: { status: EvaluationRunStatus; startedAt: number } | null | undefined, now = Date.now()): EvaluationRunStatus | null {
  if (!r) return null;
  return r.status === "running" && now - r.startedAt > RUN_LIMIT_MS ? "error" : r.status;
}
export const TIMED_OUT = "The evaluation ran past the server's time limit and was cut off. Evaluate again — a shorter posting, or Essentials, finishes sooner.";

/** Busy: a run that is still going — a second one on the same row waits. */
export const isRunning = (r: { status: EvaluationRunStatus; startedAt: number } | null | undefined, now = Date.now()) => effectiveStatus(r, now) === "running";

/** The badge a row shows while its evaluation is out of the member's sight. */
export function runBadge(r: RowEvaluationRun | null | undefined, now = Date.now()): string | null {
  const s = effectiveStatus(r, now);
  // A failed run is news for a day, not a permanent mark on the row.
  if (s === "error" && r && now - r.updatedAt > 24 * 3_600_000) return null;
  return s === "running" ? "Evaluating…" : s === "gate" ? "Needs your answer" : s === "review" ? "Report to review" : s === "error" ? "Evaluation failed" : null;
}
