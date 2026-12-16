import type { BatchResult } from "./evaluateRun";
import { RUN_LIMIT_MS } from "./evaluationRunState";

// The server batch's record (lib/server/evaluateBatch.ts), one per member: which rows, how far, what each came to. Pure.

export const BATCH_DOC = "settings/evaluationBatch";

export interface BatchRow { id: string; label: string }
/** running → done · stopping (Stop pressed; finishes the row in hand) → stopped. */
export type BatchStatus = "running" | "stopping" | "done" | "stopped";

export interface EvaluationBatch {
  status: BatchStatus;
  rows: BatchRow[];
  /** The next row to evaluate. */
  index: number;
  results: { label: string; result: BatchResult }[];
  /** The row being evaluated now, or null between rows. */
  current: string | null;
  today: string;
  sections: string[] | null;
  /** Where the hand-off calls (the app's own origin) and who the usage ledger names. */
  origin: string;
  email: string | null;
  startedAt: number;
  updatedAt: number;
}

/** At most this many rows per batch — each one is a full A–H evaluation on the standard model. */
export const BATCH_MAX = 10;

/** A batch still going — a second one waits. */
export const batchActive = (b: Pick<EvaluationBatch, "status"> | null | undefined) => b?.status === "running" || b?.status === "stopping";

/**
 * Stalled: still "running" but nothing has moved for longer than one row can take — a hand-off that never arrived. The
 * member resumes it; the row it was on is re-read, so nothing is evaluated twice that already saved.
 */
export const batchStalled = (b: Pick<EvaluationBatch, "status" | "updatedAt"> | null | undefined, now = Date.now()) =>
  !!b && batchActive(b) && now - b.updatedAt > RUN_LIMIT_MS + 60_000;

/** "3 scored, 1 skip, 1 needs your answer" — the batch's results counted by kind. */
export function batchTally(results: EvaluationBatch["results"]): string {
  const n = (k: BatchResult["kind"]) => results.filter((r) => r.result.kind === k).length;
  return [[n("evaluated"), "scored"], [n("skip"), "skip"], [n("closed"), "posting closed"], [n("needs-answer"), "need your answer"], [n("review"), "to review"], [n("error"), "failed"]]
    .filter(([c]) => (c as number) > 0).map(([c, l]) => `${c} ${l}`).join(", ");
}
