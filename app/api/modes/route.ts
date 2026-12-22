import { after } from "next/server";
import { anthropicClient, anthropicConfigured, anthropicErrorMessage } from "@/lib/anthropic/client";
import { effortFor, webSearchToolType, type Effort, type ModeName } from "@/lib/anthropic/models";
import { requireUser, isResponse } from "@/lib/server/auth";
import { modelFor } from "@/lib/server/modelConfig";
import { WEB_SEARCH_MAX_USES, WEB_SEARCH_ON } from "@/lib/server/evaluate";
import { recordUsage } from "@/lib/server/usage";
import { contextText } from "@/lib/modes/context";
import { languageBlock } from "@/lib/modes/language";
import { ENGINE_RULES } from "@/lib/modes/rules";
import { EVALUATE_INSTRUCTIONS, EVALUATE_MAX_TOKENS, focusedEvaluateInstructions, parseEvaluationOptions } from "@/lib/modes/evaluatePrompt";
import { STOP_NOTE_PREFIX } from "@/lib/pipeline/evaluation";
import { PEOPLE_MAX_SEARCHES } from "@/lib/pipeline/peopleResearch";
import { PDF_INSTRUCTIONS, PDF_MAX_TOKENS } from "@/lib/modes/pdfPrompt";
import { ANSWERS_INSTRUCTIONS, FOLLOWUP_INSTRUCTIONS, CLASSIFY_REPLY_INSTRUCTIONS, COMPARE_INSTRUCTIONS, COVER_INSTRUCTIONS, DEBRIEF_INSTRUCTIONS, HUNT_INSTRUCTIONS, EMAIL_INSTRUCTIONS, KIT_INSTRUCTIONS, TOOL_INSTRUCTIONS, INTERVIEW_PREP_INSTRUCTIONS, INTERVIEW_PLAN_INSTRUCTIONS, OFFER_PREP_INSTRUCTIONS, OUTREACH_INSTRUCTIONS, peopleInstructions, PRACTICE_INSTRUCTIONS, REDFLAG_INSTRUCTIONS, RESEARCH_PROMPT_INSTRUCTIONS, TAILOR_CV_INSTRUCTIONS, researchRunInstructions } from "@/lib/modes/vendored";

export const runtime = "nodejs";
export const maxDuration = 300;

// The modes: named, single-purpose tasks run against the member's own data, the way career-ops runs
// its modes (oferta · cover · apply · email · deep · interview-prep · interview/practice · interview/debrief ·
// interview-redflag · offer-prep · negotiation-roi · contacto · followup · reply-watch · text). Every mode but negotiation runs
// career-ops' own mode text, synced verbatim (lib/modes/vendored.ts); negotiation has no upstream mode file (negotiation-roi.mjs is a script). Streaming,
// with the stable half of the system prompt cached; the member's profile is the volatile half and goes after the
// breakpoint. Which model runs which mode is the admin's call (lib/server/modelConfig — career-ops' spend tiers:
// the evaluation on the standard model, the rest on the economy one); every call lands in the usage ledger.
// Every mode drafts or judges; none sends a message or changes a status.

// Company research and the evaluation use the web-search server tool, capped per run (a cent or so a search). Set
// RESEARCH_WEB_SEARCH=off to run without it — research then writes the prompt for the member to paste into a
// search-enabled assistant, which is exactly what career-ops' deep mode does; the evaluation marks what it couldn't check.
// One setting for both callers: this route and the server evaluation (lib/server/evaluate.ts).

const RULES = ENGINE_RULES;
/** The modes that load `_shared.md` upstream, and so every declared market's `_shared.md` too (modes/_markets.md). */
const MARKET_MODES = new Set(["evaluate", "cover", "answers"]);

// maxTokens is a ceiling, not a length target: thinking is always on for every 5.5 model and counts against it, so a
// short reply still needs headroom (a 600 cap stopped an outreach email at "Hi Dawson, thanks"). Length comes from the instructions.
// Every mode that writes a document gets 16K. With adaptive thinking the model's reasoning shares max_tokens with the
// answer, so caps sized for the answer alone (3–9K) stopped mid-draft with max_tokens — cover at 3K, tailor-cv at 6K.
// A ceiling, not a spend: tokens bill as used. kit writes four documents in one answer: 32K.
const WRITING_CAP = 16_000;

