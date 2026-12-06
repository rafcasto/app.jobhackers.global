#!/usr/bin/env node
// Vendors career-ops' evaluation text (career-ops-hq/career-ops) into lib/modes/careerops/upstream.generated.ts, verbatim
// at a pinned commit. The `evaluate` mode runs that text as its instructions — the way career-ops' own hosted app tells the
// agent to "read modes/oferta.md and follow it EXACTLY" — instead of a paraphrase that drifts.
//
//   node scripts/sync-careerops.mjs --from /path/to/career-ops      # a local checkout
//   node scripts/sync-careerops.mjs --clone [ref]                   # shallow-clone the repo (default ref: main)
//
// What is taken, and what is cut: see TAKE below. Only the parts a hosted run cannot do are cut (scripts, Playwright,
// report numbers, tracker TSVs, PDFs). Every cut names its heading and fails loudly when upstream renamed it — so a
// re-sync surfaces drift instead of silently shipping a prompt with a dead instruction in it.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = "https://github.com/career-ops-hq/career-ops.git";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "lib", "modes", "careerops", "upstream.generated.ts");

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i === -1 ? null : args[i + 1] ?? ""; };
const fromDir = flag("--from");
const cloneRef = args.includes("--clone") ? flag("--clone") || "main" : null;
if (!fromDir && !cloneRef) { console.error("usage: sync-careerops.mjs --from <career-ops checkout> | --clone [ref]"); process.exit(2); }

let root = fromDir, tmp = null;
if (cloneRef) {
  tmp = mkdtempSync(path.join(tmpdir(), "career-ops-"));
  execFileSync("git", ["clone", "--depth", "1", "--branch", cloneRef, REPO, tmp], { stdio: "inherit" });
  root = tmp;
}
const git = (...a) => execFileSync("git", ["-C", root, ...a], { encoding: "utf8" }).trim();
const sha = git("rev-parse", "HEAD");
const date = git("log", "-1", "--format=%cs");
const read = (rel) => readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");

