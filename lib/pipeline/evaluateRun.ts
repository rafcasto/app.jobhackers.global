// One evaluation's outcome as a batch reports it, and the message helpers the evaluation sends (re-exported from
// ./evaluationAsk, which is pure). The batch itself runs on the server: lib/server/evaluateBatch.ts.

export { NO_ANSWERS, evaluationAsk, priorRows, type GateAnswers } from "./evaluationAsk";

export type BatchResult =
  | { kind: "evaluated"; score: number | null; decision: string }
  | { kind: "review"; note: string }
  | { kind: "skip"; note: string }
  | { kind: "closed"; evidence: string }
  | { kind: "needs-answer"; note: string }
  | { kind: "error"; message: string };
