import { parse as parseYaml } from "yaml";
import { isDiscardReason, type DiscardReason } from "./stages";
import { analyzeCoverage, extractKeywords, formatCoverageMarkdown } from "./keywords";
import { analyzeRoleClarity, formatRoleClarityMarkdown } from "./roleClarity";
import { insertRelocation } from "./relocation";
import type { Application } from "./types";
import { homeLocation } from "../compass/location";

// The evaluation report's machine side — career-ops' report contract (modes/oferta.md + the Machine Summary schema in
// batch/batch-prompt.md), as the `evaluate` mode is told to write it and as the tracker row reads it. Pure: no I/O.

// ---- The Machine Summary ----

export const LEGITIMACY_TIERS = ["High Confidence", "Proceed with Caution", "Suspicious"] as const;
export type LegitimacyTier = (typeof LEGITIMACY_TIERS)[number];
export type EvidenceStatus = "supported" | "partial" | "unknown";
export type WorkAuth = "sponsors" | "not_needed" | "unstated" | "no_sponsorship";
export type PositioningBand = "challenge" | "target" | "safety_net" | "out_of_scope" | "unknown";

export interface RequirementRow {
  requirement: string;
  jd_signal: string | null;
  evidence: "stated" | "structural" | "inferred";
  importance: "critical" | "high" | "meaningful" | "preferred" | "low_signal";
  match: "strong" | "partial" | "missing" | "na";
}

/** The Risk Summary block as a map — every key present, `not_evaluated` when the signal couldn't run (upstream's first-class state). */
export interface RiskSummary {
  legitimacy: "high_confidence" | "proceed_with_caution" | "suspicious" | "not_evaluated";
  classification: string; culture: string; interview_redflags: string; ai_infra: string; ai_screening_disclosure: string; fixed_term: string;
  relocation_purchasing_power: string; vacancy_disclosure: string; unpaid_placement: string; candidate_fees: string; accommodation_notice: string;
}
export const RISK_KEYS = ["legitimacy", "classification", "culture", "interview_redflags", "ai_infra", "ai_screening_disclosure", "fixed_term", "relocation_purchasing_power", "vacancy_disclosure", "unpaid_placement", "candidate_fees", "accommodation_notice"] as const satisfies readonly (keyof RiskSummary)[];

export interface MachineSummary {
  company: string; role: string;
  /** 1–5, one decimal. null when the block carried no number. */
  score: number | null;
  final_decision: string;
  archetype: string;
  legitimacy_tier: string;
  risk_level: string;
  confidence: string;
  work_auth: WorkAuth | "";
  hard_stops: string[]; soft_gaps: string[]; top_strengths: string[];
  score_evidence: Record<"cv_match" | "north_star" | "compensation" | "culture" | "red_flags", EvidenceStatus | "">;
  confidence_gaps: string[];
  positioning_band: PositioningBand | ""; positioning_band_reason: string;
  next_action: string;
  via: string | null; company_confidential: boolean;
  advertised_comp: string | null; reports_to: string | null; posting_location: string | null;
  requirement_importance: RequirementRow[];
  risk_summary: RiskSummary;
  /** Canonical ids from templates/discard-reasons.yml; anything else the model wrote lands in `other_reasons`. */
  discard_reasons: DiscardReason[];
  other_reasons: string[];
  /** Derived: a non-empty hard_stops list, or a Skip the block itself calls a hard stop. */
  hard_stop: boolean;
  /** Block A facts the report also states — read from the YAML when the model mirrored them, else blank. */
  seniority: string; remote: string;
}