// ---- Fence-aware section slicing: a `## ` inside a ```markdown block is report-template text, not a heading. ----
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
function headings(text) {
  const out = [];
  let fence = null, offset = 0;
  for (const line of text.split("\n")) {
    const m = line.match(FENCE);
    if (fence) { if (m && m[1][0] === fence[0] && m[1].length >= fence.length && !line.slice(m[0].length).trim()) fence = null; }
    else if (m) fence = m[1];
    else { const h = line.match(/^(#{1,6})[ \t]+(.+?)[ \t]*$/); if (h) out.push({ level: h[1].length, title: h[2], start: offset }); }
    offset += line.length + 1;
  }
  return out;
}
/** The text of `title` (exact) from its heading to the next heading of the same or a higher level. */
function section(text, title) {
  const hs = headings(text);
  const i = hs.findIndex((h) => h.title === title);
  if (i === -1) throw new Error(`heading not found: "${title}"`);
  const next = hs.slice(i + 1).find((h) => h.level <= hs[i].level);
  return { start: hs[i].start, end: next ? next.start : text.length };
}
function dropSection(text, title) { const { start, end } = section(text, title); return text.slice(0, start) + text.slice(end); }
function sliceBetween(text, fromTitle, toTitle) { const a = section(text, fromTitle), b = section(text, toTitle); if (b.start < a.start) throw new Error(`"${toTitle}" precedes "${fromTitle}"`); return text.slice(a.start, b.start); }
function dropParagraph(text, opener, closer) {
  const a = text.indexOf(opener);
  if (a === -1) throw new Error(`paragraph not found: ${opener}`);
  const b = text.indexOf(closer, a);
  if (b === -1) throw new Error(`paragraph end not found after: ${opener}`);
  return text.slice(0, a) + text.slice(b + closer.length).replace(/^\n+/, "\n");
}

// ---- TAKE: what goes into the prompt, and the cuts. ----
const TAKE = {
  // modes/oferta.md — the whole mode, minus what only a shell can do. The gates, Step 0, Blocks A–H, Verdict, Risk Summary,
  // Cover Letter Draft, the Report format, the Decision line, the Machine Summary and JD-archival rules all stay verbatim.
  oferta: (t) => {
    for (const h of ["Liveness gate (URL inputs)", "Local public facts reuse (#1025)", "GitHub evidence freshness"]) t = dropSection(t, h);   // Playwright / cache / gh — the app's message carries the liveness verdict
    for (const h of ["Role-clarity check (advisory, non-scoring)", "1b. Embed ATS keyword coverage"]) t = dropSection(t, h);                 // appended by lib/pipeline/evaluation.ts after the model
    for (const h of ["2. Record in tracker", "3. Salary observations (desired ask only)"]) t = dropSection(t, h);                            // the tracker row is the Machine Summary; the community ask rides in §3
    t = dropParagraph(t, "**Command arguments (#5853):**", "' {json-file}\n```\n");                                                       // the archive-posting shell wrapper
    return t.replace(/\n{3,}/g, "\n\n").trim();
  },
  // modes/_shared.md — the Scoring System through Archetype Detection (the dimensions, bands, evidence confidence, culture
  // rule, Block G tiers, company type and comp reliability, the default archetype table).
  shared: (t) => sliceBetween(t, "Scoring System", "Global Rules").trim(),
  // batch/batch-prompt.md — the Machine Summary schema, the source of truth oferta.md points at.
  machineSummary: (t) => sliceBetween(t, "Machine Summary", "Local job-facts cache (#1025)").trim(),
  // The one conditional Block G signal that runs from JD text alone (the rest need the jurisdiction YAML tables).
  signal16: (t) => t.trim(),
  // examples/sample-report.md — one finished report, byte for byte: the exemplar the model matches for shape and register.
  sampleReport: (t) => t.trim(),
  // templates/cv-template.html — the base CV template, byte for byte; its sections/*.html partials ride along below.
  cvTemplate: (t) => t,
  // modes/pdf.md — the content rules the tailoring follows (ATS rules, recruiter gates, design, section order, keyword
  // injection) and the JSON Input Schema the model emits; the shell steps around them are the app's.
  pdfRules: (t) => sliceBetween(t, "ATS Rules (clean parsing)", "Template HTML").trim(),
  pdfSchema: (t) => sliceBetween(t, "JSON Input Schema", "Profile photo (opt-in, market-specific)").trim(),
};

const files = {
  oferta: "modes/oferta.md",
  shared: "modes/_shared.md",
  machineSummary: "batch/batch-prompt.md",
  signal16: "modes/oferta-signals/16-fixed-term-contract-disclosure.md",
  sampleReport: "examples/sample-report.md",
  cvTemplate: "templates/cv-template.html",
  pdfRules: "modes/pdf.md",
  pdfSchema: "modes/pdf.md",
};
// The section partials build-cv-html.mjs fills for the base template (lib/template-manifest.mjs → PARTIAL_SECTIONS).
const PARTIAL_SECTIONS = ["competencies", "experience", "projects", "education", "certifications", "awards", "skills"];
const out = {};
for (const [key, rel] of Object.entries(files)) {
  try { out[key] = TAKE[key](read(rel)); }
  catch (e) { console.error(`${rel}: ${e.message}`); process.exit(1); }
}

// Sanity: the headings the prompt must still carry, and the ones it must not.
const must = ["## Blacklist gate", "## Dealbreaker gate", "## Agency confirmation gate", "## Bounded Research Budget", "## Step 0 — Archetype Detection", "## Block A — Role Summary", "## Block B — Match with CV", "## Block G — Posting Legitimacy", "## Verdict (lead)", "## Risk Summary (after Block G)", "## Cover Letter Draft (auto-generated after Block G)", "**Report format:**", "**Decision line (required):**", "**Machine Summary (required):**", "**JD archival (required, #2789):**"];
const mustNot = ["## Liveness gate", "### Role-clarity check", "### 1b.", "### 2. Record in tracker", "### 3. Salary observations", "community-asks.mjs", "**Command arguments (#5853):**"];
for (const s of must) if (!out.oferta.includes(s)) { console.error(`oferta.md lost "${s}"`); process.exit(1); }
for (const s of mustNot) if (out.oferta.includes(s)) { console.error(`oferta.md still carries "${s}"`); process.exit(1); }
if (!out.machineSummary.includes("risk_summary:")) { console.error("Machine Summary schema has no risk_summary"); process.exit(1); }
if (!out.shared.includes("| Match con CV |")) { console.error("_shared.md Scoring System table missing"); process.exit(1); }
for (const s of ["# Evaluation: ", "## A) Role Summary", "## Verdict (lead)", "## Risk Summary", "## Score Evidence", "## Machine Summary"]) if (!out.sampleReport.includes(s)) { console.error(`sample-report.md lost "${s}"`); process.exit(1); }
for (const s of ["{{NAME}}", "{{TITLE_BLOCK}}", "{{EXPERIENCE}}", "{{SKILLS}}", "<!-- END -->", "{{CONSENT}}"]) if (!out.cvTemplate.includes(s)) { console.error(`cv-template.html lost "${s}"`); process.exit(1); }
if (!out.pdfRules.includes("## Section order") || !out.pdfRules.includes("## Keyword injection strategy")) { console.error("pdf.md content rules incomplete"); process.exit(1); }
if (!out.pdfSchema.includes("### Field reference") || !out.pdfSchema.includes("### Markdown bold")) { console.error("pdf.md JSON Input Schema incomplete"); process.exit(1); }
const partials = {};
for (const name of PARTIAL_SECTIONS) {
  const rel = `templates/sections/${name}.html`;
  try { partials[name] = read(rel); } catch (e) { console.error(`${rel}: ${e.message}`); process.exit(1); }
  if (!partials[name].includes("<!--ENTRY-->")) { console.error(`${rel} has no ENTRY zone`); process.exit(1); }
}

const header = `// GENERATED by scripts/sync-careerops.mjs — do not edit. career-ops-hq/career-ops @ ${sha} (${date}).
// career-ops' evaluation text, verbatim, minus the parts a hosted run cannot do (see the script's TAKE). Re-sync:
//   node scripts/sync-careerops.mjs --clone main

export const UPSTREAM = { repo: "career-ops-hq/career-ops", sha: ${JSON.stringify(sha)}, date: ${JSON.stringify(date)}, files: ${JSON.stringify(files)} } as const;
`;
const NAMES = { oferta: "OFERTA_MD", shared: "SHARED_SCORING_MD", machineSummary: "MACHINE_SUMMARY_MD", signal16: "SIGNAL_16_MD", sampleReport: "SAMPLE_REPORT_MD", cvTemplate: "CV_TEMPLATE_HTML", pdfRules: "PDF_RULES_MD", pdfSchema: "PDF_SCHEMA_MD" };
const body = Object.entries(out).map(([k, v]) => `\n/** ${files[k]} */\nexport const ${NAMES[k]} = ${JSON.stringify(v)};\n`).join("")
  + `\n/** templates/sections/{name}.html — the base template's section partials */\nexport const CV_SECTION_PARTIALS: Record<string, string> = ${JSON.stringify(partials)};\n`;
writeFileSync(OUT, header + body);

// ---- Scan filters: career-ops' location filter and posting-age filter, as code, verbatim. ----
// Discover applies the same `location_filter` and `max_posting_age_days` scan.mjs applies, so the rules (whole-word
// places, always_allow over block, US states and metros, Washington DC, ISO codes, the Remote-title rescue) are
// upstream's own and not a re-implementation. The filter is the "Location filter" and "Posting-age filter" sections of
// scan.mjs, sliced at their banners; its three helper modules come whole. Each file fails loudly if upstream moved it.
const SCAN_DIR = path.join(path.dirname(OUT), "..", "..", "discover", "careerops");
mkdirSync(SCAN_DIR, { recursive: true });
const scanHeader = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim; its types live in lib/discover/scanFilters.ts.\n`;
// Upstream's `// @ts-check` pragma is the one line taken out: it would type-check upstream JavaScript under our strict config.
const noTsCheck = (t) => t.replace(/^\/\/ @ts-check\n/m, "");
function scanFile(rel, name, edit = (t) => t) { writeFileSync(path.join(SCAN_DIR, name), scanHeader(rel) + edit(noTsCheck(read(rel)))); }
function check(cond, msg) { if (!cond) { console.error(msg); process.exit(1); } }
scanFile("providers/_country.mjs", "_country.mjs");
scanFile("lib/us-metros.mjs", "us-metros.mjs");
scanFile("lib/location-normalize.mjs", "location-normalize.mjs", (t) => {
  check(t.includes("from '../providers/_country.mjs'"), "lib/location-normalize.mjs no longer imports ../providers/_country.mjs");
  return t.replace("from '../providers/_country.mjs'", "from './_country.mjs'");
});
{
  const scan = read("scan.mjs");
  const from = scan.indexOf("// ── Location filter "), to = scan.indexOf("// ── Posted-date lower bound ");
  check(from !== -1 && to > from, "scan.mjs: the Location filter / Posted-date lower bound banners moved");
  const block = noTsCheck(scan.slice(from, to));
  for (const s of ["export function buildLocationFilter(", "export function buildPostingAgeFilter("]) check(block.includes(s), `scan.mjs lost ${s}`);
  // The block's own imports, as scan.mjs declares them. Anything else it needs would surface as a ReferenceError in tests.
  const imports = "import { buildWorkplacePolicy, homeCountryCodes, isCountryKeyword, namesPlaceOutsideHome } from './_country.mjs';\nimport { normalizeLocation, USPS_STATES } from './location-normalize.mjs';\n\n";
  writeFileSync(path.join(SCAN_DIR, "location-filter.mjs"), scanHeader("scan.mjs (Location filter, Posting-age filter)") + imports + block);
}
{
  // onboard-write.mjs: what onboarding writes when a member answers the portals questions.
  const ow = read("onboard-write.mjs");
  const age = ow.match(/^const DEFAULT_MAX_AGE_DAYS = (\d+);$/m), notPlace = ow.match(/^const NOT_A_PLACE = (\/.+\/[a-z]*);$/m);
  check(age && notPlace, "onboard-write.mjs: DEFAULT_MAX_AGE_DAYS or NOT_A_PLACE moved");
  check(/block\.push\('  always_allow:', \.\.\.p\.countries/.test(ow) && /\[\.\.\.p\.countries, \.\.\.p\.cities\]/.test(ow), "onboard-write.mjs: the countries/cities → location_filter mapping changed — review lib/discover/scanFilters.ts");
  writeFileSync(path.join(SCAN_DIR, "onboard.mjs"), scanHeader("onboard-write.mjs (constants)") + `export const DEFAULT_MAX_AGE_DAYS = ${age[1]};\nexport const NOT_A_PLACE = ${notPlace[1]};\n`);
}
console.log(`wrote ${path.relative(process.cwd(), SCAN_DIR)}/ (location filter, posting-age filter, onboarding constants)`);
if (tmp) rmSync(tmp, { recursive: true, force: true });
console.log(`wrote ${path.relative(process.cwd(), OUT)} from ${sha.slice(0, 7)} (${date}): ${Object.entries(out).map(([k, v]) => `${k} ${v.length} chars`).join(", ")}`);