const MODES: Record<string, { instructions: string; maxTokens: number; contextChars: number; effort: Effort; webSearch?: boolean; /** Searches per run, when the mode's own ceiling is lower than the route's. */ maxSearches?: number }> = {
  // career-ops' contacto, verbatim behind a preface (lib/modes/vendored.ts).
  outreach: { maxTokens: WRITING_CAP, contextChars: 20_000, effort: "low", instructions: OUTREACH_INSTRUCTIONS },
  // career-ops' contacto, Steps 1–3 and 6: find ONE person to write to, on the public web. Three searches is upstream's
  // hard ceiling. The answer is JSON the page reads (lib/pipeline/peopleResearch.ts); nothing is saved until the member says so.
  people: { maxTokens: WRITING_CAP, contextChars: 20_000, effort: "medium", webSearch: true, maxSearches: PEOPLE_MAX_SEARCHES, instructions: peopleInstructions(WEB_SEARCH_ON, PEOPLE_MAX_SEARCHES) },
  // career-ops' followup, Step 3 (the follow-up draft frameworks) plus _writing.md, verbatim behind a preface — a nudge on
  // a thread that already has a message in it. The context is wider than outreach's: the frameworks quote cv.md.
  followup: { maxTokens: WRITING_CAP, contextChars: 60_000, effort: "low", instructions: FOLLOWUP_INSTRUCTIONS },
  // career-ops' reply-watch classification, verbatim behind a preface.
  "classify-reply": { maxTokens: 2000, contextChars: 4_000, effort: "low", instructions: CLASSIFY_REPLY_INSTRUCTIONS },
  // career-ops' full A–H evaluation — the instructions live in lib/modes/evaluatePrompt.ts; the report's post-processing in lib/pipeline/evaluation.ts.
  // Full effort (the model's default; career-ops' CLI runs at it): at medium the tables flatten into prose and sections merge.
  evaluate: { maxTokens: EVALUATE_MAX_TOKENS, contextChars: 160_000, effort: "high", webSearch: true, instructions: EVALUATE_INSTRUCTIONS },
  // career-ops' pdf mode, content step: the render payload for the CV PDF — the instructions live in lib/modes/pdfPrompt.ts; the HTML and the PDF in lib/pdf and app/api/pdf.
  pdf: { maxTokens: PDF_MAX_TOKENS, contextChars: 160_000, effort: "medium", instructions: PDF_INSTRUCTIONS },
  // career-ops' cover (Steps 0–8 and its language rules) plus _writing.md, verbatim behind a preface; the four answers come from the sheet.
  cover: { maxTokens: WRITING_CAP, contextChars: 160_000, effort: "medium", instructions: COVER_INSTRUCTIONS },
  // career-ops' apply, answer-drafting steps only (4b, 5b, 6, 7) plus _writing.md and recruiter-side.md; the live form filler stays out.
  answers: { maxTokens: WRITING_CAP, contextChars: 160_000, effort: "medium", instructions: ANSWERS_INSTRUCTIONS },
  // career-ops' email plus _writing.md, verbatim behind a preface; the sheet picks the type.
  email: { maxTokens: WRITING_CAP, contextChars: 120_000, effort: "low", instructions: EMAIL_INSTRUCTIONS },
  // career-ops' deep: with web search the portal runs the six-axis prompt itself; without, it writes the prompt, as upstream does.
  // 16K, not 4K: thinking before and after each of up to 5 searches, the search tool's filtering, then six sourced sections and
  // a Sources list all share the cap — at 4K runs stopped mid-report (stop_reason max_tokens). A ceiling; tokens bill as used.
  research: { maxTokens: 16_000, contextChars: 120_000, effort: "medium", webSearch: true, instructions: WEB_SEARCH_ON ? researchRunInstructions(WEB_SEARCH_MAX_USES) : RESEARCH_PROMPT_INSTRUCTIONS },
  // career-ops' interview-prep plus recruiter-side.md, verbatim behind a preface.
  "interview-prep": { maxTokens: WRITING_CAP, contextChars: 160_000, effort: "medium", instructions: INTERVIEW_PREP_INSTRUCTIONS },
  // career-ops' interview/plan, verbatim behind a preface; its ## Calendar JSON becomes an .ics in the browser (plan-ics.mjs).
  "interview-plan": { maxTokens: WRITING_CAP, contextChars: 160_000, effort: "medium", instructions: INTERVIEW_PLAN_INSTRUCTIONS },
  // career-ops' interview/practice, verbatim behind a preface; multi-turn.
  practice: { maxTokens: WRITING_CAP, contextChars: 160_000, effort: "low", instructions: PRACTICE_INSTRUCTIONS },
  // career-ops' interview/debrief, verbatim behind a preface.
  // 16K, not 6K: a long debrief (several rounds, the thinking before it) stopped with max_tokens, as the CV modes did. A ceiling.
  debrief: { maxTokens: 16_000, contextChars: 160_000, effort: "medium", instructions: DEBRIEF_INSTRUCTIONS },
  // career-ops' interview-redflag, verbatim behind a preface.
  redflags: { maxTokens: WRITING_CAP, contextChars: 160_000, effort: "medium", instructions: REDFLAG_INSTRUCTIONS },
  // career-ops' offer-prep, verbatim behind a preface.
  "offer-prep": { maxTokens: WRITING_CAP, contextChars: 160_000, effort: "medium", instructions: OFFER_PREP_INSTRUCTIONS },
  negotiation: {
    maxTokens: WRITING_CAP, contextChars: 120_000, effort: "low",
    instructions: `Draft the member's salary-negotiation talking points — career-ops' negotiation-roi and the Comp dimension of oferta. Inputs: the numbers they gave (desired range and floor from the profile, the posting's advertised figure, the offer's actual figure, currency), and their cv.md and proof points. Safety gate, absolute: a figure appears in a talking point ONLY if that same number, with its unit, is in cv.md or proof points verbatim — otherwise leave the achievement unquantified or leave it out. Never guess a wage basis, a market rate or a frequency; never present a market figure you don't have.

Output, in Markdown:
## Negotiation — {Company}
**Where the offer sits:** restate the gaps the member computed (desired vs advertised vs actual, the floor) in one sentence each; if the offer is under the floor, say so plainly — the profile says that is a walk-away, and the member's own negotiation script applies.
### Three talking points — each: the ask (a number or range from the member's own figures), anchored in one verified achievement from cv.md in one sentence, in first person, ready to say aloud. Mark any point you could not anchor in a verified figure as "(no verified figure — say it without the number)".
### If they push back — one sentence each for: location discount, "that's the top of the band", competing-offer leverage (only if the member said they have one).
### Not to say — two things that weaken the position (apologising for the number, naming the current salary first).`,
  },
  // career-ops' ofertas: the weighted 10-dimension comparison of 2–3 evaluated applications, verbatim behind a preface.
  compare: { maxTokens: WRITING_CAP, contextChars: 40_000, effort: "medium", instructions: COMPARE_INSTRUCTIONS },
  // career-ops' web New application: the whole kit (answers, cover letter, tailored CV, outreach) as one JSON object.
  kit: { maxTokens: 32_000, contextChars: 160_000, effort: "medium", instructions: KIT_INSTRUCTIONS },
  // Career tools: career-ops' remaining modes; options.toolId picks the mode text (lib/modes/tools.ts).
  // 16K, not 6K: several tools write a whole CV (latex, latex-tex, cv-rewrite, cv-ingest) and the thinking before it
  // shares the cap — they stopped with max_tokens at 6K, as tailor-cv and pdf did. A ceiling; tokens bill as used.
  tool: { maxTokens: 16_000, contextChars: 160_000, effort: "medium", instructions: "" },
  // career-ops' Explore › AI hunt: modes/discover.md + the route's output contract, verbatim; searches the public web.
  hunt: { maxTokens: WRITING_CAP, contextChars: 60_000, effort: "medium", webSearch: true, instructions: HUNT_INSTRUCTIONS },
  // career-ops' text (tailored Markdown CV) plus _writing.md and heuristics/recruiter-side.md, verbatim behind a preface.
  // 16K, not 6K: the whole rewritten CV plus the thinking before it share the cap — a long CV stopped mid-way at 6K
  // (stop_reason max_tokens). A ceiling; tokens bill as used.
  "tailor-cv": { maxTokens: 16_000, contextChars: 160_000, effort: "medium", instructions: TAILOR_CV_INSTRUCTIONS },
};


