import { unsupportedClaims } from "../pipeline/careerops/cv-rewrite.mjs";
import { assertFacts, auditClaims, factSourceAdvice, scopeClaimAdvice, driftClaimAdvice, withheldClaimAdvice, setFactFiles, stripMarkup, verifyFacts, withheldEntries } from "./careerops/facts/verify-cv-facts.mjs";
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
  /** A rule under CV › Fact rules the gate refused, so nothing was checked. */
  configError?: string;
  /** The hidden / ask-first entries in the sources, and whether this application approved each (upstream's `withheld`). */
  withheld: { id: string; title: string; visibility: "hidden" | "ask"; approved: boolean }[];
  /** Approvals saved on the application that no longer name exactly one ask-first entry (a renamed heading): not applied. */
  staleAsk: string[];
}
export interface FactConfig { allow_metrics: string[]; allow_facts: string[]; allow_swaps: string[]; forbidden_phrases: string[]; warn_phrases: string[] }

const SOURCES = { sourcePaths: ["cv.md", "article-digest.md"], configPath: "config/cv-facts.json", cwd: "/" };

/** The workbook section that holds config/cv-facts.json: one list field per key (Profile › CV › Fact rules). */
export const FACTS_SECTION = "cv-facts";
export const FACT_KEYS = ["allow_metrics", "allow_facts", "allow_swaps", "forbidden_phrases", "warn_phrases"] as const;
export type FactKey = (typeof FACT_KEYS)[number];

const lines = (v: string | undefined) => (v ?? "").split("\n").map((l) => l.trim()).filter(Boolean);

/** The member's rules, per key. A `config` JSON field (how step 25 first stored them) is folded in. */
export function factConfig(workbook: Workbook | null | undefined): FactConfig {
  const sec = workbook?.[FACTS_SECTION] ?? {};
  let legacy: Partial<Record<FactKey, unknown>> = {};
  try { legacy = sec.config?.trim() ? (JSON.parse(sec.config) as typeof legacy) : {}; } catch { legacy = {}; }
  const out = {} as FactConfig;
  for (const k of FACT_KEYS) {
    const old = Array.isArray(legacy[k]) ? (legacy[k] as unknown[]).filter((x): x is string => typeof x === "string") : [];
    out[k] = [...new Set([...lines(sec[k]), ...old])];
  }
  return out;
}

/** config/cv-facts.json as the gate reads it, or null when the member has no rules (upstream: the file is missing). */
export function factConfigText(workbook: Workbook | null | undefined): string | null {
  const cfg = factConfig(workbook);
  return FACT_KEYS.some((k) => cfg[k].length) ? JSON.stringify(cfg, null, 2) : null;
}

/** article-digest.md as the gate reads it: the member's digest itself, then the proof points and superpowers. */
const digestOf = (workbook: Workbook | null | undefined) => [workbook?.digest?.digest, workbook?.proof?.proof, workbook?.competencies?.competencies].map((s) => s?.trim()).filter(Boolean).join("\n\n");

function load(workbook: Workbook | null | undefined, extra: Record<string, string>) {
  // voice-dna.md is read only by cv-voice's candidateOwnWords: wording the member wrote outside cv.md.
  setFactFiles({ ...extra, "cv.md": workbook?.["master-cv"]?.cv ?? "", "article-digest.md": digestOf(workbook), "config/cv-facts.json": factConfigText(workbook) ?? undefined, "voice-dna.md": workbook?.["voice-dna"]?.dna?.trim() || undefined });
}

/**
 * generate-pdf.mjs's gate on the rendered CV HTML, build-cv-latex.mjs's on the LaTeX payload's fact surface, and
 * generate-latex.mjs's on a patched .tex — where latex-tex passes the member's own .tex as one more source
 * (`extraSources`, e.g. { "source.tex": text }).
 */
