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

/** What the row carries, for the lists. `viewedAt`: when the member opened the outcome — until then it stays in the bell. */
export interface RowEvaluationRun { id: string; status: EvaluationRunStatus; startedAt: number; updatedAt: number; viewedAt?: number | null }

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

/** Triage's background Evaluate reads the posting before its run starts; this long after the hand-over a row with no run yet is no longer "queued". */
export const QUEUE_LIMIT_MS = 90_000;
type Queued = { evaluationQueuedAt?: number | null; evaluationRun?: Pick<RowEvaluationRun, "status" | "startedAt"> | null };

/** Handed to the server and not started yet: the posting is being fetched and checked. */
export function isQueued(row: Queued, now = Date.now()): boolean {
  const at = row.evaluationQueuedAt;
  if (!at || now - at > QUEUE_LIMIT_MS) return false;
  return !row.evaluationRun || row.evaluationRun.startedAt < at;
}
/** Out of the member's hands: queued or running. A second Evaluate on the row waits. */
export const isEvaluating = (row: Queued, now = Date.now()) => isQueued(row, now) || isRunning(row.evaluationRun, now);

// ---- The bell: what the server evaluations came to, read off the rows (no extra collection). A notice is a run still
// going, or an outcome the member hasn't opened yet: opening that result (not the bell) is what clears it. ----

export type EvaluationNoticeKind = "running" | "evaluated" | "closed" | "skipped" | "gate" | "review" | "error";
export interface EvaluationNotice { id: string; kind: EvaluationNoticeKind; at: number; company: string; role: string; score: number | null }
type NoticeRow = Queued & { id: string; company: string; role: string; state: string; score?: number | null; evaluationRun?: RowEvaluationRun | null };

/** An outcome nobody opened leaves the bell after this long. */
export const NOTICE_DAYS = 7;

/** One row's notice, or null when there is nothing to tell: no run, or an outcome the member has already opened. */
export function evaluationNotice(row: NoticeRow, now = Date.now()): EvaluationNotice | null {
  const base = { id: row.id, company: row.company, role: row.role, score: typeof row.score === "number" ? row.score : null };
  if (isQueued(row, now)) return { ...base, kind: "running", at: row.evaluationQueuedAt! };
  const run = row.evaluationRun, status = effectiveStatus(run, now);
  if (!run || !status) return null;
  if (status === "running") return { ...base, kind: "running", at: run.startedAt };
  if (run.viewedAt || now - run.updatedAt > NOTICE_DAYS * 24 * 3_600_000) return null;
  if (status !== "done") return { ...base, kind: status, at: run.updatedAt };
  // Done: the row's own status says what the run decided (Evaluated, or an unattended Skip / closed posting).
  return { ...base, kind: row.state === "discarded" ? "closed" : row.state === "skip" ? "skipped" : "evaluated", at: run.updatedAt };
}

/** The bell's list: runs still going first, then the latest outcomes. */
export function evaluationNotices(rows: readonly NoticeRow[], now = Date.now()): EvaluationNotice[] {
  return rows.map((r) => evaluationNotice(r, now)).filter((n): n is EvaluationNotice => !!n)
    .sort((a, b) => (a.kind === "running" ? 0 : 1) - (b.kind === "running" ? 0 : 1) || b.at - a.at);
}
/** Outcomes waiting to be opened: every notice that isn't a run still going. */
export const unreadNotices = (notices: readonly { kind: string }[]) => notices.filter((n) => n.kind !== "running").length;
