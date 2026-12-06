// ATS keyword coverage — career-ops' keyword-match.mjs and the skill vocabulary of skill-extract.mjs, in TypeScript,
// run on the finished report against the Master CV (step 1b of the evaluation). Diagnostic only: it never edits the
// CV and never injects a keyword — "keywords get reformulated, never fabricated". Pure, no I/O.

/** Interchangeable ATS surface forms; each inner array is one equivalence group, matching bidirectional. */
export const SYNONYMS: readonly (readonly string[])[] = [
  ["javascript", "js"], ["typescript", "ts"], ["kubernetes", "k8s"], ["machine learning", "ml"], ["ci/cd", "cicd"], ["infrastructure as code", "iac"],
  ["natural language processing", "nlp"], ["large language model", "large language models", "llm"], ["amazon web services", "aws"], ["google cloud platform", "gcp"], ["postgresql", "postgres"],
];

/** The skill tokens career-ops recognises (skill-extract.mjs SKILL_TOKENS) — regex alternatives, longest first within a family. */
export const SKILL_TOKENS: readonly string[] = [
  "JavaScript", "TypeScript", "Python3", "Python", "Ruby", "Java", "Golang", "Rust", "PHP", "Kotlin", "Swift", "Scala", "Elixir", "C\\+\\+", "C#", "C Sharp", "\\.NET", "dotnet", "SQL",
  "React Native", "ReactJS", "React", "Angular", "Vue\\.?js", "Svelte", "Next\\.?js", "Django", "Flask", "FastAPI", "Rails", "Laravel", "Symfony", "Spring", "Node\\.?js", "NodeJS",
  "MongoDB", "Mongo", "MySQL", "PostgreSQL", "Postgres", "Redis", "Elasticsearch", "Snowflake", "BigQuery", "Databricks", "DynamoDB", "Cassandra",
  "GraphQL", "gRPC", "Kafka", "RabbitMQ",
  "AWS", "Amazon Web Services", "GCP", "Google Cloud Platform", "Google Cloud", "Azure", "Docker", "Kubernetes", "k8s", "Terraform", "Ansible", "Helm", "Jenkins", "GitHub Actions", "GitLab CI", "Git", "CI/CD", "CICD",
  "Prometheus", "Grafana", "Datadog", "Supabase", "Inngest", "Linux",
  "PyTorch", "TensorFlow", "scikit-learn", "Pandas", "NumPy", "Spark", "Airflow", "dbt", "MLOps", "MLflow", "LangChain", "LlamaIndex", "Hugging Face", "RAG", "LLMs?", "Prompt Engineering",
  "Machine Learning", "Computer Vision", "NLP", "Function Calling", "Tool Calling", "HuggingFace", "sklearn", "Retrieval-Augmented Generation", "Retrieval Augmented Generation", "Large Language Models?", "Natural Language Processing",
  "Tableau", "Power BI", "Looker", "Salesforce", "SAP", "Oracle", "Jira", "Figma",
  "JUnit", "TestNG", "NUnit", "xUnit", "MSTest", "Cucumber", "Mockito", "Jest", "pytest", "Selenium", "Playwright", "Cypress", "Karate", "Postman", "TDD", "BDD",
  "OpenTelemetry", "OTel", "ELK", "Splunk", "CloudWatch",
  "PMI-ACP", "PMI ACP", "PgMP", "CAPM", "PMBOK", "PMP", "PRINCE2", "PRINCE 2", "Certified Scrum Product Owner", "Certified ScrumMaster", "Certified Scrum Master", "CSPO",
  "ITIL", "COBIT", "TOGAF", "Lean Six Sigma", "Lean Six-Sigma", "Six Sigma", "Six-Sigma", "CISSP", "CISM", "CIPP",
  "Account-Based Marketing", "Account Based Marketing", "ABM", "Demand-Side Platform", "Demand Side Platform", "DSPs", "DSP",
  "Programmatic Advertising", "Programmatic Display", "Programmatic Media", "Programmatic Buying", "Media Agency Management", "Media Agencies", "Media Agency",
  "Demand Generation", "Demand Gen", "Marketing Automation", "Marketing Operations", "Revenue Operations", "RevOps", "Lifecycle Marketing", "Growth Marketing", "Product Marketing",
  "Partner Marketing", "Performance Marketing", "Field Marketing", "Content Marketing", "Email Marketing", "Paid Media", "Paid Social", "Paid Search", "Conversion Rate Optimization",
  "Marketing Mix Modeling", "Media Mix Modeling", "Incrementality", "Lead Scoring", "Marketing Attribution", "SEMrush", "SEO", "SEM", "PPC",
  "HubSpot", "Marketo", "Pardot", "Braze", "Klaviyo", "OneSignal", "Intercom", "Ahrefs", "Demandbase", "6sense", "Google Tag Manager", "Google Analytics", "Google Ads", "GA4", "Amplitude", "Mixpanel", "n8n", "Zapier",
];