export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  if (!anthropicConfigured()) return new Response("The engine isn't configured yet (ANTHROPIC_API_KEY).", { status: 503 });

  const body = await req.json().catch(() => null) as { mode?: string; messages?: { role: "user" | "assistant"; content: string }[]; context?: Record<string, unknown>; options?: { evaluationSections?: unknown; toolId?: unknown } } | null;
  const modeName = body?.mode && MODES[body.mode] ? body.mode : null;
  const mode = modeName ? MODES[modeName] : null;
  const langBlock = modeName && modeName !== "classify-reply" ? languageBlock(body?.context, { markets: MARKET_MODES.has(modeName), modeFile: modeName === "evaluate" ? "evaluation" : modeName === "answers" ? "apply" : undefined }) : null;
  if (!mode || !modeName) return new Response(`Unknown mode. One of: ${Object.keys(MODES).join(", ")}.`, { status: 400 });
  const messages = (body?.messages ?? []).filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim());
  if (messages.length === 0) return new Response("Nothing to work on.", { status: 400 });
  // Evaluation options (career-ops' focused evaluation): absent → the full evaluation; an invalid selection never spends tokens.
  const sections = modeName === "evaluate" ? body?.options?.evaluationSections : undefined;
  if (sections !== undefined && !parseEvaluationOptions(sections).ok) return new Response("Choose valid evaluation sections before scoring.", { status: 400 });
  const focused = sections !== undefined ? focusedEvaluateInstructions(sections) : null;
  const toolText = modeName === "tool" ? TOOL_INSTRUCTIONS[String(body?.options?.toolId ?? "")] : undefined;
  if (modeName === "tool" && !toolText) return new Response("Unknown tool.", { status: 400 });
  const instructions = toolText ?? focused ?? mode.instructions;

  const model = await modelFor(modeName as ModeName);
  const client = anthropicClient();
  // A focused evaluation searches only when "Salary and company research" is selected, as upstream's scope says.
  const useSearch = !!mode.webSearch && WEB_SEARCH_ON && (!focused || (Array.isArray(sections) && sections.includes("research")));
  const startedAt = Date.now();
  const stream = client.messages.stream({
    model,
    max_tokens: mode.maxTokens,
    output_config: { effort: effortFor(model, mode.effort) },
    system: [
      { type: "text", text: `${RULES}\n\nTask: ${instructions}`, cache_control: { type: "ephemeral" } },
      // The member's output language and declared markets (profile › Narrative › Language): its own cached block, shared by
      // every member with the same settings. Markets load only where career-ops loads _shared.md (oferta, cover, apply).
      ...(langBlock ? [{ type: "text" as const, text: langBlock, cache_control: { type: "ephemeral" as const } }] : []),
      { type: "text", text: contextText(body?.context ?? {}, mode.contextChars) },
    ],
    messages: messages.map((m) => ({ role: m.role, content: m.content })),
    // The web-search server tool runs on Anthropic's side; its results come back as content blocks and
    // citations on the text, which the stream handlers below turn into a Sources list.
    ...(useSearch ? { tools: [{ type: webSearchToolType(model), name: "web_search" as const, max_uses: mode.maxSearches ?? WEB_SEARCH_MAX_USES }] } : {}),
  });
  // The ledger line, once the stream has ended — after the response, so the member never waits on it.
  after(async () => {
    const final = await stream.finalMessage().catch(() => null);
    await recordUsage({ uid: user.uid, email: user.email, mode: modeName, model, usage: final?.usage, startedAt, stopReason: final?.stop_reason ?? null });
  });

  const encoder = new TextEncoder();
  const sources = new Map<string, string>();
  const readable = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false, textLength = 0, halted: string | null = null;
      const close = () => { if (!closed) { closed = true; controller.close(); } };
      stream.on("text", (delta) => { textLength += delta.length; controller.enqueue(encoder.encode(delta)); });
      // Why the model stopped, when it is not "it finished": the member sees the reason instead of a half report with no explanation.
      stream.on("finalMessage", (m) => {
        if (m.stop_reason === "max_tokens") halted = `max_tokens — the output cap (${mode.maxTokens} tokens) was reached before the end`;
        else if (m.stop_reason === "refusal") halted = `refusal — the model declined${m.stop_details?.category ? ` (${m.stop_details.category})` : ""}`;
        else if (textLength === 0) halted = `no text — the model returned nothing${m.stop_reason ? ` (${m.stop_reason})` : ""}`;
      });
      if (useSearch) {
        stream.on("citation", (c) => { if (c.type === "web_search_result_location" && c.url) sources.set(c.url, c.title ?? c.url); });
        stream.on("contentBlock", (block) => {
          if (block.type === "web_search_tool_result" && Array.isArray(block.content)) for (const r of block.content) if (r.type === "web_search_result" && r.url && !sources.has(r.url)) sources.set(r.url, r.title || r.url);
        });
      }
      stream.on("error", (err) => { controller.enqueue(encoder.encode(`\n\n_${anthropicErrorMessage(err)}_`)); close(); });
      stream.on("end", () => {
        if (halted) controller.enqueue(encoder.encode(`${STOP_NOTE_PREFIX}${halted}_`));
        // The evaluation's Machine Summary must stay last: its sources go to the console, not the report. People research
        // answers in JSON, each person with their own source.
        if (sources.size && modeName !== "evaluate" && modeName !== "hunt" && modeName !== "people") controller.enqueue(encoder.encode(`\n\n### Sources read\n${[...sources].map(([url, title]) => `- [${title}](${url})`).join("\n")}\n`));
        close();
      });
    },
    cancel() { stream.abort(); },
  });
  return new Response(readable, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