const SUMMARY_HEADING = /^##[ \t]*Machine Summary[ \t]*\r?$/i;
const JD_HEADING = /^##[ \t]+Job Description\b/i;
const FENCE_MARK = /^ {0,3}(`{3,}|~{3,})(.*)$/;

/**
 * Offset of the report's own `## Machine Summary` heading, or -1 — career-ops' machine-summary-section.mjs: the archived
 * JD is untrusted text and may carry its own heading and fence, so a heading before the archive wins; after it, the last
 * heading outside a fence does.
 */
export function machineSummaryStart(markdown: string): number {
  let offset = 0, fence: string | null = null, afterArchive = false, last = -1, lastFenced = false;
  for (const line of String(markdown ?? "").split("\n")) {
    const mark = line.match(FENCE_MARK);
    if (afterArchive && SUMMARY_HEADING.test(line)) { last = offset; lastFenced = fence !== null; }
    if (fence) { if (mark && mark[1][0] === fence[0] && mark[1].length >= fence.length && !mark[2].trim()) fence = null; }
    else if (mark) fence = mark[1];
    else if (!afterArchive && SUMMARY_HEADING.test(line)) return offset;
    else if (JD_HEADING.test(line)) afterArchive = true;
    offset += line.length + 1;
  }
  return lastFenced ? -1 : last;
}
export function machineSummarySection(markdown: string): string { const s = machineSummaryStart(markdown); return s < 0 ? "" : String(markdown ?? "").slice(s); }
/** The report as the member reads it: everything before its own Machine Summary. The block stays in the saved report — it is for the row, not the reader. */
export function readableReport(markdown: string): string { const s = machineSummaryStart(markdown); return (s < 0 ? String(markdown ?? "") : String(markdown ?? "").slice(0, s)).replace(/\s+$/, ""); }

const str = (v: unknown, max = 2000): string => (typeof v === "string" ? v.trim().slice(0, max) : typeof v === "number" || typeof v === "boolean" ? String(v) : "");
const nullable = (v: unknown): string | null => { const s = str(v); return s && !/^(null|none|—|-|n\/a)$/i.test(s) ? s : null; };
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => str(x, 400)).filter(Boolean) : typeof v === "string" && v.trim() ? [v.trim()] : []);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T | ""): T | "" => { const s = str(v).toLowerCase().replace(/[\s-]+/g, "_"); return (allowed as readonly string[]).includes(s) ? (s as T) : fallback; };
const evidenceStatus = (v: unknown): EvidenceStatus | "" => oneOf(v, ["supported", "partial", "unknown"] as const, "");

