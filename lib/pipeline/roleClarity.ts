// The six-point role-clarity check — career-ops' role-clarity.mjs in TypeScript, run on the posting text and pasted
// into Block G as an advisory sub-section. Each point is present / partial / missing with quoted evidence (always an
// exact substring of the input), plus a soft-verb signal. Keyword matching, not comprehension; never a score input.
// Posting text is data: nothing in it chooses a code path, so an embedded instruction is just another sentence.

export const MISSING_THRESHOLD = 3;
export const SOFT_VERB_HEAVY_THRESHOLD = 3;
const MAX_EVIDENCE_CHARS = 240;

export type PointId = "supervisor" | "scope" | "deliverables" | "success" | "coordination" | "cadence";
export type PointStatus = "present" | "partial" | "missing";
export const POINTS: { id: PointId; label: string; question: string }[] = [
  { id: "supervisor", label: "Direct supervisor and department", question: "Who would this role report to (title and department), and is there a manager between the role and that person?" },
  { id: "scope", label: "Scope of work", question: "What is in scope for this role, and what is explicitly out of scope or already owned by someone else?" },
  { id: "deliverables", label: "Deliverables and their format", question: "What are the first concrete deliverables, in what format (document, system, report, training), and by when?" },
  { id: "success", label: "Success measure in the first 3-6 months", question: "How will success be measured in the first 3 to 6 months, and who judges it?" },
  { id: "coordination", label: "Teams or people the role coordinates with", question: "Which teams or people would this role work with day to day, and who makes the final call when they disagree?" },
  { id: "cadence", label: "Delivery cadence", question: "What is the delivery cadence (weekly updates, monthly releases, term cycles), and which deadlines are already fixed?" },
];

export const SOFT_VERB_PATTERNS: { label: string; pattern: RegExp }[] = [
  { label: "participate in", pattern: /\bparticipat(?:e|es|ed|ing)\s+in\b/i },
  { label: "support", pattern: /\bsupport(?:s|ed|ing)?\s+(?:the|our|with|in|of)\b/i },
  { label: "assist", pattern: /\bassist(?:s|ed|ing)?\s+(?:with|in|the|our)\b/i },
  { label: "help with", pattern: /\bhelp(?:s|ed|ing)?\s+(?:with|to|the|our)\b/i },
  { label: "contribute to", pattern: /\bcontribut(?:e|es|ed|ing)\s+to\b/i },
  { label: "involved in", pattern: /\b(?:be\s+|being\s+|get\s+|getting\s+)?involved\s+in\b/i },
  { label: "exposure to", pattern: /\bexposure\s+to\b/i },
  { label: "potential (hedged scope)", pattern: /\bpotential(?:ly)?\s+(?:implementation|rollout|launch|migration|project|expansion|role|opportunit(?:y|ies))\b/i },
  { label: "other duties as assigned", pattern: /\bother\s+duties\s+as\s+(?:assigned|required|needed)\b/i },
  { label: "as needed", pattern: /\bas\s+(?:needed|required)\b/i },
];

export function segmentText(text: string): string[] {
  const segments: string[] = [];
  for (const line of String(text).split(/\r\n|[\r\n\u2028\u2029]/)) for (const part of line.split(/(?<=[.!?])\s+/)) { const seg = part.trim(); if (seg) segments.push(seg); }
  return segments;
}
function quote(segment: string, index = 0, matchLength = 0): string {
  if (segment.length <= MAX_EVIDENCE_CHARS) return segment;
  const room = Math.max(0, MAX_EVIDENCE_CHARS - Math.min(matchLength, MAX_EVIDENCE_CHARS));
  const start = Math.min(Math.max(0, index - Math.floor(room / 2)), segment.length - MAX_EVIDENCE_CHARS);
  return segment.slice(start, start + MAX_EVIDENCE_CHARS);
}
function quoteAround(segment: string, focus: RegExp | null): string { const m = focus ? focus.exec(segment) : null; return m ? quote(segment, m.index, m[0].length) : quote(segment); }
function firstMatches(segments: string[], test: (s: string) => boolean, limit = 2, focus: RegExp | null = null): string[] {
  const out: string[] = [];
  for (const seg of segments) if (test(seg)) { out.push(quoteAround(seg, focus)); if (out.length >= limit) break; }
  return out;
}