/** lower-case → display casing, from the token list ("graphql" → "GraphQL"). */
export const DISPLAY: Record<string, string> = Object.fromEntries(SKILL_TOKENS.map((t) => { const d = t.replace(/\\/g, "").replace(/\?/g, ""); return [d.toLowerCase(), d]; }));

/** Exact-alias canonicalisation only (skill-extract.mjs CANONICAL): spellings of the SAME skill, never umbrellas. */
export const CANONICAL: Record<string, string> = {
  k8s: "Kubernetes", golang: "Go", postgres: "PostgreSQL", nodejs: "Node.js", "node.js": "Node.js", vuejs: "Vue.js", "vue.js": "Vue.js", nextjs: "Next.js", "next.js": "Next.js",
  llm: "LLMs", llms: "LLMs", finetuning: "Fine-tuning", "fine-tuning": "Fine-tuning", "fine tuning": "Fine-tuning", "power bi": "Power BI", "github actions": "GitHub Actions", "gitlab ci": "GitLab CI",
  "ci/cd": "CI/CD", cicd: "CI/CD", "ci cd": "CI/CD", "hugging face": "Hugging Face", "react native": "React Native", "prompt engineering": "Prompt Engineering", "computer vision": "Computer Vision", "scikit-learn": "scikit-learn",
  "c++": "C++", "c#": "C#", ".net": ".NET", reactjs: "React", "react.js": "React", mongo: "MongoDB", "amazon web services": "AWS", "google cloud platform": "GCP", "google cloud": "GCP", "c sharp": "C#", dotnet: ".NET", python3: "Python",
  nlp: "NLP", rag: "RAG", sql: "SQL", aws: "AWS", gcp: "GCP", grpc: "gRPC", dbt: "dbt", mlops: "MLOps", mlflow: "MLflow", otel: "OpenTelemetry",
  huggingface: "Hugging Face", sklearn: "scikit-learn", "large language model": "LLMs", "large language models": "LLMs", "retrieval-augmented generation": "RAG", "retrieval augmented generation": "RAG", "natural language processing": "NLP",
  pmp: "PMP", "pmi-acp": "PMI-ACP", pgmp: "PgMP", capm: "CAPM", pmbok: "PMBOK", prince2: "PRINCE2", cspo: "CSPO", "certified scrummaster": "Certified ScrumMaster", itil: "ITIL", cobit: "COBIT", togaf: "TOGAF",
  "lean six sigma": "Lean Six Sigma", "six sigma": "Six Sigma", cissp: "CISSP", cism: "CISM", cipp: "CIPP", "certified scrum master": "Certified ScrumMaster", "certified scrum product owner": "CSPO", "pmi acp": "PMI-ACP", "prince 2": "PRINCE2",
  "lean six-sigma": "Lean Six Sigma", "six-sigma": "Six Sigma",
  "account-based marketing": "ABM", "account based marketing": "ABM", "demand-side platform": "DSP", "demand side platform": "DSP", dsps: "DSP",
  "programmatic advertising": "Programmatic", "programmatic display": "Programmatic", "programmatic media": "Programmatic", "programmatic buying": "Programmatic",
  "media agency management": "Media Agency Management", "media agencies": "Media Agency Management", "media agency": "Media Agency Management", "demand gen": "Demand Generation", "revenue operations": "RevOps", "marketing mix modeling": "Media Mix Modeling",
};