export function parseMachineSummary(report: string): MachineSummary | null {
  const section = machineSummarySection(report);
  const m = section.match(/^##[ \t]*Machine Summary[ \t]*\r?\n+\s*```(?:yaml)?\s*\n([\s\S]*?)\n\s*```/i);
  if (!m) return null;
  let raw: unknown;
  try { raw = parseYaml(m[1], { strict: false, uniqueKeys: false }); } catch { raw = parseLoose(m[1]); }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) raw = parseLoose(m[1]);
  const kv = raw as Record<string, unknown>;

  const score = Number(kv.score);
  const reasons = list(kv.discard_reasons).map((r) => r.split(":")[0].trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const se = (kv.score_evidence ?? {}) as Record<string, unknown>;
  const rs = (kv.risk_summary ?? {}) as Record<string, unknown>;
  const risk = Object.fromEntries(RISK_KEYS.map((k) => [k, str(rs[k]).toLowerCase().replace(/[\s-]+/g, "_") || "not_evaluated"])) as unknown as RiskSummary;
  if (!["high_confidence", "proceed_with_caution", "suspicious"].includes(risk.legitimacy)) risk.legitimacy = "not_evaluated";
  const rows: RequirementRow[] = (Array.isArray(kv.requirement_importance) ? kv.requirement_importance : []).flatMap((r) => {
    const o = (r ?? {}) as Record<string, unknown>;
    const requirement = str(o.requirement, 300);
    if (!requirement) return [];
    const evidence = oneOf(o.evidence, ["stated", "structural", "inferred"] as const, "inferred") || "inferred";
    let importance = oneOf(o.importance, ["critical", "high", "meaningful", "preferred", "low_signal"] as const, "meaningful") || "meaningful";
    // Block B's gate, machine-checked here as upstream does: an inferred row is never critical or high.
    if (evidence === "inferred" && (importance === "critical" || importance === "high")) importance = "meaningful";
    return [{ requirement, jd_signal: nullable(o.jd_signal), evidence, importance, match: oneOf(o.match, ["strong", "partial", "missing", "na"] as const, "partial") || "partial" }];
  });
  const hard_stops = list(kv.hard_stops);
  const final_decision = str(kv.final_decision, 40);
  const hardStopFlag = typeof kv.hard_stop === "boolean" ? kv.hard_stop : /^true$/i.test(str(kv.hard_stop));

  return {
    company: str(kv.company, 200), role: str(kv.role, 300),
    score: Number.isFinite(score) ? Math.round(score * 10) / 10 : null,
    final_decision, archetype: str(kv.archetype, 300), legitimacy_tier: str(kv.legitimacy_tier, 40), risk_level: str(kv.risk_level, 20), confidence: str(kv.confidence, 20),
    work_auth: oneOf(kv.work_auth, ["sponsors", "not_needed", "unstated", "no_sponsorship"] as const, ""),
    hard_stops, soft_gaps: list(kv.soft_gaps), top_strengths: list(kv.top_strengths),
    score_evidence: { cv_match: evidenceStatus(se.cv_match), north_star: evidenceStatus(se.north_star), compensation: evidenceStatus(se.compensation), culture: evidenceStatus(se.culture), red_flags: evidenceStatus(se.red_flags) },
    confidence_gaps: list(kv.confidence_gaps),
    positioning_band: oneOf(kv.positioning_band, ["challenge", "target", "safety_net", "out_of_scope", "unknown"] as const, ""), positioning_band_reason: str(kv.positioning_band_reason, 400),
    next_action: str(kv.next_action, 400),
    via: nullable(kv.via), company_confidential: kv.company_confidential === true || /^true$/i.test(str(kv.company_confidential)),
    advertised_comp: nullable(kv.advertised_comp), reports_to: nullable(kv.reports_to), posting_location: nullable(kv.posting_location),
    requirement_importance: rows, risk_summary: risk,
    discard_reasons: reasons.filter(isDiscardReason), other_reasons: reasons.filter((r) => !isDiscardReason(r)),
    hard_stop: hard_stops.length > 0 || hardStopFlag,
    seniority: str(kv.seniority, 60), remote: str(kv.remote, 40),
  };
}

/** The fallback reader for a block the YAML parser refuses — flat keys and simple lists only, as the old parser read them. */
function parseLoose(text: string): Record<string, unknown> {
  const kv: Record<string, unknown> = {};
  let listKey: string | null = null;
  for (const l of text.split("\n")) {
    const item = l.match(/^\s+-\s*(.+)$/);
    if (item && listKey) { (kv[listKey] as string[]).push(item[1].trim().replace(/^["']|["']$/g, "")); continue; }
    const mm = l.match(/^([a-z_]+)\s*:\s*(.*)$/i);
    if (!mm) continue;
    const key = mm[1], val = mm[2].trim();
    const inline = val.match(/^\[(.*)\]$/);
    if (inline) { kv[key] = inline[1].split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean); listKey = null; continue; }
    if (val === "") { kv[key] = []; listKey = key; continue; }
    kv[key] = val.replace(/^["']|["']$/g, ""); listKey = null;
  }
  return kv;
}

/** The row's `summary` field — what the tracker keeps beside the score. */
export function summaryForRow(s: MachineSummary): NonNullable<Application["summary"]> {
  return {
    archetype: s.archetype, seniority: s.seniority, remote: s.remote, risk_level: s.risk_level, final_decision: s.final_decision, hard_stop: s.hard_stop,
    legitimacy_tier: s.legitimacy_tier, work_auth: s.work_auth, confidence: s.confidence, positioning_band: s.positioning_band, via: s.via, advertised_comp: s.advertised_comp, next_action: s.next_action,
  };
}

// ---- The gates: a run that stopped before Block A (career-ops' `needs_confirmation` line) ----

export interface NeedsConfirmation { gate: "blacklist" | "dealbreaker" | "agency" | "posting_closed" | "jd_unavailable" | string; detail: string; resume: string; line: string }

/** The last `needs_confirmation:` line of a report, or null — the mode writes it as its final line when a gate stopped the run. */
export function parseNeedsConfirmation(report: string): NeedsConfirmation | null {
  const lines = report.trim().split("\n").map((l) => l.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= Math.max(0, lines.length - 5); i--) {
    const m = lines[i].match(/^`?needs_confirmation:\s*([a-z_]+)\s*(.*?)\s*(?:\s-\s(.*?))?`?$/i);
    if (m) return { gate: m[1].toLowerCase(), detail: (m[2] ?? "").trim(), resume: (m[3] ?? "").trim(), line: lines[i] };
  }
  return null;
}

// ---- A run that did not finish ----

/** The modes route ends a stream that stopped short with one italic line: `_Stopped before finishing: {reason}_`. */
export const STOP_NOTE_PREFIX = "\n\n_Stopped before finishing: ";
/** The reason the route appended, or null when the model finished on its own. */
export function parseStopNote(raw: string): string | null {
  const m = String(raw ?? "").match(/^_Stopped before finishing: ([^\n]*?)_\s*$/m);
  return m ? m[1] : null;
}
/** Whether the text is a report at all — the title career-ops' format opens with. A gate stop, a refusal and an empty answer are not. */
export function hasReport(raw: string): boolean { return /^# Evaluation: /m.test(String(raw ?? "")); }

// ---- The report as shown, and whether it kept career-ops' shape ----

const HEADER_FIELD = /^\*\*[^*\n]+:\*\*/;
/**
 * The member's view, ready for a GFM renderer: consecutive `**Field:** value` lines (the header, Block C's level lines) end
 * in hard breaks, since GFM joins single newlines into one paragraph and the header would read as one run-on line.
 * career-ops' web view parses the header into fields instead; the break keeps the Markdown as the mode wrote it. A
 * `## Cover Letter Draft` section (older reports) is left out, as career-ops' sample report carries none. The view ends with the
 * `## Verdict (lead)` block, the answer the report exists for; what follows it (Risk Summary, Score Evidence, Keywords, Keyword
 * Coverage, the archived JD, the Machine Summary) stays in the saved report, where the tracker row and the coverage check read it.
 * The route's stop note is left out too: the sheet reads it and says so itself.
 */
export function displayReport(markdown: string): string {
  // Reports saved before the mode stopped writing the Cover Letter Draft inline: the draft is Kit › Cover letter's, not the reader's.
  const lines = endAtVerdict(dropSection(readableReport(markdown), "Cover Letter Draft")).replace(/^_Stopped before finishing: [^\n]*_\s*$/m, "").replace(/\s+$/, "").split("\n");
  for (let i = 0; i < lines.length - 1; i++) if (HEADER_FIELD.test(lines[i]) && HEADER_FIELD.test(lines[i + 1]) && !/ {2}$/.test(lines[i])) lines[i] = `${lines[i]}  `;
  return lines.join("\n");
}

/** The report up to the end of its `## Verdict (lead)` block; a report with no such block is returned whole. */
function endAtVerdict(markdown: string): string {
  const v = markdown.match(/^##[ \t]+Verdict \(lead\)[^\n]*$/im);
  if (!v || v.index === undefined) return markdown;
  const rest = markdown.slice(v.index + v[0].length);
  const next = rest.search(NEXT_H2);
  return (next === -1 ? markdown : markdown.slice(0, v.index + v[0].length + next)).replace(/\s+$/, "");
}

/** The level-2 headings career-ops' Report format requires, in order (H and the Cover Letter Draft are conditional, Keyword Coverage is the app's). */
export const REPORT_SECTIONS = ["A) Role Summary", "B) Match with CV", "C) Level and Strategy", "D) Comp and Demand", "E) Customization Plan", "F) Interview Plan", "G) Posting Legitimacy", "Verdict (lead)", "Risk Summary", "Score Evidence", "Keywords extracted", "Job Description (archived verbatim)", "Machine Summary"] as const;

/** Where the report departs from the Report format — a required heading missing or out of order, no `# Evaluation:` title. Empty when it conforms. */
export function reportDrift(markdown: string): string[] {
  const body = String(markdown ?? "");
  const archive = body.search(/^##[ \t]+Job Description \(archived verbatim\)/im);
  const own = archive === -1 ? body : body.slice(0, archive); // headings inside the archived posting are the posting's, not the report's
  const out: string[] = [];
  if (!/^# Evaluation: /m.test(own)) out.push("no `# Evaluation:` title");
  let last = -1;
  for (const title of REPORT_SECTIONS) {
    let at: number;
    if (title === "Machine Summary") at = machineSummaryStart(body);
    else if (title === "Job Description (archived verbatim)") at = archive;
    else { const m = own.match(new RegExp(`^##[ \\t]+${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "im")); at = m?.index ?? -1; }
    if (at < 0) { out.push(`missing ## ${title}`); continue; }
    if (at < last) out.push(`## ${title} out of order`);
    last = Math.max(last, at);
  }
  return out;
}

// ---- Post-processing the report, as career-ops' post-evaluation steps do by script ----

const H2 = (title: string) => new RegExp(`^##[ \\t]+${title}[^\\n]*$`, "im");
const NEXT_H2 = /^##\s+/m;

/** Replace or insert a `## {title}` section. `before` names the heading it goes in front of; absent, the Machine Summary. */
function putSection(report: string, title: string, body: string, before: RegExp = /^##[ \t]*Machine Summary[ \t]*$/im): string {
  const block = `${body.trim()}\n\n`;
  const existing = report.match(H2(title));
  if (existing && existing.index !== undefined) {
    const rest = report.slice(existing.index + existing[0].length);
    const next = rest.search(NEXT_H2);
    const end = next === -1 ? report.length : existing.index + existing[0].length + next;
    return `${report.slice(0, existing.index)}${block}${report.slice(end).replace(/^\n+/, "")}`;
  }
  const at = report.search(before);
  if (at === -1) return `${report.replace(/\s+$/, "")}\n\n${block}`;
  return `${report.slice(0, at).replace(/\s+$/, "")}\n\n${block}${report.slice(at)}`;
}

/** Cut a `## {title}` section out of the report (heading to the next level-2 heading). */
function dropSection(report: string, title: string): string {
  const m = report.match(H2(title));
  if (!m || m.index === undefined) return report;
  const rest = report.slice(m.index + m[0].length);
  const next = rest.search(NEXT_H2);
  const end = next === -1 ? report.length : m.index + m[0].length + next;
  return `${report.slice(0, m.index).replace(/\s+$/, "")}\n\n${report.slice(end).replace(/^\n+/, "")}`;
}

/** career-ops step 1b: the Keyword Coverage block, computed against cv.md and placed after `## Keywords extracted`. */
export function insertKeywordCoverage(report: string, cv: string): string {
  const keywords = extractKeywords(report);
  if (keywords.length === 0) return report;
  const body = formatCoverageMarkdown(analyzeCoverage(keywords, cv), "cv.md");
  const clean = dropSection(report, "Keyword Coverage");
  const kw = clean.match(H2("Keywords extracted"));
  if (kw && kw.index !== undefined) {
    const rest = clean.slice(kw.index + kw[0].length);
    const next = rest.search(NEXT_H2);
    const insertAt = next === -1 ? clean.length : kw.index + kw[0].length + next;
    return `${clean.slice(0, insertAt).replace(/\s+$/, "")}\n\n${body.trim()}\n\n${clean.slice(insertAt)}`;
  }
  return putSection(clean, "Keyword Coverage", body, /^##[ \t]+Job Description\b/im);
}

/** The role-clarity sub-section at the end of Block G (oferta's advisory check), before `## Verdict (lead)`. Replaces one already there (also the older `### Role-clarity check` heading). */
export function insertRoleClarity(report: string, jd: string): string {
  const r = analyzeRoleClarity(jd);
  if (r.emptyInput) return report;
  const body = formatRoleClarityMarkdown(r);
  const verdict = report.search(/^##[ \t]+Verdict \(lead\)/im);
  const existing = report.match(/^###[ \t]+Role[- ]clarity\b[^\n]*$/im);
  if (existing && existing.index !== undefined) {
    const rest = report.slice(existing.index + existing[0].length);
    const next = rest.search(/^#{2,3}\s+/m);
    const end = next === -1 ? report.length : existing.index + existing[0].length + next;
    return `${report.slice(0, existing.index)}${body.trim()}\n\n${report.slice(end).replace(/^\n+/, "")}`;
  }
  if (verdict === -1) return report;
  return `${report.slice(0, verdict).replace(/\s+$/, "")}\n\n${body.trim()}\n\n${report.slice(verdict)}`;
}

/**
 * career-ops' JD archival: the `## Job Description (archived verbatim)` section carries the posting as pasted. The mode
 * writes the heading and the `Posted:` line only (the text is already on the row); this puts the text under it so the
 * saved report is self-contained, as every career-ops report is.
 */
export function archiveJd(report: string, jd: string): string {
  const text = jd.trim();
  if (!text) return report;
  const heading = report.match(/^##[ \t]+Job Description \(archived verbatim\)[^\n]*$/im);
  const ms = machineSummaryStart(report);
  if (heading && heading.index !== undefined) {
    const bodyStart = heading.index + heading[0].length;
    const end = ms > bodyStart ? ms : report.length;
    const current = report.slice(bodyStart, end);
    const posted = current.match(/^\s*Posted:[^\n]*$/im)?.[0].trim() ?? "Posted: not visible in source";
    return `${report.slice(0, bodyStart)}\n\n${posted}\n\n${text}\n\n${report.slice(end)}`;
  }
  const block = `## Job Description (archived verbatim)\n\nPosted: not visible in source\n\n${text}\n\n`;
  if (ms === -1) return `${report.replace(/\s+$/, "")}\n\n${block}`;
  return `${report.slice(0, ms).replace(/\s+$/, "")}\n\n${block}${report.slice(ms)}`;
}

/**
 * The report header's `**PDF:**` line (career-ops writes the rendered file's path there; the evaluation here writes
 * `not generated`). Replaces the line, or adds it after the last header field when the report has none.
 */
export function setReportPdfLine(report: string, value: string): string {
  const line = `**PDF:** ${value}`;
  if (/^\*\*PDF:\*\*.*$/m.test(report)) return report.replace(/^\*\*PDF:\*\*.*$/m, () => line);
  for (const field of ["Work Auth", "Legitimacy", "Decision", "Score"]) {
    const m = report.match(new RegExp(`^\\*\\*${field}:\\*\\*.*$`, "m"));
    if (m && m.index !== undefined) { const at = m.index + m[0].length; return `${report.slice(0, at)}\n${line}${report.slice(at)}`; }
  }
  return report;
}

/** The candidate's home location (profile.yml `location` / `candidate.location`): the first Targets location, else the contact location. */
export function homeLocationOf(workbook: Record<string, Record<string, string> | undefined> | null): string | null {
  return homeLocation(workbook);
}

/** Everything the app adds to the model's report after the stream ends. */
export function finishReport(report: string, { jd, cv, homeLocation = null }: { jd: string; cv: string; homeLocation?: string | null }): string {
  let out = report.trim();
  out = insertRoleClarity(out, jd);
  const ms = parseMachineSummary(out);
  if (ms) out = insertRelocation(out, { postingLocation: ms.posting_location, advertisedComp: ms.advertised_comp, homeLocation });
  out = insertKeywordCoverage(out, cv);
  out = archiveJd(out, jd);
  return `${out.trim()}\n`;
}

// ---- Block F → the story bank (career-ops appends the stories to interview-prep/story-bank.md; here the member clicks) ----

export interface StarStory { theme: string; title: string; s: string; t: string; a: string; r: string; reflection: string; bestFor: string }

/** The STAR+R rows of Block F's table, as stories. The header row names the columns; a row short of A is skipped (invisible to the readers, as upstream says). */
export function storiesFromReport(report: string): StarStory[] {
  const f = report.match(/^##[ \t]+F\)[^\n]*$/im);
  if (!f || f.index === undefined) return [];
  const rest = report.slice(f.index + f[0].length);
  const next = rest.search(NEXT_H2);
  const section = next === -1 ? rest : rest.slice(0, next);
  const rows = section.split("\n").map((l) => l.trim()).filter((l) => /^\|.*\|$/.test(l));
  if (rows.length < 3) return [];
  const cells = (l: string) => l.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  const header = cells(rows[0]).map((h) => h.toLowerCase());
  // An exact column name first; a prefix only for names long enough not to be a letter ("S" must not find "STAR+R Story").
  const col = (...names: string[]) => { const exact = header.findIndex((h) => names.includes(h)); return exact >= 0 ? exact : header.findIndex((h) => names.some((n) => n.length > 2 && h.startsWith(n))); };
  const iReq = col("jd requirement", "requirement"), iStory = col("star+r story", "story", "star"), iS = col("s"), iT = col("t"), iA = col("a"), iR = col("r"), iRef = col("reflection");
  if (iS < 0 || iA < 0 || iR < 0) return [];
  const out: StarStory[] = [];
  for (const row of rows.slice(2)) {
    const c = cells(row);
    const a = c[iA] ?? "";
    if (!a || /^[-—…]*$/.test(a)) continue;
    const title = (iStory >= 0 ? c[iStory] : "") || (iReq >= 0 ? c[iReq] : "") || `Story ${out.length + 1}`;
    out.push({ theme: iReq >= 0 ? c[iReq] ?? "" : "", title: title.replace(/\*\*/g, ""), s: c[iS] ?? "", t: iT >= 0 ? c[iT] ?? "" : "", a, r: c[iR] ?? "", reflection: iRef >= 0 ? c[iRef] ?? "" : "", bestFor: iReq >= 0 ? c[iReq] ?? "" : "" });
  }
  return out;
}

/** One story in the story bank's block format (lib/compass/sections.ts → story-bank). */
export function storyBlock(s: StarStory): string {
  return [`[${s.theme || "Story"}] ${s.title}`, `S: ${s.s}`, `T: ${s.t}`, `A: ${s.a}`, `R: ${s.r}`, `Reflection: ${s.reflection}`, `Best for: ${s.bestFor}`].join("\n");
}
const normTitle = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Append the stories whose title the bank doesn't carry yet; returns the new text and how many went in. */
export function appendStories(bank: string, stories: StarStory[]): { text: string; added: number } {
  const have = new Set(bank.split("\n").map((l) => l.match(/^\[[^\]]*\]\s*(.+)$/)?.[1]).filter((x): x is string => !!x).map(normTitle));
  const fresh = stories.filter((s) => !have.has(normTitle(s.title)));
  const text = [bank.replace(/\s+$/, ""), ...fresh.map(storyBlock)].filter(Boolean).join("\n\n");
  return { text, added: fresh.length };
}

// ---- Prior-contact FYI (career-ops' company-history: your own history with this employer, never a legitimacy signal) ----

export const normCompany = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Lines for the evaluation's Block G prior-contact note, from the member's own tracker. */
export function priorContactLines(apps: Pick<Application, "id" | "company" | "state" | "appliedAt" | "stateAt">[], company: string, today: string, exceptId?: string): string[] {
  const key = normCompany(company);
  if (!key) return [];
  const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
  const out: string[] = [];
  for (const a of apps) {
    if (a.id === exceptId || normCompany(a.company) !== key || !a.appliedAt) continue;
    if (a.state === "applied") out.push(`silent-on-you: applied ${a.appliedAt}, no response in ${days(a.appliedAt, today)} days`);
    else if (["responded", "assessment", "interview", "offer", "hired", "rejected"].includes(a.state)) out.push(`responded-before: applied ${a.appliedAt}, they answered (${a.state} on ${a.stateAt})`);
  }
  return out;
}
