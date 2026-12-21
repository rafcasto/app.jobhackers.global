// A slow draft, run on the server (company research, the tailored CV, the cover letter): the member starts it and may
// close the sheet. The run lives in `users/{uid}/draftRuns/{runId}` (the text as it streams); the row carries
// `draftRuns.{key}` for the sheet and the bell, and a finished draft saves itself onto the row as a new version
// (lib/pipeline/draftRunState.ts). The call is the one /api/modes makes for the same mode — keep the three entries below
// in step with its MODES table. Bound by the route's maxDuration: a run past it reads as cut off.

import { anthropicClient, anthropicErrorMessage } from "../anthropic/client";
import { effortFor, webSearchToolType, type Effort, type ModeName } from "../anthropic/models";
import { adminDb } from "../firebase/admin";
import { contextText } from "../modes/context";
import { languageBlock } from "../modes/language";
import { ENGINE_RULES } from "../modes/rules";
import { COVER_INSTRUCTIONS, RESEARCH_PROMPT_INSTRUCTIONS, TAILOR_CV_INSTRUCTIONS, researchRunInstructions } from "../modes/vendored";
import { addVersion, versionsOf, type BackgroundDraftKey, type DraftRun, type DraftRunStatus, type DraftVersion, type RowDraftRun } from "../pipeline/draftRunState";
import type { Application, Workbook } from "../pipeline/types";
import { WEB_SEARCH_MAX_USES, WEB_SEARCH_ON } from "./evaluate";
import { modelFor } from "./modelConfig";
import { recordUsage } from "./usage";

const DRAFTS: Record<BackgroundDraftKey, { mode: ModeName; instructions: string; maxTokens: number; contextChars: number; effort: Effort; webSearch?: boolean; markets: boolean }> = {
  research: { mode: "research", maxTokens: 16_000, contextChars: 120_000, effort: "medium", webSearch: true, markets: false, instructions: WEB_SEARCH_ON ? researchRunInstructions(WEB_SEARCH_MAX_USES) : RESEARCH_PROMPT_INSTRUCTIONS },
  tailoredCv: { mode: "tailor-cv", maxTokens: 16_000, contextChars: 160_000, effort: "medium", markets: false, instructions: TAILOR_CV_INSTRUCTIONS },
  coverLetter: { mode: "cover", maxTokens: 16_000, contextChars: 160_000, effort: "medium", markets: true, instructions: COVER_INSTRUCTIONS },
};
/** The live text is written at most this often. */
const FLUSH_MS = 2_000;

const runPath = (uid: string, id: string) => `users/${uid}/draftRuns/${id}`;
const rowPath = (uid: string, id: string) => `users/${uid}/applications/${id}`;

/** The run's document and the row's pointer to it, before the work starts. */
export async function startDraftRun(uid: string, applicationId: string, key: BackgroundDraftKey): Promise<string> {
  const db = adminDb(), now = Date.now();
  const run: DraftRun = { status: "running", applicationId, key, startedAt: now, updatedAt: now, text: "" };
  const ref = await db.collection(`users/${uid}/draftRuns`).add(run);
  const rowRun: RowDraftRun = { id: ref.id, status: "running", startedAt: now, updatedAt: now, error: null, viewedAt: null };
  await db.doc(rowPath(uid, applicationId)).update({ [`draftRuns.${key}`]: rowRun });
  return ref.id;
}

/** One draft, start to saved version. Never throws: whatever happens ends on the run document and the row. Only a run
 *  that finished is saved — one cut off or refused leaves the row's versions alone. */
