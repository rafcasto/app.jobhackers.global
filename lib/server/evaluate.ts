// The evaluation, run on the server: the member starts it and may close the tab — the run lives in
// `users/{uid}/evaluationRuns/{runId}` (status, the report text as it streams, a gate's question), the row it belongs to
// carries `evaluationRun` for the lists, and a clean report saves itself onto the row here, as the sheet used to. The
// call is the one /api/modes makes for `evaluate` (same rules, instructions, language block, context, web search,
// model and effort). Bound by the route's maxDuration like any request: a run past it is read as timed out
// (lib/pipeline/evaluationRunState.ts) and the member starts it again.

import { anthropicClient, anthropicErrorMessage } from "../anthropic/client";
import { effortFor, webSearchToolType } from "../anthropic/models";
import { adminDb } from "../firebase/admin";
import { contextText } from "../modes/context";
import { languageBlock } from "../modes/language";
import { ENGINE_RULES } from "../modes/rules";
import { EVALUATE_INSTRUCTIONS, EVALUATE_MAX_TOKENS, focusedEvaluateInstructions } from "../modes/evaluatePrompt";
import { STOP_NOTE_PREFIX } from "../pipeline/evaluation";
import { evaluatedNote, evaluatedRow, evaluationOutcome } from "../pipeline/evaluationOutcome";
import type { EvaluationRun, EvaluationRunStatus } from "../pipeline/evaluationRunState";
import type { Application, Workbook } from "../pipeline/types";
import { modelFor } from "./modelConfig";
import { recordUsage } from "./usage";

export const WEB_SEARCH_ON = (process.env.RESEARCH_WEB_SEARCH ?? "on").toLowerCase() !== "off";
export const WEB_SEARCH_MAX_USES = 5;
const CONTEXT_CHARS = 160_000;
/** The live text is written at most this often — a few dozen writes a run, not one per token. */
const FLUSH_MS = 2_000;

export interface EvaluateInput {
  /** The member's message to the mode, built by the sheet (lib/pipeline/evaluateRun.ts evaluationAsk). */
  message: string;
  url: string; jd: string; today: string;
  liveness: Application["liveness"] | null;
  /** Focused evaluation sections; null for the full evaluation. */
  sections: string[] | null;
}

const runPath = (uid: string, id: string) => `users/${uid}/evaluationRuns/${id}`;
const rowPath = (uid: string, id: string) => `users/${uid}/applications/${id}`;

/** One evaluation, start to saved row. Never throws: whatever happens ends on the run document. */
export async function executeEvaluation(uid: string, email: string | null, runId: string, applicationId: string, input: EvaluateInput): Promise<void> {
  const db = adminDb();
  const run = db.doc(runPath(uid, runId)), row = db.doc(rowPath(uid, applicationId));
  const mark = async (status: EvaluationRunStatus, fields: Partial<EvaluationRun>) => {
    const at = Date.now();
    await run.set({ ...fields, status, updatedAt: at }, { merge: true });
    await row.update({ "evaluationRun.status": status, "evaluationRun.updatedAt": at }).catch(() => {});
  };
  let text = "";
  try {
    const workbook = ((await db.doc(`users/${uid}/workbook/sections`).get()).data() ?? {}) as Workbook;
    const model = await modelFor("evaluate");
    const focused = input.sections ? focusedEvaluateInstructions(input.sections) : null;
    const useSearch = WEB_SEARCH_ON && (!focused || (input.sections ?? []).includes("research"));
    const langBlock = languageBlock(workbook, { markets: true, modeFile: "evaluation" });
    const startedAt = Date.now();
    const stream = anthropicClient().messages.stream({
      model,
      max_tokens: EVALUATE_MAX_TOKENS,
      output_config: { effort: effortFor(model, "high") },
      system: [
        { type: "text", text: `${ENGINE_RULES}\n\nTask: ${focused ?? EVALUATE_INSTRUCTIONS}`, cache_control: { type: "ephemeral" } },
        ...(langBlock ? [{ type: "text" as const, text: langBlock, cache_control: { type: "ephemeral" as const } }] : []),
        { type: "text", text: contextText(workbook, CONTEXT_CHARS) },
      ],
      messages: [{ role: "user", content: input.message }],
      ...(useSearch ? { tools: [{ type: webSearchToolType(model), name: "web_search" as const, max_uses: WEB_SEARCH_MAX_USES }] } : {}),
    });
    let flushed = 0, pending: Promise<unknown> | null = null;
    stream.on("text", (delta) => {
      text += delta;
      const now = Date.now();
      if (now - flushed >= FLUSH_MS && !pending) { flushed = now; pending = run.update({ text, updatedAt: now }).catch(() => {}).finally(() => { pending = null; }); }
    });
    const final = await stream.finalMessage();
    await pending;
    void recordUsage({ uid, email, mode: "evaluate", model, usage: final.usage, startedAt, stopReason: final.stop_reason ?? null });
    if (final.stop_reason === "max_tokens") text += `${STOP_NOTE_PREFIX}max_tokens — the output cap (${EVALUATE_MAX_TOKENS} tokens) was reached before the end_`;
    else if (final.stop_reason === "refusal") text += `${STOP_NOTE_PREFIX}refusal — the model declined${final.stop_details?.category ? ` (${final.stop_details.category})` : ""}_`;
    else if (!text.trim()) text += `${STOP_NOTE_PREFIX}no text — the model returned nothing${final.stop_reason ? ` (${final.stop_reason})` : ""}_`;

    const out = evaluationOutcome(text, { jd: input.jd, workbook });
    if (out.kind === "gate") return void await mark("gate", { text: out.text, gate: out.gate });
    if (out.kind === "error") return void await mark("error", { text: out.text, error: out.message });
    if (out.kind === "review") return void await mark("review", { text: out.text, reasons: out.reasons });

    // A clean report saves itself, as the sheet did: the row, a status event, the report number.
    const current = (await row.get()).data() as Application | undefined;
    if (!current) return void await mark("review", { text: out.text, reasons: ["the row was deleted while it ran"] });
    const { patch, from, to } = evaluatedRow(out.summary, { row: current, report: out.text, url: input.url, jd: input.jd, liveness: input.liveness, sections: input.sections, today: input.today });
    await row.set(patch, { merge: true });
    await db.collection(`users/${uid}/statusEvents`).add({ applicationId, from, to, at: input.today, source: "mode", note: evaluatedNote(out.summary, from !== "discovered") });
    await ensureReportNumAdmin(uid, applicationId);
    await mark("done", { text: out.text, saved: true, score: out.summary.score, to });
  } catch (e) {
    await mark("error", { text, error: `The evaluation didn't complete: ${anthropicErrorMessage(e)}` }).catch(() => {});
  }
}

/** lib/pipeline/reportNum.ts on the Admin SDK: the row's number, handed out once from the member's counter. */
async function ensureReportNumAdmin(uid: string, appId: string): Promise<void> {
  const db = adminDb();
  try {
    await db.runTransaction(async (tx) => {
      const appRef = db.doc(rowPath(uid, appId)), counter = db.doc(`users/${uid}/settings/counters`);
      const app = await tx.get(appRef);
      if (typeof app.data()?.reportNum === "number") return;
      const c = await tx.get(counter);
      const next = (typeof c.data()?.reportNum === "number" ? (c.data()!.reportNum as number) : 0) + 1;
      tx.set(counter, { reportNum: next }, { merge: true });
      tx.update(appRef, { reportNum: next });
    });
  } catch { /* a number is a label: never let it fail a save */ }
}