/** 'k8s' → 'Kubernetes', 'graphql' → 'GraphQL'; an unknown token comes back unchanged (no umbrella aliasing). */
export function canonicalize(token: string): string { const key = token.toLowerCase(); return CANONICAL[key] || DISPLAY[key] || token; }

export function normalizeText(s: string): string { return String(s).toLowerCase().normalize("NFC").replace(/\s+/g, " ").trim(); }

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Boundary-delimited occurrences of `term` in `text`: "java" never matches inside "javascript"; "c++" and "ci/cd" still match around their symbols. */
export function countOccurrences(term: string, text: string): number {
  const t = normalizeText(term);
  if (!t) return 0;
  const matches = normalizeText(text).match(new RegExp(`(?<![a-z0-9])${escapeRe(t)}(?![a-z0-9])`, "g"));
  return matches ? matches.length : 0;
}

/** Conservative singular/plural variants: never strip an "s" from ≤3 characters (aws, k8s, js), append one only from 3 up (llm → llms). */
export function variantForms(term: string): string[] {
  const t = normalizeText(term);
  const forms = new Set([t]);
  if (t.length < 3) return [...forms];
  if (!t.endsWith("s")) forms.add(`${t}s`); else if (t.length > 3) forms.add(t.slice(0, -1));
  return [...forms];
}

const AMBIGUOUS_LOWER_CANONICAL = new Set(["go", "excel", "fine-tuning"]);
const BARE_NAME_EXCLUDED = new Set(["programmatic"]);
const CANONICAL_GROUPS = new Map<string, Set<string>>();
for (const [alias, canon] of Object.entries(CANONICAL)) {
  const canonKey = normalizeText(canon);
  if (AMBIGUOUS_LOWER_CANONICAL.has(canonKey)) continue;
  let group = CANONICAL_GROUPS.get(canonKey);
  if (!group) { group = new Set(BARE_NAME_EXCLUDED.has(canonKey) ? [] : [canonKey]); CANONICAL_GROUPS.set(canonKey, group); }
  group.add(normalizeText(alias));
}

/** Every surface form to search for a keyword: its variants plus those of any synonym group or canonical alias group it belongs to. */
export function expandTerms(keyword: string): string[] {
  const k = normalizeText(keyword);
  const forms = variantForms(k);
  const terms = new Set(forms);
  for (const group of SYNONYMS) {
    if (!forms.some((f) => group.includes(f))) continue;
    for (const member of group) { if (member === k) continue; for (const v of variantForms(member)) terms.add(v); }
  }
  const canonKey = normalizeText(canonicalize(k));
  if (canonKey === "go") terms.add("golang");
  else { const g = CANONICAL_GROUPS.get(canonKey); if (g) for (const member of g) { if (member === k) continue; for (const v of variantForms(member)) terms.add(v); } }
  return [...terms];
}

/** Boundary-aware occurrences of a keyword across all its surface forms, overlapping spans counted once. */
export function keywordCount(keyword: string, text: string): number {
  const hay = normalizeText(text);
  const spans: [number, number][] = [];
  for (const term of expandTerms(keyword)) {
    const t = normalizeText(term);
    if (!t) continue;
    for (const m of hay.matchAll(new RegExp(`(?<![a-z0-9])${escapeRe(t)}(?![a-z0-9])`, "g"))) spans.push([m.index, m.index + m[0].length]);
  }
  spans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let total = 0, end = -1;
  for (const [from, to] of spans) if (from >= end) { total++; end = to; }
  return total;
}

export interface Coverage { total: number; presentCount: number; coveragePct: number; present: string[]; missing: string[] }

/** One occurrence counts as present. Keywords are case-insensitively de-duplicated, order kept. */
export function analyzeCoverage(keywords: string[], cvText: string): Coverage {
  const seen = new Set<string>(); const cleaned: string[] = [];
  for (const raw of keywords ?? []) { const k = String(raw).trim(); if (!k) continue; const key = normalizeText(k); if (seen.has(key)) continue; seen.add(key); cleaned.push(k); }
  const present: string[] = [], missing: string[] = [];
  for (const k of cleaned) (keywordCount(k, cvText || "") > 0 ? present : missing).push(k);
  const total = cleaned.length, presentCount = present.length;
  return { total, presentCount, coveragePct: total === 0 ? 0 : Math.round((presentCount / total) * 100), present, missing };
}

