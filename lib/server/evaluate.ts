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
import { STOP_NOTE_PREFIX, parseMachineSummary, parseStopNote, summaryForRow } from "../pipeline/evaluation";
import { STOPPED_HINT, evaluatedNote, evaluatedRow, evaluationOutcome } from "../pipeline/evaluationOutcome";
import { GAMBIT_EVALUATE_INSTRUCTIONS } from "../modes/vendored";
import { gambitTarget, hasGambitReport, readRecommend, recommendNote } from "../pipeline/pitch";
import type { EvaluationRun, EvaluationRunStatus, RowEvaluationRun } from "../pipeline/evaluationRunState";
import type { BatchResult } from "../pipeline/evaluateRun";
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
  /** "gambit": a pitch row (no posting) — career-ops' gambit runs as its evaluation (lib/pipeline/pitch.ts). */
  mode?: "gambit";
}

const runPath = (uid: string, id: string) => `users/${uid}/evaluationRuns/${id}`;
const rowPath = (uid: string, id: string) => `users/${uid}/applications/${id}`;

/** The run's document and the row's pointer to it, before the work starts. */
export async function startRun(uid: string, applicationId: string, input: Pick<EvaluateInput, "url" | "jd" | "sections"> & { autoPipeline: boolean }): Promise<string> {
  const db = adminDb(), now = Date.now();
  const run: EvaluationRun = { status: "running", applicationId, startedAt: now, updatedAt: now, text: "", input };
  const ref = await db.collection(`users/${uid}/evaluationRuns`).add(run);
  // viewedAt null, said out loud: set-merge keeps a nested field it isn't given, and the last run's view must not carry over.
  const rowRun: RowEvaluationRun = { id: ref.id, status: "running", startedAt: now, updatedAt: now, viewedAt: null };
  await db.doc(rowPath(uid, applicationId)).set({ evaluationRun: rowRun }, { merge: true });
  return ref.id;
}

/**
 * One evaluation, start to saved row. Never throws: whatever happens ends on the run document, and comes back as a
 * batch result. `headless` (a batch, nobody watching): a gate takes career-ops' unattended default — a closed posting
 * is Discarded, a blacklist or dealbreaker hit is a Skip carrying the rule; only an agency question waits for the member.
 */