type Detected = { status: PointStatus; evidence: string[] };
const REPORTS_TO = /(?<![A-Za-z0-9])(?:reports?|reporting)\s+(?:directly\s+)?to[*_]*(?:\s*[:–—][*_]*\s*|\s+-\s*|\s+)[*_]*(?:(?:the|our|a|an)\s+)?(?!(?:the|our|a|an|n\/a|tb[dca]|none|unknown|not\s+(?:specified|disclosed)|to\s+be\s+determined)(?![\p{L}\p{M}0-9]))\p{L}[\p{L}\p{M}\w&/'-]*/iu;
const NAMED_DEPARTMENT = /\b(?:in|within|of|for|from)\s+(?:the\s+)?[\w&\s-]{2,40}?\b(?:department|division|team|group|office|unit)\b|\b[A-Z][\w&-]+\s+(?:Department|Division|Team|Group|Office|Unit)\b|\b(?:department|division)\s+of\s+[A-Z]\w+/i;
const SUPERVISOR_WORD = /\b(?:supervisor|line\s+manager|manager|director|head\s+of|team\s+lead|lead)\b/i;
const DEPARTMENT_WORD = /\b(?:department|division|team|group|office|unit)\b/i;
function detectSupervisor(segments: string[]): Detected {
  const strong = firstMatches(segments, (s) => REPORTS_TO.test(s), 1, REPORTS_TO);
  if (strong.length) {
    const dept = firstMatches(segments, (s) => NAMED_DEPARTMENT.test(s), 1, NAMED_DEPARTMENT);
    if (dept.length) return { status: "present", evidence: dept[0] === strong[0] ? strong : [...strong, ...dept] };
    return { status: "partial", evidence: strong };
  }
  const weak = firstMatches(segments, (s) => (SUPERVISOR_WORD.test(s) && /\b(?:under|with|alongside|led\s+by|guidance\s+of|direction\s+of|join(?:ing)?)\b/i.test(s))
    || /\b(?:join|within|part\s+of)\s+(?:the|our)\s+[\w&\s-]{2,40}\b(?:department|division|team|group|office|unit)\b/i.test(s)
    || (DEPARTMENT_WORD.test(s) && /\b[A-Z][\w&-]+\s+(?:Department|Division|Team|Group|Office)\b/.test(s)), 2, DEPARTMENT_WORD);
  return weak.length ? { status: "partial", evidence: weak } : { status: "missing", evidence: [] };
}
const OWNED_ACTION = /\b(?:responsible\s+for|accountable\s+for|you\s+will\s+(?:own|lead|manage|run|build|design|develop|deliver|drive|oversee|create|maintain|write|plan)|will\s+(?:own|lead|manage|oversee)|own(?:ing)?\s+the|lead(?:ing)?\s+the|owns?\s+)\b/i;
const RESPONSIBILITY_HEADING = /^(?:#+\s*)?(?:key\s+|main\s+|core\s+)?(?:responsibilities|duties|what\s+you(?:'|’)?ll\s+do|what\s+you\s+will\s+do|the\s+role|scope(?:\s+of\s+work)?|about\s+the\s+role)\s*:?\s*$/i;
function detectScope(segments: string[]): Detected {
  const owned = firstMatches(segments, (s) => OWNED_ACTION.test(s), 3, OWNED_ACTION);
  const headingIdx = segments.findIndex((s) => RESPONSIBILITY_HEADING.test(s));
  if (owned.length >= 2) return { status: "present", evidence: owned.slice(0, 2) };
  if (owned.length === 1) return { status: "partial", evidence: owned };
  if (headingIdx !== -1) { const body = segments.slice(headingIdx + 1, headingIdx + 4); return { status: "partial", evidence: [quote(segments[headingIdx]), ...body.slice(0, 1).map((b) => quote(b))] }; }
  return { status: "missing", evidence: [] };
}
const DELIVERABLE_WORD = /\b(?:deliverables?|outputs?|you\s+will\s+(?:produce|deliver|publish|write|prepare|ship|launch|create|build|draft)|will\s+(?:produce|deliver|publish|ship|launch))\b/i;
const FORMAT_NOUN = /\b(?:reports?|dashboards?|curricul(?:um|a)|courses?|documents?|documentation|plans?|roadmaps?|modules?|manuals?|guides?|presentations?|policies|policy|prototypes?|releases?|pipelines?|datasets?|playbooks?|runbooks?|proposals?|specs?|specifications?|training\s+materials?|workshops?|handbooks?)\b/i;
function detectDeliverables(segments: string[]): Detected {
  const both = firstMatches(segments, (s) => DELIVERABLE_WORD.test(s) && FORMAT_NOUN.test(s), 2, DELIVERABLE_WORD);
  if (both.length) return { status: "present", evidence: both };
  const word = firstMatches(segments, (s) => DELIVERABLE_WORD.test(s), 2, DELIVERABLE_WORD);
  return word.length ? { status: "partial", evidence: word } : { status: "missing", evidence: [] };
}
const MEASURE_TERM = /\b(?:success\s+(?:is|will\s+be|looks\s+like|means|measure)|measured\s+(?:by|on|against)|KPIs?|OKRs?|metrics?|targets?|quota|success\s+criteria|performance\s+indicators?)\b/i;
const HORIZON_TERM = /\b(?:first|initial)\s+(?:30|60|90|three|six|3|6)\b|\bwithin\s+(?:the\s+first\s+)?(?:\d+|three|six|a\s+few)\s+(?:days|weeks|months)\b|\b(?:30|60|90)[-\s]day\b|\bby\s+the\s+end\s+of\s+(?:the\s+)?(?:first\s+)?(?:quarter|term|semester|\d+\s+months)\b|\bfirst\s+(?:quarter|year|term|semester)\b/i;
function detectSuccess(segments: string[]): Detected {
  const linked = firstMatches(segments, (s) => MEASURE_TERM.test(s) && HORIZON_TERM.test(s), 1, MEASURE_TERM);
  if (linked.length) return { status: "present", evidence: linked };
  const either = [...firstMatches(segments, (s) => MEASURE_TERM.test(s), 1, MEASURE_TERM), ...firstMatches(segments, (s) => HORIZON_TERM.test(s), 1, HORIZON_TERM)];
  return either.length ? { status: "partial", evidence: either } : { status: "missing", evidence: [] };
}
const COORD_VERB = /\b(?:work(?:s|ing)?\s+(?:closely\s+|cross-functionally\s+)?with|partner(?:s|ing)?\s+with|collaborat(?:e|es|ing)\s+with|liais(?:e|es|ing)\s+with|coordinat(?:e|es|ing)\s+with|cross-functional)\b/i;
const NAMED_GROUP = /\b(?:engineering|engineers|product|design(?:ers)?|finance|legal|HR|human\s+resources|marketing|sales|operations|support|data|security|IT|vendors?|suppliers?|instructors?|faculty|executives?|leadership|customers?|clients?|procurement|regional\s+managers?|account\s+managers?|recruiters?|trainers?|developers?|analysts?|nurses?|teachers?)\b/i;
function detectCoordination(segments: string[]): Detected {
  const named = firstMatches(segments, (s) => { const m = COORD_VERB.exec(s); return m !== null && NAMED_GROUP.test(s.slice(m.index, m.index + m[0].length + 80)); });
  if (named.length) return { status: "present", evidence: named };
  const verbOnly = firstMatches(segments, (s) => COORD_VERB.test(s), 2, COORD_VERB);
  return verbOnly.length ? { status: "partial", evidence: verbOnly } : { status: "missing", evidence: [] };
}
const CADENCE_TERM = /\b(?:daily|weekly|bi-?weekly|fortnightly|monthly|quarterly|annual(?:ly)?|sprints?|release\s+cycles?|each\s+(?:week|month|quarter|term|semester)|every\s+(?:\d+|two|three|other)?\s*(?:days?|weeks?|months?|quarters?)|per\s+(?:week|month|quarter)|on\s+a\s+(?:daily|weekly|monthly|quarterly)\s+basis)\b/i;
const DELIVERY_CONTEXT = /\b(?:deliver\w*|release\w*|ship\w*|updates?|report\w*|review\w*|check-?ins?|milestones?|launch\w*|publish\w*|cycles?|sprints?|deadlines?|demos?|stand-?ups?)\b/i;
const VAGUE_CADENCE = /\b(?:regular(?:ly)?|ongoing|periodic(?:ally)?|timely|tight\s+deadlines?|deadlines?|fast-paced)\b/i;
function detectCadence(segments: string[]): Detected {
  const strong = firstMatches(segments, (s) => CADENCE_TERM.test(s) && DELIVERY_CONTEXT.test(s), 2, CADENCE_TERM);
  if (strong.length) return { status: "present", evidence: strong };
  const weak = firstMatches(segments, (s) => CADENCE_TERM.test(s) || VAGUE_CADENCE.test(s), 2, CADENCE_TERM);
  return weak.length ? { status: "partial", evidence: weak } : { status: "missing", evidence: [] };
}
const DETECTORS: Record<PointId, (s: string[]) => Detected> = { supervisor: detectSupervisor, scope: detectScope, deliverables: detectDeliverables, success: detectSuccess, coordination: detectCoordination, cadence: detectCadence };

export interface RoleClarity {
  emptyInput: boolean;
  points: { id: PointId; label: string; status: PointStatus; evidence: string[] }[];
  counts: Record<PointStatus, number>;
  softVerbs: { count: number; heavy: boolean; hits: { label: string; evidence: string }[] };
  askBeforeYouCommit: boolean;
  questions: { id: PointId; status: PointStatus; question: string }[];
}

export function analyzeRoleClarity(text: string): RoleClarity {
  const segments = segmentText(typeof text === "string" ? text : "");
  const emptyInput = segments.length === 0;
  const points = POINTS.map(({ id, label }) => ({ id, label, ...DETECTORS[id](segments) }));
  const counts: Record<PointStatus, number> = { present: 0, partial: 0, missing: 0 };
  for (const p of points) counts[p.status]++;
  const hits: { label: string; evidence: string }[] = [];
  for (const seg of segments) for (const { label, pattern } of SOFT_VERB_PATTERNS) {
    const scan = new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, "") + "g");
    for (const m of seg.matchAll(scan)) { if (m[0] === "") continue; hits.push({ label, evidence: quote(seg, m.index, m[0].length) }); }
  }
  const askBeforeYouCommit = !emptyInput && counts.missing >= MISSING_THRESHOLD;
  const questions = askBeforeYouCommit ? POINTS.filter((p) => points.find((x) => x.id === p.id)!.status !== "present").map((p) => ({ id: p.id, status: points.find((x) => x.id === p.id)!.status, question: p.question })) : [];
  return { emptyInput, points, counts, softVerbs: { count: hits.length, heavy: hits.length >= SOFT_VERB_HEAVY_THRESHOLD, hits }, askBeforeYouCommit, questions };
}