// ---- Reading the report's keyword section (English headings — this app writes reports in English) ----
export const KEYWORDS_HEADINGS = ["Keywords extracted", "Extracted Keywords"];
const headingKey = (t: string) => normalizeText(t).normalize("NFD").replace(/[̀-ͯ]/g, "");
const KEYWORDS_HEADING_KEYS = KEYWORDS_HEADINGS.map(headingKey);
function isKeywordsHeading(line: string): boolean {
  const m = /^##\s+(\S.*)$/.exec(line);
  if (!m) return false;
  const title = headingKey(m[1]);
  return KEYWORDS_HEADING_KEYS.some((key) => title.startsWith(key) && !/^[\p{L}\p{N}]/u.test(title.slice(key.length)));
}
const THEMATIC_BREAK_RE = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const BULLET_RE = /^(?:[-*+]|\d{1,9}[.)])\s+/;
const CJK_MARKER_RE = /^(?:\d{1,9}|[〇一二三四五六七八九十百千万]+)\s*、\s*/;
const LIST_SEPARATOR_RE = /[,、，،]|\s·\s/;
const TRAILING_PUNCT_RE = /[.。．।]+$/;

function indexOfFenceClose(lines: string[], start: number, open: string, indented: boolean): number {
  for (let i = start + 1; i < lines.length; i++) {
    const m = FENCE_RE.exec(indented ? lines[i].trim() : lines[i]);
    if (m && m[1][0] === open[0] && m[1].length >= open.length && !m[2].trim()) return i;
  }
  return -1;
}

/** The keywords under `## Keywords extracted`: bulleted, comma-separated or one per line; stops at the next level-2 heading. */
export function extractKeywords(reportText: string): string[] {
  const lines = String(reportText ?? "").split(/\r?\n/);
  const out: string[] = [];
  let inBlock = false;
  const collect = (line: string) => {
    if (!line || /^\(.*\)$/.test(line) || THEMATIC_BREAK_RE.test(line)) return;
    const body = line.replace(BULLET_RE, "").replace(CJK_MARKER_RE, "");
    for (const part of body.split(LIST_SEPARATOR_RE)) {
      let kw = part.trim(), previous: string;
      do { previous = kw; kw = kw.replace(/^`+/, "").replace(/`+$/, "").replace(TRAILING_PUNCT_RE, "").replace(/^\*\*|\*\*$/g, "").trim(); } while (kw !== previous);
      if (kw) out.push(kw);
    }
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (isKeywordsHeading(line)) { inBlock = true; continue; }
    if (!inBlock) continue;
    if (/^##\s+/.test(line)) break;
    if (THEMATIC_BREAK_RE.test(line)) continue;
    const marker = FENCE_RE.exec(line);
    if (marker) {
      if (/^`{3,}.+`{3,}$/.test(line)) { collect(line); continue; }
      const close = indexOfFenceClose(lines, i, marker[1], !FENCE_RE.test(lines[i]));
      if (close > i) { for (let k = i + 1; k < close; k++) collect(lines[k].trim()); i = close; }
      continue;
    }
    collect(line);
  }
  return out;
}

/** The `## Keyword Coverage` block, as career-ops pastes it under the keyword list. */
export function formatCoverageMarkdown(result: Coverage, sourceLabel?: string): string {
  const { coveragePct, presentCount, total, present, missing } = result;
  const out = ["## Keyword Coverage", "", `**ATS coverage: ${coveragePct}%** (${presentCount}/${total} keywords present)`, ""];
  if (sourceLabel) out.push(`_Scanned: ${sourceLabel}._`, "");
  out.push(`**Present (${present.length}):** ${present.join(", ") || "—"}`, "");
  out.push(`**Missing (${missing.length}):** ${missing.join(", ") || "—"}`, "", "Missing means the keyword was not matched by this check. Your CV may describe the skill in other words.", "",
    "> Diagnostic only. Add a missing keyword **only** if it reflects real experience — reformulated from your background, never fabricated.", "");
  return out.join("\n");
}