export async function executeEvaluation(uid: string, email: string | null, runId: string, applicationId: string, input: EvaluateInput, opts: { headless?: boolean } = {}): Promise<BatchResult> {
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
    const gambit = input.mode === "gambit";
    const focused = !gambit && input.sections ? focusedEvaluateInstructions(input.sections) : null;
    const useSearch = WEB_SEARCH_ON && (gambit || !focused || (input.sections ?? []).includes("research"));
    const langBlock = languageBlock(workbook, { markets: true, modeFile: "evaluation" });
    const startedAt = Date.now();
    const stream = anthropicClient().messages.stream({
      model,
      max_tokens: EVALUATE_MAX_TOKENS,
      output_config: { effort: effortFor(model, "high") },
      system: [
        { type: "text", text: `${ENGINE_RULES}\n\nTask: ${gambit ? GAMBIT_EVALUATE_INSTRUCTIONS : focused ?? EVALUATE_INSTRUCTIONS}`, cache_control: { type: "ephemeral" } },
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

    if (gambit) return await saveGambit(uid, applicationId, text, input.today, mark);

    const out = evaluationOutcome(text, { jd: input.jd, workbook });
    const current = (await row.get()).data() as Application | undefined;
    if (out.kind === "gate") {
      const g = out.gate;
      if (opts.headless && current && (g.gate === "posting_closed" || g.gate === "blacklist" || g.gate === "dealbreaker")) {
        const closed = g.gate === "posting_closed";
        const note = closed ? `Posting closed — ${g.detail}` : `${g.gate === "blacklist" ? "Blacklist" : "Dealbreaker"}: ${g.detail}`;
        const to = closed ? "discarded" : "skip";
        await db.collection(`users/${uid}/statusEvents`).add({ applicationId, from: current.state, to, at: input.today, source: "mode", note, createdAt: Date.now() });
        await row.set({ state: to, stateAt: input.today, liveness: input.liveness, jd: input.jd, updatedAt: Date.now(), ...(closed ? { discardReason: "posting_closed" } : { score: null, notes: note }) }, { merge: true });
        await mark("done", { text: out.text, saved: false, to });
        return closed ? { kind: "closed", evidence: g.detail } : { kind: "skip", note };
      }
      const note = `Needs your answer before it can be evaluated (${g.gate}): ${g.detail}`;
      if (opts.headless && current) await row.set({ notes: note, liveness: input.liveness, jd: input.jd }, { merge: true });
      await mark("gate", { text: out.text, gate: g });
      return { kind: "needs-answer", note };
    }
    if (out.kind === "error") { await mark("error", { text: out.text, error: out.message }); return { kind: "error", message: out.message }; }
    if (out.kind === "review") { await mark("review", { text: out.text, reasons: out.reasons }); return { kind: "review", note: `Report to review — ${out.reasons.join(", ")}` }; }

    // A clean report saves itself, as the sheet did: the row, a status event, the report number.
    if (!current) { await mark("review", { text: out.text, reasons: ["the row was deleted while it ran"] }); return { kind: "error", message: "The row was deleted while it ran." }; }
    const { patch, from, to } = evaluatedRow(out.summary, { row: current, report: out.text, url: input.url, jd: input.jd, liveness: input.liveness, sections: input.sections, today: input.today });
    await row.set(patch, { merge: true });
    await db.collection(`users/${uid}/statusEvents`).add({ applicationId, from, to, at: input.today, source: "mode", note: evaluatedNote(out.summary, from !== "discovered"), createdAt: Date.now() });
    await ensureReportNumAdmin(uid, applicationId);
    await mark("done", { text: out.text, saved: true, score: out.summary.score, to });
    return { kind: "evaluated", score: out.summary.score, decision: out.summary.final_decision };
  } catch (e) {
    const message = `The evaluation didn't complete: ${anthropicErrorMessage(e)}`;
    await mark("error", { text, error: message }).catch(() => {});
    return { kind: "error", message };
  }
}

/** A finished gambit run, saved like an evaluation: the report, the conviction as the score, the summary — and the status
 *  from `recommend` (send/hold → Evaluated, skip → SKIP) with a status event. Anything off-format waits for review. */
async function saveGambit(uid: string, applicationId: string, text: string, today: string, mark: (status: EvaluationRunStatus, fields: Partial<EvaluationRun>) => Promise<void>): Promise<BatchResult> {
  const halted = parseStopNote(text);
  if (halted || !hasGambitReport(text)) {
    const message = `${halted ? `The model stopped before finishing: ${halted}.` : "The model returned no gambit report."} ${STOPPED_HINT}`;
    await mark("error", { text, error: message });
    return { kind: "error", message };
  }
  const summary = parseMachineSummary(text), recommend = readRecommend(text);
  if (!summary || !recommend) {
    const reasons = [...(!summary ? ["no Machine Summary"] : []), ...(!recommend ? ["no recommend (send, hold or skip)"] : [])];
    await mark("review", { text, reasons });
    return { kind: "review", note: `Report to review — ${reasons.join(", ")}` };
  }
  const db = adminDb(), row = db.doc(rowPath(uid, applicationId));
  const current = (await row.get()).data() as Application | undefined;
  if (!current) { await mark("review", { text, reasons: ["the row was deleted while it ran"] }); return { kind: "error", message: "The row was deleted while it ran." }; }
  const to = gambitTarget(current.state, recommend);
  await row.set({ report: text, score: summary.score, summary: summaryForRow(summary), evaluationScope: "full", evaluationSections: null, ...(to !== current.state ? { state: to, stateAt: today } : {}), updatedAt: Date.now() }, { merge: true });
  await db.collection(`users/${uid}/statusEvents`).add({ applicationId, from: current.state, to, at: today, source: "mode", note: recommendNote(recommend), createdAt: Date.now() });
  await ensureReportNumAdmin(uid, applicationId);
  await mark("done", { text, saved: true, score: summary.score, to });
  return to === "skip" ? { kind: "skip", note: recommendNote(recommend) } : { kind: "evaluated", score: summary.score, decision: recommendNote(recommend) };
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