export async function executeDraft(uid: string, email: string | null, runId: string, applicationId: string, key: BackgroundDraftKey, message: string): Promise<void> {
  const db = adminDb(), cfg = DRAFTS[key];
  const run = db.doc(runPath(uid, runId)), row = db.doc(rowPath(uid, applicationId));
  let text = "";
  /** The outcome, on the run and — while this is still the row's latest run of this draft — on the row. */
  const finish = async (status: DraftRunStatus, error: string | null) => {
    const at = Date.now();
    await run.set({ status, text, error, updatedAt: at }, { merge: true });
    const current = (await row.get()).data() as Application | undefined;
    if (!current || current.draftRuns?.[key]?.id !== runId) return;
    const saved: Record<string, unknown> = {};
    if (status === "done") {
      const versions: DraftVersion[] = addVersion(versionsOf(current.draftVersions?.[key], current[key]), text, at);
      Object.assign(saved, { [key]: text, [`draftVersions.${key}`]: versions, updatedAt: at });
    }
    await row.update({ ...saved, [`draftRuns.${key}.status`]: status, [`draftRuns.${key}.updatedAt`]: at, [`draftRuns.${key}.error`]: error, [`draftRuns.${key}.viewedAt`]: null });
  };
  try {
    const workbook = ((await db.doc(`users/${uid}/workbook/sections`).get()).data() ?? {}) as Workbook;
    const model = await modelFor(cfg.mode);
    const useSearch = !!cfg.webSearch && WEB_SEARCH_ON;
    const langBlock = languageBlock(workbook, { markets: cfg.markets });
    const startedAt = Date.now();
    const stream = anthropicClient().messages.stream({
      model,
      max_tokens: cfg.maxTokens,
      output_config: { effort: effortFor(model, cfg.effort) },
      system: [
        { type: "text", text: `${ENGINE_RULES}\n\nTask: ${cfg.instructions}`, cache_control: { type: "ephemeral" } },
        ...(langBlock ? [{ type: "text" as const, text: langBlock, cache_control: { type: "ephemeral" as const } }] : []),
        { type: "text", text: contextText(workbook, cfg.contextChars) },
      ],
      messages: [{ role: "user", content: message }],
      ...(useSearch ? { tools: [{ type: webSearchToolType(model), name: "web_search" as const, max_uses: WEB_SEARCH_MAX_USES }] } : {}),
    });
    let flushed = 0, pending: Promise<unknown> | null = null;
    stream.on("text", (delta) => {
      text += delta;
      const now = Date.now();
      if (now - flushed >= FLUSH_MS && !pending) { flushed = now; pending = run.update({ text, updatedAt: now }).catch(() => {}).finally(() => { pending = null; }); }
    });
    // What the searches read, as /api/modes lists it under the draft.
    const sources = new Map<string, string>();
    if (useSearch) {
      stream.on("citation", (c) => { if (c.type === "web_search_result_location" && c.url) sources.set(c.url, c.title ?? c.url); });
      stream.on("contentBlock", (block) => {
        if (block.type === "web_search_tool_result" && Array.isArray(block.content)) for (const r of block.content) if (r.type === "web_search_result" && r.url && !sources.has(r.url)) sources.set(r.url, r.title || r.url);
      });
    }
    const final = await stream.finalMessage();
    await pending;
    void recordUsage({ uid, email, mode: cfg.mode, model, usage: final.usage, startedAt, stopReason: final.stop_reason ?? null });
    const halted = final.stop_reason === "max_tokens" ? `the output cap (${cfg.maxTokens} tokens) was reached before the end`
      : final.stop_reason === "refusal" ? `the model declined${final.stop_details?.category ? ` (${final.stop_details.category})` : ""}`
      : !text.trim() ? `the model returned nothing${final.stop_reason ? ` (${final.stop_reason})` : ""}` : null;
    if (halted) { await finish("error", `The draft stopped before finishing: ${halted}. Your last saved version is untouched: run it again.`); return; }
    if (sources.size) text += `\n\n### Sources read\n${[...sources].map(([url, title]) => `- [${title}](${url})`).join("\n")}\n`;
    await finish("done", null);
  } catch (e) {
    await finish("error", `The draft didn't complete: ${anthropicErrorMessage(e)}`).catch(() => {});
  }
}