export function checkCvFacts(doc: string, workbook: Workbook | null | undefined, { label = "CV", extraSources = {}, voice, allowAsk = [] }: { label?: string; extraSources?: Record<string, string>; voice?: { text: string; mode: "pdf" | "latex" }; allowAsk?: string[] | null } = {}): FactResult {
  load(workbook, extraSources);
  // --allow-ask: upstream refuses an id that names no ask-first entry, a hidden one, or several. A saved approval goes
  // stale when its heading is renamed, so it is set aside and reported rather than stopping the check.
  const entries = [workbook?.["master-cv"]?.cv ?? "", digestOf(workbook)].flatMap((t) => withheldEntries(t) as { id: string; visibility: string }[]);
  const valid = (id: string) => { const m = entries.filter((e) => e.id === id); return m.length === 1 && m[0].visibility === "ask"; };
  const asked = [...new Set(allowAsk ?? [])];
  const staleAsk = asked.filter((id) => !valid(id));
  const opts = { ...SOURCES, sourcePaths: [...SOURCES.sourcePaths, ...Object.keys(extraSources)], allowAsk: asked.filter(valid) };
  let r: Omit<FactResult, "message" | "voice" | "staleAsk">;
  try { r = verifyFacts(doc, opts as never) as typeof r; }
  catch (e) {
    // loadFactConfig refuses a malformed rule (an allow_swaps line that isn't "source word -> CV word"): nothing is checked.
    const msg = e instanceof Error ? e.message.replace(/ in \/config\/cv-facts\.json/, "") : String(e);
    return { verdict: "block", invented: [], unsupportedFacts: [], advisoryFacts: [], forbidden: [], warnings: [], coverage: null, configMissing: false, message: `Fact rules: ${msg}. Fix it under CV › Fact rules.`, voice: null, configError: msg, withheld: [], staleAsk };
  }
  let message: string | null = null;
  if (r.verdict === "block") {
    try { assertFacts(doc, { ...opts, label } as never); } catch (e) { message = e instanceof Error ? e.message : String(e); }
  }
  const v = voice ? voiceCheck(voice.text, voice.mode, workbook, extraSources, label) : null;
  const verdict = v?.tell ? "block" : r.verdict === "pass" && v?.dash ? "warn" : r.verdict;
  return { ...r, verdict, message: v?.tell ?? message, voice: v, staleAsk };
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

/** The section patch that adds one verified exception: a metric to allow_metrics, anything else to allow_facts. */
export function allowPatch(workbook: Workbook | null | undefined, kind: "metric" | "fact", value: string): Record<string, string> {
  const cfg = factConfig(workbook);
  const key: FactKey = kind === "metric" ? "allow_metrics" : "allow_facts";
  return { ...toFields(cfg), [key]: [...new Set([...cfg[key], value])].join("\n"), config: "" };
}

export function removePatch(workbook: Workbook | null | undefined, kind: "metric" | "fact", value: string): Record<string, string> {
  const cfg = factConfig(workbook);
  const key: FactKey = kind === "metric" ? "allow_metrics" : "allow_facts";
  return { ...toFields(cfg), [key]: cfg[key].filter((v) => v !== value).join("\n"), config: "" };
}

/** The exceptions currently allowed, for listing and removal. */
export function exceptions(workbook: Workbook | null | undefined): { kind: "metric" | "fact"; value: string }[] {
  const cfg = factConfig(workbook);
  return [...cfg.allow_metrics.map((value) => ({ kind: "metric" as const, value })), ...cfg.allow_facts.map((value) => ({ kind: "fact" as const, value }))];
}

const toFields = (cfg: FactConfig) => Object.fromEntries(FACT_KEYS.map((k) => [k, cfg[k].join("\n")])) as Record<FactKey, string>;

const escapeHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * career-ops' CV Studio rewrite check (web cv-studio/server.ts unsupportedRewriteClaims): the rewrite goes through the
 * PDF gate as the list item it will render as — so a changed verb is caught here, not on save — then auditClaims
 * against this bullet (a true metric from another role doesn't move in), plus cv-voice's stock phrases, with cv.md as
 * the wording evidence. Any claim discards the rewrite; a long dash only warns.
 */
export function rewriteClaims(text: string, bulletText: string, workbook: Workbook | null | undefined): { claims: string[]; warning: string | null; error?: string } {
  load(workbook, {});
  let cv: unknown;
  try { cv = verifyFacts(`<ul><li>${escapeHtml(text)}</li></ul>`, SOURCES); }
  catch (e) { return { claims: [], warning: null, error: `Fact rules: ${e instanceof Error ? e.message.replace(/ in \/config\/cv-facts\.json/, "") : String(e)}. Fix it under CV › Fact rules.` }; }
  const issues = voiceIssues(text, `${workbook?.["master-cv"]?.cv ?? ""}\n${candidateOwnWords("/") as string}`) as { kind: string; value: string }[];
  const tells = issues.filter((i) => i.kind === "banned-phrase").map((i) => i.value);
  const claims = [...new Set([...(unsupportedClaims(cv as never, auditClaims(text, bulletText) as never) as string[]), ...tells])];
  return { claims, warning: voiceDashWarning(issues) as string | null };
}
