// The models the engine may run, their prices, and what a call cost. One table, read by the modes route (which model
// runs which mode), the usage ledger (what it cost) and the admin page (what the admin may pick). Prices are the
// Anthropic first-party API rates in USD per million tokens; a web search is billed per search.

export interface ModelInfo {
  id: string;
  label: string;
  /** career-ops' spend tier this model answers to (modes/_shared.md → Spend Tier). */
  tier: "economy" | "standard" | "premium";
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
}

export const MODELS: readonly ModelInfo[] = [
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", tier: "economy", input: 0.10, output: 0.50, cacheWrite: 0.125, cacheRead: 0.01 },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", tier: "standard", input: 2.00, output: 10.00, cacheWrite: 2.50, cacheRead: 0.10 },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", tier: "premium", input: 4.00, output: 20.00, cacheWrite: 5.00, cacheRead: 0.20 },
];
export const MODEL_IDS = MODELS.map((m) => m.id);
export const isModelId = (v: unknown): v is string => typeof v === "string" && MODEL_IDS.includes(v);
export const modelInfo = (id: string): ModelInfo | undefined => MODELS.find((m) => m.id === id);

/** USD per web search (the server tool), on top of the tokens it adds. */
export const WEB_SEARCH_USD = 0.01;

export type Effort = "low" | "medium" | "high";
/**
 * The effort a mode asks for, adjusted to the model. Thinking tokens count against max_tokens, and on the economy model a
 * "high" run of the evaluation spent the whole 24K cap thinking and emitted no text (stop_reason max_tokens, empty output).
 * Haiku's own default is medium; that is where its thinking fits the budget and the report still comes out.
 */
export function effortFor(model: string, requested: Effort): Effort {
  return /haiku/.test(model) && requested === "high" ? "medium" : requested;
}

/** The web-search tool type a model takes: the dynamic-filtering variant on Sonnet and Opus, the basic one on Haiku. */
export function webSearchToolType(model: string): "web_search_20260209" | "web_search_20250305" {
  return /haiku/.test(model) ? "web_search_20250305" : "web_search_20260209";
}

export interface UsageCounts { inputTokens: number; outputTokens: number; cacheWriteTokens: number; cacheReadTokens: number; webSearches: number }

/** What one call cost, from its usage block. An unknown model is priced at the standard tier so the ledger never under-counts. */
export function costUsd(model: string, u: UsageCounts): number {
  const m = modelInfo(model) ?? MODELS.find((x) => x.tier === "standard")!;
  const perM = (n: number, price: number) => (n / 1_000_000) * price;
  const usd = perM(u.inputTokens, m.input) + perM(u.outputTokens, m.output) + perM(u.cacheWriteTokens, m.cacheWrite) + perM(u.cacheReadTokens, m.cacheRead) + u.webSearches * WEB_SEARCH_USD;
  return Math.round(usd * 1_000_000) / 1_000_000;
}

// ---- Which model runs which mode, by default (career-ops' tiers: evaluation on standard, everything else on economy) ----
export const MODE_NAMES = ["evaluate", "triage", "tailor-cv", "pdf", "cover", "answers", "email", "research", "interview-prep", "interview-plan", "practice", "debrief", "redflags", "offer-prep", "negotiation", "outreach", "people", "followup", "classify-reply", "search-profile", "intake", "compare", "kit", "tool", "hunt"] as const;
export type ModeName = (typeof MODE_NAMES)[number];
export const isModeName = (v: unknown): v is ModeName => typeof v === "string" && (MODE_NAMES as readonly string[]).includes(v);

export const MODE_LABEL: Record<ModeName, string> = {
  evaluate: "Evaluate a posting (oferta)", triage: "First-pass triage", "tailor-cv": "Tailor my CV", pdf: "CV PDF payload (pdf)", cover: "Cover letter", answers: "Form answers", email: "Email",
  research: "Company research (deep)", "interview-prep": "Interview prep", practice: "Practice a round", debrief: "Debrief a round", redflags: "Interview red flags",
  "interview-plan": "Interview prep plan", "offer-prep": "Offer walk-through", negotiation: "Negotiation", outreach: "Outreach message", people: "People research (contacto)", followup: "Follow-up nudge (followup)", "classify-reply": "Classify a reply", "search-profile": "Read archetypes (search profile)", intake: "Intake proposals", compare: "Compare offers (ofertas)", kit: "New application kit", tool: "Career tools (titles, upskill, ats…)", hunt: "Find jobs › AI hunt (discover)",
};

const STANDARD = "claude-sonnet-5-5", ECONOMY = "claude-haiku-5-5";
export const DEFAULT_MODELS: Record<ModeName, string> = {
  evaluate: STANDARD, triage: ECONOMY, "tailor-cv": ECONOMY, pdf: ECONOMY, cover: ECONOMY, answers: ECONOMY, email: ECONOMY, research: ECONOMY, "interview-prep": ECONOMY, "interview-plan": ECONOMY,
  practice: ECONOMY, debrief: ECONOMY, redflags: ECONOMY, "offer-prep": ECONOMY, negotiation: ECONOMY, outreach: ECONOMY, people: ECONOMY, followup: ECONOMY, "classify-reply": ECONOMY, "search-profile": ECONOMY, intake: ECONOMY, compare: ECONOMY, kit: ECONOMY, tool: ECONOMY, hunt: ECONOMY,
};