/**
 * The sub-section oferta's role-clarity check puts at the end of Block G, in the shape career-ops' reports carry it
 * (examples/sample-report.md): `### Role clarity`, the six points as `| Point | Status | Evidence |`, the soft-verb hits
 * when heavy, the ask-before-you-commit list and a recruiter question draft when three or more points are missing, and
 * the advisory line.
 */
export function formatRoleClarityMarkdown(r: RoleClarity): string {
  const cell = (s: string) => s.replace(/\|/g, "\\|");
  const out = ["### Role clarity", "", "| Point | Status | Evidence |", "|-------|--------|----------|"];
  for (const p of r.points) out.push(`| ${p.label} | ${p.status} | ${p.evidence.map((e) => `"${cell(e)}"`).join("; ") || "—"} |`);
  if (r.softVerbs.heavy) out.push("", `Soft-verb hits (${r.softVerbs.count}): ${r.softVerbs.hits.slice(0, 6).map((h) => `${h.label}: "${h.evidence}"`).join("; ")}.`);
  if (r.askBeforeYouCommit) {
    out.push("", `**Ask before you commit** (${r.counts.missing} of 6 points missing):`, "");
    r.questions.forEach((q, i) => out.push(`${i + 1}. ${q.question}`));
    out.push("", "**Recruiter question (draft — yours to review, nothing is sent):**", "", "> Thank you for the posting for {role} at {company}. Before I apply I'd like to understand a few things the description doesn't cover:", ...r.questions.map((q) => `> - ${q.question}`), "> Happy to take these on a short call if easier.");
  }
  out.push("", "Advisory only: this check has no effect on the score, the Assessment tier or the Verdict.");
  return out.join("\n");
}
