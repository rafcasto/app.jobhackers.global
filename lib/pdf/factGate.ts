import { assertFacts, factSourceAdvice, scopeClaimAdvice, driftClaimAdvice, withheldClaimAdvice, setFactFiles, stripMarkup, verifyFacts } from "./careerops/facts/verify-cv-facts.mjs";
import { candidateOwnWords, voiceDashWarning, voiceIssues, voiceTellMessage } from "./careerops/facts/cv-voice.mjs";
import type { Workbook } from "../pipeline/types";

// career-ops' CV fact gate (verify-cv-facts.mjs, vendored whole), as generate-pdf.mjs and build-cv-latex.mjs run it
// before a CV is written: every metric, employer, title, tool, scope and association in the generated document has to
// be backed by the sources. The sources are the member's own: cv.md is Profile › CV, article-digest.md the proof
// points and competencies (as the pdf mode reads them), config/cv-facts.json the exceptions the member allowed here.

export interface FactClaim { kind: string; value: string; line?: string; sourceLine?: string; added?: string[]; id?: string }
export interface FactResult {
  verdict: "pass" | "warn" | "block";
  invented: string[]; unsupportedFacts: FactClaim[]; advisoryFacts: FactClaim[]; forbidden: string[]; warnings: string[];
  coverage: { message: string; spans: string[] } | null; configMissing: boolean;
  /** assertFacts' message when the gate blocks (the voice check's, when that is what blocked). */
  message: string | null;
  /** cv-voice.mjs: banned stock phrases block (`tell`), long dashes warn (`dash`); null when it didn't run. */
  voice: { issues: { kind: "banned-phrase" | "em-dash" | "invented-number"; value: string }[]; tell: string | null; dash: string | null } | null;
}
export interface FactConfig { allow_metrics: string[]; allow_facts: string[]; allow_swaps: string[]; forbidden_phrases: string[]; warn_phrases: string[] }

const SOURCES = { sourcePaths: ["cv.md", "article-digest.md"], configPath: "config/cv-facts.json", cwd: "/" };

/** The workbook section that holds config/cv-facts.json, as JSON text. */
export const FACTS_SECTION = "cv-facts";

export function factConfigText(workbook: Workbook | null | undefined): string | null {
  const t = workbook?.[FACTS_SECTION]?.config?.trim();
  return t ? t : null;
}

function load(workbook: Workbook | null | undefined, extra: Record<string, string>) {
  const digest = [workbook?.proof?.proof, workbook?.competencies?.competencies].map((s) => s?.trim()).filter(Boolean).join("\n\n");
  setFactFiles({ ...extra, "cv.md": workbook?.["master-cv"]?.cv ?? "", "article-digest.md": digest, "config/cv-facts.json": factConfigText(workbook) ?? undefined });
}

/**
 * generate-pdf.mjs's gate on the rendered CV HTML, build-cv-latex.mjs's on the LaTeX payload's fact surface, and
 * generate-latex.mjs's on a patched .tex — where latex-tex passes the member's own .tex as one more source
 * (`extraSources`, e.g. { "source.tex": text }).
 */
export function checkCvFacts(doc: string, workbook: Workbook | null | undefined, { label = "CV", extraSources = {}, voice }: { label?: string; extraSources?: Record<string, string>; voice?: { text: string; mode: "pdf" | "latex" } } = {}): FactResult {
  load(workbook, extraSources);
  const opts = { ...SOURCES, sourcePaths: [...SOURCES.sourcePaths, ...Object.keys(extraSources)] };
  const r = verifyFacts(doc, opts) as Omit<FactResult, "message" | "voice">;
  let message: string | null = null;
  if (r.verdict === "block") {
    try { assertFacts(doc, { ...opts, label }); } catch (e) { message = e instanceof Error ? e.message : String(e); }
  }
  const v = voice ? voiceCheck(voice.text, voice.mode, workbook, extraSources, label) : null;
  const verdict = v?.tell ? "block" : r.verdict === "pass" && v?.dash ? "warn" : r.verdict;
  return { ...r, verdict, message: v?.tell ?? message, voice: v };
}

/**
 * The wording the candidate wrote, as each renderer feeds cv-voice.mjs: generate-pdf.mjs reads cv.md as it is,
 * generate-latex.mjs strips cv.md and each --source file on its own; both add candidateOwnWords (the cv-facts allow
 * lists; voice-dna.md has no home here). article-digest.md backs facts, not phrasing.
 */
function voiceCheck(text: string, mode: "pdf" | "latex", workbook: Workbook | null | undefined, extraSources: Record<string, string>, label: string): FactResult["voice"] {
  const cv = workbook?.["master-cv"]?.cv ?? "";
  const own = candidateOwnWords("/") as string;
  const source = mode === "pdf" ? `${cv}\n${own}` : [cv, ...Object.values(extraSources)].map((t) => `\n${stripMarkup(t, { keepLineBreaks: true }) as string}`).join("") + `\n${own}`;
  const issues = voiceIssues(text, source) as NonNullable<FactResult["voice"]>["issues"];
  return { issues, tell: voiceTellMessage(issues, label) as string | null, dash: voiceDashWarning(issues, label) as string | null };
}

/** The upstream advice line for one blocking fact (assertFacts' wording). */
export function claimAdvice(c: FactClaim): string | null {
  if (c.kind === "scope") return scopeClaimAdvice(c) as string;
  if (c.kind === "drift") return driftClaimAdvice(c as never) as string;
  if (c.kind === "hidden" || c.kind === "ask-first") return withheldClaimAdvice(c as never) as string;
  return null;
}
export const sourceAdvice = () => factSourceAdvice() as string;

/** config/cv-facts.json with one more verified exception: a metric goes to allow_metrics, anything else to allow_facts. */
export function allowException(configText: string | null, kind: "metric" | "fact", value: string): string {
  let cfg: Partial<FactConfig> = {};
  try { cfg = configText ? (JSON.parse(configText) as Partial<FactConfig>) : {}; } catch { cfg = {}; }
  const key = kind === "metric" ? "allow_metrics" : "allow_facts";
  const list = Array.isArray(cfg[key]) ? cfg[key]! : [];
  if (!list.includes(value)) list.push(value);
  return JSON.stringify({ allow_metrics: [], allow_facts: [], allow_swaps: [], forbidden_phrases: [], warn_phrases: [], ...cfg, [key]: list }, null, 2);
}

/** The exceptions currently allowed, for listing and removal. */
export function exceptions(configText: string | null): { kind: "metric" | "fact"; value: string }[] {
  try {
    const cfg = configText ? (JSON.parse(configText) as Partial<FactConfig>) : {};
    return [...(cfg.allow_metrics ?? []).map((value) => ({ kind: "metric" as const, value })), ...(cfg.allow_facts ?? []).map((value) => ({ kind: "fact" as const, value }))];
  } catch { return []; }
}

export function removeException(configText: string | null, kind: "metric" | "fact", value: string): string {
  let cfg: Partial<FactConfig> = {};
  try { cfg = configText ? (JSON.parse(configText) as Partial<FactConfig>) : {}; } catch { cfg = {}; }
  const key = kind === "metric" ? "allow_metrics" : "allow_facts";
  return JSON.stringify({ ...cfg, [key]: (cfg[key] ?? []).filter((v) => v !== value) }, null, 2);
}
