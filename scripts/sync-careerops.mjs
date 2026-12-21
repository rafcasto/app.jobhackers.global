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
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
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
const UP = path.join(SCAN_DIR, "upstream");
// Everything in SCAN_DIR is generated: cleared and rebuilt, so a file upstream dropped never lingers.
rmSync(SCAN_DIR, { recursive: true, force: true });
mkdirSync(UP, { recursive: true });
const scanHeader = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim; its types live in lib/discover/*.ts.\n`;
// Upstream's `// @ts-check` pragma is the one line taken out: it would type-check upstream JavaScript under our strict config.
const noTsCheck = (t) => t.replace(/^\/\/ @ts-check\n/m, "");
function check(cond, msg) { if (!cond) { console.error(msg); process.exit(1); } }

// ---- The provider layer (providers/*.mjs) and every module it imports, mirrored under upstream/ at upstream's own
// paths, so no import is rewritten. Entry points: every provider except local-parser (it runs member scripts with
// child_process, which a hosted app does not do), the registry, the HTTP transport, and the location filter's helpers.
// The closure follows relative imports; package imports (undici, js-yaml, node:*) are listed and checked.
const PROVIDERS_SKIPPED = new Set(["local-parser.mjs"]);
const providerFiles = readdirSync(path.join(root, "providers")).filter((f) => f.endsWith(".mjs") && !f.startsWith("_") && !PROVIDERS_SKIPPED.has(f)).sort();
check(providerFiles.length > 100, `providers/: only ${providerFiles.length} provider modules — the layout changed?`);
// Static imports and re-exports, side-effect imports (`import './_dns-cache.mjs'`), and dynamic import() of a literal.
const importsOf = (t) => [...t.matchAll(/(?:^|\n)\s*(?:import|export)[^;]*?from\s*["']([^"']+)["']|(?:^|\n)\s*import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1] || m[2] || m[3]);
const vendored = new Set(), packages = new Set();
(function walk(list) {
  for (const rel of list) {
    const n = path.posix.normalize(rel);
    if (vendored.has(n)) continue;
    check(!PROVIDERS_SKIPPED.has(path.posix.basename(n)) || !n.startsWith("providers/"), `${n} is skipped but imported`);
    vendored.add(n);
    const t = read(n);
    const next = [];
    for (const d of importsOf(t)) (d.startsWith(".") ? next.push(path.posix.join(path.posix.dirname(n), d)) : packages.add(d.replace(/^node:/, "").split("/")[0]));
    walk(next);
  }
})([...providerFiles.map((f) => `providers/${f}`), "providers/_registry.mjs", "providers/_http.mjs", "providers/_country.mjs", "lib/location-normalize.mjs", "lib/us-metros.mjs",
  // Step 42: confirm-at-employer's helpers whose closures stay inside this mirror (the posting liveness API, the board URLs).
  "liveness-api.mjs", "lib/ats-board-url.mjs"]);
const NODE_BUILTINS = new Set(["fs", "path", "url", "crypto", "os", "util", "net", "tls", "dns", "async_hooks", "child_process", "stream", "zlib", "events", "buffer", "http", "https", "readline", "worker_threads", "perf_hooks", "string_decoder", "assert", "process", "timers"]);
const npmPackages = [...packages].filter((p) => !NODE_BUILTINS.has(p)).sort();
check(npmPackages.every((p) => ["undici", "js-yaml"].includes(p)), `the provider layer now imports ${npmPackages.join(", ")} — add it to package.json and to this list`);
// Hosting patches, each checked so an upstream change stops the sync instead of slipping past:
// - url-key.mjs reads data-static/aggregator-domains.txt from disk beside itself; nothing ships that file next to a
//   bundled server, so every read failed and only the built-in supplement applied. The file is embedded, verbatim.
// - path-resolver.mjs joins process.cwd() for a relative user path: Turbopack then traces the whole project into the
//   server bundle. The scan never resolves user paths, so the call is marked for Turbopack to ignore.
const AGGREGATOR_TXT = read("data-static/aggregator-domains.txt");
const HOSTING_PATCHES = {
  "url-key.mjs": [["readFileSync(AGGREGATOR_DOMAINS_PATH, 'utf-8')", `AGGREGATOR_DOMAINS_TEXT /* data-static/aggregator-domains.txt, embedded by the sync */`],
    ["let aggregatorDomainsCache = null;", `let aggregatorDomainsCache = null;\nconst AGGREGATOR_DOMAINS_TEXT = ${JSON.stringify(AGGREGATOR_TXT)};`]],
  "path-resolver.mjs": [["return join(process.cwd(), arg);", "return join(/*turbopackIgnore: true*/ process.cwd(), arg);"]],
};
for (const rel of vendored) {
  const out = path.join(UP, rel);
  mkdirSync(path.dirname(out), { recursive: true });
  let text = noTsCheck(read(rel));
  for (const [from, to] of HOSTING_PATCHES[rel] ?? []) { check(text.split(from).length === 2, `${rel}: hosting patch target moved: ${from}`); text = text.replace(from, () => to); }
  // A shebang must stay the first line; the header goes under it.
  const shebang = text.startsWith("#!") ? text.slice(0, text.indexOf("\n") + 1) : "";
  writeFileSync(out, shebang + (rel.endsWith(".js") || rel.endsWith(".mjs") ? scanHeader(rel) : "") + text.slice(shebang.length));
}
{
  // The registry loads providers by reading the providers/ directory at run time (loadProviders); a bundled server
  // can't. This index imports the same files statically, in the same alphabetical order, with loadProviders' checks
  // (a default export with id and fetch, the first of a duplicate id kept), so resolveProvider sees the same Map.
  const names = providerFiles.map((f, i) => [`p${i}`, f]);
  const index = scanHeader("providers/ (static index, generated)") +
    names.map(([v, f]) => `import ${v} from './upstream/providers/${f}';`).join("\n") +
    `\n\nexport const PROVIDER_FILES = ${JSON.stringify(providerFiles)};\nexport const PROVIDERS = new Map();\nfor (const p of [${names.map(([v]) => v).join(", ")}]) {\n  if (!p || typeof p.fetch !== 'function' || !p.id || PROVIDERS.has(p.id)) continue;\n  PROVIDERS.set(p.id, p);\n}\nexport { resolveProvider } from './upstream/providers/_registry.mjs';\nexport { makeHttpCtx } from './upstream/providers/_http.mjs';\n`;
  writeFileSync(path.join(SCAN_DIR, "providers-index.mjs"), index);
}
{
  // templates/portals.example.yml → job_boards: the catalog of multi-employer boards upstream ships, entries as
  // written (provider, careers_url, options, enabled). Compass › Job boards picks from it by name.
  const { load } = await import("js-yaml");
  const portals = load(read("templates/portals.example.yml"));
  check(Array.isArray(portals?.job_boards) && portals.job_boards.length > 10, "templates/portals.example.yml: job_boards missing");
  const boards = portals.job_boards.filter((b) => b && typeof b.name === "string" && (b.provider || b.careers_url));
  // docs/SUPPORTED_JOB_BOARDS.md names each provider ("| RemoteOK | API | … `provider: remoteok` …"): the display labels.
  const labels = {};
  for (const line of read("docs/SUPPORTED_JOB_BOARDS.md").split("\n")) {
    const cells = line.split("|").map((c) => c.trim());
    if (cells.length < 4 || !cells[1] || cells[1] === "Board" || /^-+$/.test(cells[1])) continue;
    for (const m of line.matchAll(/`provider: ([a-z0-9-]+)`/g)) if (!labels[m[1]]) labels[m[1]] = cells[1].replace(/\*\*/g, "");
  }
  // Rows that never spell `provider: x` ("| RemoteOK | …", "| We Work Remotely | …") match on the name itself.
  const squash = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
  const rowNames = read("docs/SUPPORTED_JOB_BOARDS.md").split("\n").map((l) => l.split("|").map((c) => c.trim())[1] ?? "").filter((n) => n && n !== "Board" && !/^-+$/.test(n)).map((n) => n.replace(/\*\*/g, ""));
  for (const f of providerFiles) {
    const id = f.replace(/\.mjs$/, "");
    if (labels[id]) continue;
    const hit = rowNames.find((n) => squash(n) === squash(id)) ?? rowNames.find((n) => squash(n).startsWith(squash(id)) || squash(id).startsWith(squash(n.split(/[ (/]/)[0])) && squash(n.split(/[ (/]/)[0]).length >= 4);
    if (hit) labels[id] = hit;
  }
  check(Object.keys(labels).length > 40, "docs/SUPPORTED_JOB_BOARDS.md: provider labels not found");
  writeFileSync(path.join(SCAN_DIR, "job-boards.mjs"), scanHeader("templates/portals.example.yml (job_boards), docs/SUPPORTED_JOB_BOARDS.md (labels)") + `export const JOB_BOARDS = ${JSON.stringify(boards, null, 1)};\nexport const PROVIDER_LABELS = ${JSON.stringify(labels, null, 1)};\n`);
}
{
  const scan = read("scan.mjs");
  const from = scan.indexOf("// ── Location filter "), to = scan.indexOf("// ── Posted-date lower bound ");
  check(from !== -1 && to > from, "scan.mjs: the Location filter / Posted-date lower bound banners moved");
  const block = noTsCheck(scan.slice(from, to));
  for (const s of ["export function buildLocationFilter(", "export function buildPostingAgeFilter("]) check(block.includes(s), `scan.mjs lost ${s}`);
  // The block's own imports, as scan.mjs declares them. Anything else it needs would surface as a ReferenceError in tests.
  const imports = "import { buildWorkplacePolicy, homeCountryCodes, isCountryKeyword, namesPlaceOutsideHome } from './upstream/providers/_country.mjs';\nimport { normalizeLocation, USPS_STATES } from './upstream/lib/location-normalize.mjs';\n\n";
  writeFileSync(path.join(SCAN_DIR, "location-filter.mjs"), scanHeader("scan.mjs (Location filter, Posting-age filter)") + imports + block);
}
{
  // scan.mjs's Employment-type, Salary and Workplace filter sections, verbatim — portals.yml employment_type_filter,
  // salary_filter and workplace_filter — with the provider helpers they call (already in upstream/providers/).
  const scan = read("scan.mjs");
  const from = scan.indexOf("// ── Employment-type filter "), to = scan.indexOf("// CJK/Korean corporate-form markers");
  check(from !== -1 && to > from, "scan.mjs: the Employment-type filter banner / corporate-form markers moved");
  const block = noTsCheck(scan.slice(from, to)).replace(/\n+$/, "\n");
  for (const f of ["export function buildEmploymentTypeFilter(", "export function buildSalaryFilter(", "export function buildWorkplaceFilter("]) check(block.includes(f), `scan.mjs lost ${f}`);
  check(!block.includes("// ── ") || block.indexOf("// ── Workplace filter") > block.indexOf("// ── Salary filter"), "scan.mjs: the job-field filter sections changed order");
  const imports = "import { normalizeEmploymentType, parseEmploymentTypeFilterConfig } from './upstream/providers/_employment-type.mjs';\nimport { normalizeWorkplaceType } from './upstream/providers/_workplace-type.mjs';\n\n";
  writeFileSync(path.join(SCAN_DIR, "job-filters.mjs"), scanHeader("scan.mjs (Employment-type filter, Salary filter, Workplace filter)") + imports + block);
}
{
  // The filters that read a job's DESCRIPTION or its title's level — portals.yml content_filter, visa_filter,
  // experience_filter and skip_tiers — verbatim. The app runs the first three on the text triage already reads (the
  // fetched ad, or the browser's copy), before the model call; skip_tiers on the title, with the other scan filters.
  //   title-keywords.mjs   whole (no imports): the keyword compiler content_filter shares with title_filter
  //   jd-filters.mjs       scan.mjs's normalizeKeywordList + Content filter … Visa filter sections (Country-eligibility rides along: visaFilterText lives there)
  //   jd-years.mjs         jd-years.mjs up to "JD fetch": parseYearsRequirement, classifyYears, resolveExperienceFilter
  //   classify-tier.mjs    classifyTier (the title → intern/entry/mid/senior read skip_tiers uses)
  const scan = read("scan.mjs");
  writeFileSync(path.join(SCAN_DIR, "title-keywords.mjs"), scanHeader("title-keywords.mjs") + noTsCheck(read("title-keywords.mjs")));
  check(!/^import /m.test(read("title-keywords.mjs")), "title-keywords.mjs gained an import");
  const nk = scan.indexOf("function normalizeKeywordList(value) {"), nkEnd = scan.indexOf("\n}\n", nk) + 3;
  const c0 = scan.indexOf("// ── Content filter "), c1 = scan.indexOf("// ── Country-eligibility filter ");
  const v0 = scan.indexOf("// ── Visa / work-authorization filter "), v1 = scan.indexOf("// ── Employment-type filter ");
  check(nk !== -1 && c0 !== -1 && c1 > c0 && v0 > c1 && v1 > v0, "scan.mjs: the Content / Country-eligibility / Visa / Employment-type banners moved");
  const jd = noTsCheck(scan.slice(nk, nkEnd) + "\n" + scan.slice(c0, v1)).replace(/\n+$/, "\n");
  for (const f of ["export function buildContentFilter(", "export function buildVisaFilter(", "export function visaFilterText("]) check(jd.includes(f), `scan.mjs lost ${f}`);
  writeFileSync(path.join(SCAN_DIR, "jd-filters.mjs"), scanHeader("scan.mjs (normalizeKeywordList, Content filter through Visa / work-authorization filter)") +
    "import { compileKeyword, compilePositiveKeyword, compileContentKeyword, buildTitleFilter, foldTitle, foldContentText, compileContentTraits } from './title-keywords.mjs';\n\n" + jd);
  const yrs = read("jd-years.mjs");
  const y0 = yrs.indexOf("\n", yrs.indexOf("from './providers/_http.mjs';")) + 1, y1 = yrs.indexOf("// ── JD fetch ");
  check(y0 > 0 && y1 > y0, "jd-years.mjs: the imports / JD fetch banner moved");
  const yBody = noTsCheck(yrs.slice(y0, y1)).replace(/\n+$/, "\n");
  for (const f of ["export function parseYearsRequirement(", "export function classifyYears(", "export function resolveExperienceFilter("]) check(yBody.includes(f), `jd-years.mjs lost ${f}`);
  check(!/\b(fetchJdViaKnownApi|resolveJdApi|fetchJsonWithRetry|makeHttpCtx|throttleProviderRequest)\b/.test(yBody), "jd-years.mjs: the pure part now fetches");
  writeFileSync(path.join(SCAN_DIR, "jd-years.mjs"), scanHeader("jd-years.mjs (years requirement parser and band, up to JD fetch)") +
    "// browser-extract.mjs's jdHtmlToText stays behind with the browser; providers/_html-to-text.mjs is upstream's same reading, uncapped here.\nimport { htmlToText } from './upstream/providers/_html-to-text.mjs';\nconst jdHtmlToText = (html) => htmlToText(html, { cap: 60_000 });\n\n" + yBody);
  const ct = read("classify-tier.mjs");
  const t0 = ct.indexOf("/**\n * Classifies a job title"), t1 = ct.indexOf("export default classifyTier;");
  check(t0 !== -1 && t1 > t0, "classify-tier.mjs: classifyTier moved");
  const tBody = ct.slice(t0, t1).replace(/\n+$/, "\n");
  check(tBody.includes("export function classifyTier(") && !/\b(process|validateFlags|isMainModule)\b/.test(tBody), "classify-tier.mjs: classifyTier changed shape");
  const tPre = ct.slice(ct.indexOf("\n", ct.indexOf("from './lib/is-main-module.mjs';")) + 1, t0);
  writeFileSync(path.join(SCAN_DIR, "classify-tier.mjs"), scanHeader("classify-tier.mjs (classifyTier)") + noTsCheck(tPre) + tBody);
}
{
  // onboard-write.mjs: what onboarding writes when a member answers the portals questions.
  const ow = read("onboard-write.mjs");
  const age = ow.match(/^const DEFAULT_MAX_AGE_DAYS = (\d+);$/m), notPlace = ow.match(/^const NOT_A_PLACE = (\/.+\/[a-z]*);$/m);
  check(age && notPlace, "onboard-write.mjs: DEFAULT_MAX_AGE_DAYS or NOT_A_PLACE moved");
  check(/block\.push\('  always_allow:', \.\.\.p\.countries/.test(ow) && /\[\.\.\.p\.countries, \.\.\.p\.cities\]/.test(ow), "onboard-write.mjs: the countries/cities → location_filter mapping changed — review lib/discover/scanFilters.ts");
  writeFileSync(path.join(SCAN_DIR, "onboard.mjs"), scanHeader("onboard-write.mjs (constants)") + `export const DEFAULT_MAX_AGE_DAYS = ${age[1]};\nexport const NOT_A_PLACE = ${notPlace[1]};\n`);
}
{
  // Dedup: scan.mjs's company+role identity (companyRoleDedupKey without its location option): the company stemmed of
  // legal suffixes, the role stripped of location, remote and gender tags. Sliced from scan.mjs, tracker-utils.mjs and
  // tracker-parse.mjs by declaration name; the slice needs nothing else (tests/discoverQueue.test.ts runs it).
  const scan = read("scan.mjs"), tu = read("tracker-utils.mjs"), tp = read("tracker-parse.mjs");
  const upto = (src, rel, startRe, endFn) => {
    const a = src.search(startRe); check(a !== -1, `${rel}: ${startRe} not found`);
    const m = new RegExp(`^(export )?function ${endFn}\\(`, "m").exec(src.slice(a)); check(m, `${rel}: function ${endFn} not found`);
    const e = src.indexOf("\n}\n", a + m.index); check(e !== -1, `${rel}: end of ${endFn} not found`);
    return src.slice(a, e + 3);
  };
  const legal = (() => { const a = tu.search(/^export const LEGAL_SUFFIXES = \[/m); check(a !== -1, "tracker-utils.mjs: LEGAL_SUFFIXES moved"); return tu.slice(a, tu.indexOf("];\n", a) + 3); })();
  const body = [
    legal,
    upto(tp, "tracker-parse.mjs", /^export function normalizeTextKey\(/m, "normalizeTextKey"),
    upto(scan, "scan.mjs", /^function defaultCompanyNormalizer\(/m, "companyStemForDedup"),
    upto(scan, "scan.mjs", /^const ROLE_LOCATION_SUFFIXES = /m, "normalizeRoleForDedup"),
  ].join("\n\n");
  check(/companyStemForDedup\(canonicalize\(company\)\)\}::\$\{normalizeRoleForDedup\(role\)\}/.test(scan), "scan.mjs: companyRoleDedupKey no longer joins companyStemForDedup and normalizeRoleForDedup — review lib/discover/candidates.ts");
  writeFileSync(path.join(SCAN_DIR, "dedup.mjs"), scanHeader("scan.mjs, tracker-utils.mjs, tracker-parse.mjs (company+role dedup key)") + noTsCheck(body) + "\nexport { defaultCompanyNormalizer, companyStemForDedup };\n");
}
console.log(`wrote ${path.relative(process.cwd(), SCAN_DIR)}/ (${vendored.size} upstream modules, ${PROVIDERS_SKIPPED.size ? `${providerFiles.length} providers` : ""}, job-board catalog, location filter, posting-age filter, onboarding constants, company+role dedup)`);
if (tmp) rmSync(tmp, { recursive: true, force: true });
// ---- The other modes: career-ops' mode files, verbatim, minus what only a shell can do. ----
// Each mode the portal runs (app/api/modes) reads its upstream text from here, behind a preface that says what stands in
// for a file, a script or a step the portal does itself (lib/modes/vendored.ts). A heading upstream renames stops the sync.
{
  const MODES_OUT = path.join(path.dirname(OUT), "modes.generated.ts");
  const strip = (t) => t.replace(/\n{3,}/g, "\n\n").trim();
  const drop = (...hs) => (t) => { for (const h of hs) t = dropSection(t, h); return strip(t); };
  const keepOnly = (...hs) => (t) => strip(hs.map((h) => { const { start, end } = section(t, h); return t.slice(start, end); }).join("\n"));
  const MODE_FILES = {
    writing: { rel: "modes/_writing.md", take: drop("Writing Style Calibration"), must: ["## Voice DNA", "## Writing Style", "## Professional Writing & ATS Compatibility"] },
    recruiterSide: { rel: "modes/heuristics/recruiter-side.md", take: strip, must: ["## Six-Second Clarity Gate", "## Business-Value Bullets"] },
    cover: { rel: "modes/cover.md", take: drop("Step 9 — Generate PDF", "Step 10 — Post-generation note", "Slug mode specifics"), must: ["## Step 0 — JD Gate (mandatory)", "## Step 6 — Four prompts (mandatory before drafting)", "## Step 8 — Draft the letter in chat (mandatory before PDF)", "## Language rules (enforced in every sentence)"] },
    email: { rel: "modes/email.md", take: strip, must: ["## Step 2 — Classify Email Type", "## Step 4 — Attachment Checklist", "## Step 5 — Draft Structure", "## Style Rules"] },
    contacto: { rel: "modes/contacto.md", take: strip, must: ["## LinkedIn power move (default)"] },
    deep: { rel: "modes/deep.md", take: strip, must: ["## Deep Research: [Company] — [Role]"] },
    // followup: Step 3 only — the follow-up draft frameworks (first email, LinkedIn fallback, second follow-up, cold). The
    // cadence script, the dashboard and the follow-ups file are the portal's own (lib/pipeline/cadence.ts, Follow-ups).
    followup: { rel: "modes/followup.md", take: (t) => drop("Company history context (optional)")(keepOnly("Step 3 — Generate Follow-up Drafts")(t)), must: ["### Email Follow-up Framework (first follow-up, followupCount == 0)", "### LinkedIn Follow-up (if no email contact found)", "### Second Follow-up (followupCount == 1)", "### Cold Application (urgency `cold`)"] },
    replyWatch: { rel: "modes/reply-watch.md", take: keepOnly("Purpose"), must: ["`Need Action`"] },
    text: { rel: "modes/text.md", take: drop("Post-generation"), must: ["## Pipeline", "## ATS rules", "## Keyword injection strategy (ethical, truth-based)"] },
    // apply: the answer-drafting part only — the live Playwright form filler (it can submit) stays out, by design. Filling a
    // form is the extension's job, from upstream web's pure apply modules (the "Apply" block below); it cannot submit.
    applyAnswers: { rel: "modes/apply.md", take: keepOnly("Scope", "Step 5b — Pre-scan for knock-out questions", "Step 4b — Resolve the tailored CV (source of truth for experience fields)", "Step 6 — Analyze form questions", "Step 7 — Generate responses"), must: ["## Step 6 — Analyze form questions", "## Step 7 — Generate responses"] },
    interviewPrep: { rel: "modes/interview-prep.md", take: drop("URL entry — prep for a role that was never evaluated", "Post-Research"), must: ["## Step 2.5 — Audience Map", "## Step 4 — Likely Questions (per audience)", "## Step 5 — Story Bank Mapping", "## Output"] },
    // Step 39: interview/plan — the time-blocked prep plan, verbatim (its Step 5 calendar JSON feeds plan-ics.mjs).
    interviewPlan: { rel: "modes/interview/plan.md", take: strip, must: ["## Step 3 — Build the Time-Blocked Plan", "## Step 4 — Priority Quick-Reference", "## Step 5 — Save Output"] },
    practice: { rel: "modes/interview/practice.md", take: drop("Write Session Transcript"), must: ["### After Each Answer — Structured Feedback", "## Question Sets by Round Type"] },
    debrief: { rel: "modes/interview/debrief.md", take: drop("Step 1d — Check for an Earlier Debrief of This Round", "Step 3 — Update Question Bank", "Step 9 — Write Session Transcript", "Step 10 — Record the call on the tracker"), must: ["## Step 2 — Honest Assessment Per Question", "## Step 5 — Extract New Stories", "## Step 8 — Save Debrief"] },
    redflag: { rel: "modes/interview-redflag.md", take: drop("Dependency", "Step 1 — Discover Sessions"), must: ["## Step 2 — Classify Interviewer Signals Per Session", "## Step 4 — Assign Warning Level", "## Step 5 — Generate Output"] },
    offerPrep: { rel: "modes/offer-prep.md", take: drop("Invocation", "Step 7 — Tracker"), must: ["## Hard guards (CRITICAL — each one is absolute)", "## Step 2 — Clause walk (describe, don't judge)", "## Step 6 — Fixed closing (HARD RULE)"] },
    triage: { rel: "modes/triage.md", take: strip, must: ["## Steps", "## Rules"] },
    ofertas: { rel: "modes/ofertas.md", take: strip, must: ["| North Star alignment | 25% |", "| Cultural signals | 5% |"] },
    // Career tools (lib/modes/tools.ts): prompt-driven modes; the scripts they name do not run, the preface says so.
    titles: { rel: "modes/titles.md", take: strip, must: ["# Mode: titles"] },
    upskill: { rel: "modes/upskill.md", take: strip, must: ["# Mode: upskill"] },
    ideas: { rel: "modes/ideas.md", take: strip, must: ["# Mode: ideas"] },
    training: { rel: "modes/training.md", take: strip, must: ["# Mode: training"] },
    project: { rel: "modes/project.md", take: strip, must: ["# Mode: project"] },
    add: { rel: "modes/add.md", take: strip, must: ["# Mode: add"] },
    expand: { rel: "modes/expand.md", take: strip, must: ["# Mode: expand"] },
    masterProfile: { rel: "modes/master-profile.md", take: strip, must: ["# Mode: master-profile"] },
    proposal: { rel: "modes/proposal.md", take: strip, must: ["# Mode: proposal"] },
    gambit: { rel: "modes/gambit.md", take: strip, must: ["# Mode: gambit"] },
    ats: { rel: "modes/ats.md", take: strip, must: ["# Mode: ats"] },
    euSwe: { rel: "modes/regional/eu-swe.md", take: strip, must: ["eu-swe"] },
    hmAudit: { rel: "modes/pdf/hm-audit.md", take: strip, must: ["hiring"] },
    interview: { rel: "modes/interview.md", take: strip, must: ["# Mode: interview", "## Step 5 — Apply Updates"] },
    // Explore › AI hunt: web /api/explore/ai reads modes/discover.md and appends its OUTPUT_CONTRACT (lib/discover/careerops/web/ai-hunt.mjs).
    discover: { rel: "modes/discover.md", take: strip, must: ["# Mode: discover"] },
    // LaTeX export (step 20): modes/latex.md (cv.md → the career-ops .tex template) and modes/latex-tex.md (tailor a user-owned .tex in place).
    latex: { rel: "modes/latex.md", take: strip, must: ["# Mode: latex", "## JSON Input Schema", "## Keyword Injection Strategy"] },
    latexTex: { rel: "modes/latex-tex.md", take: strip, must: ["# Mode: latex-tex", "## Ethical rules (mandatory)"] },
    intake: { rel: "modes/intake.md", take: drop("Step 1 — Scan and extract", "Step 5 — Write and record"), must: ["## Step 2 — Read each new source in full, and what moved in each changed one", "## Step 3 — Map to proposals (read-before-write)"] },
  };
  const modes = {};
  for (const [key, { rel, take, must }] of Object.entries(MODE_FILES)) {
    let text;
    try { text = take(read(rel)); } catch (e) { console.error(`${rel}: ${e.message}`); process.exit(1); }
    for (const m of must) check(text.includes(m), `${rel} lost "${m}"`);
    modes[key] = text;
  }
  const files = Object.fromEntries(Object.entries(MODE_FILES).map(([k, v]) => [k, v.rel]));

  // Block G's conditional signals (modes/oferta-signals/*.md) and the jurisdiction tables they read. Signal 16 already
  // rides in upstream.generated.ts; 17 needs salary-gap.mjs ("run the script, never hand-compute") and so stays out —
  // its own rule makes a run without the script "not evaluated". Tables keep every row; full-line comments are dropped.
  const sigDir = path.join(root, "modes", "oferta-signals");
  const signals = {};
  for (const f of readdirSync(sigDir).filter((f) => /^\d\d-.+\.md$/.test(f)).sort()) {
    const n = Number(f.slice(0, 2));
    if (n === 16 || n === 17) continue;
    signals[f] = strip(read(`modes/oferta-signals/${f}`));
  }
  for (const n of [8, 9, 10, 11, 12, 13, 14, 15, 19, 20, 21, 22]) check(Object.keys(signals).some((f) => Number(f.slice(0, 2)) === n), `oferta-signals: signal ${n} missing`);
  const TABLES = ["agency-licensing.yml", "immigration-status-requirements.yml", "jurisdiction-prohibited-content.yml", "jurisdiction-ai-screening-disclosure.yml", "jurisdiction-vacancy-disclosure.yml", "jurisdiction-unpaid-placement.yml", "jurisdiction-candidate-fees.yml", "jurisdiction-accommodation-notice.yml"];
  const tables = {};
  for (const t of TABLES) {
    const text = read(`templates/${t}`).split("\n").filter((l) => !/^\s*#/.test(l)).join("\n").replace(/\n{2,}/g, "\n").trim();
    check(/^(jurisdictions|entries):/m.test(text), `templates/${t}: no jurisdictions/entries table`);
    tables[t] = text;
  }
  // web/src/app/api/application-kit/route.ts — the New application kit prompt (upstream web /workspace), verbatim up to
  // where it inlines the CV and profile files; here those come as the profile JSON.
  {
    const route = read("web/src/app/api/application-kit/route.ts");
    const a = route.indexOf("const prompt = `"), b = route.indexOf("\n\nCANDIDATE CV:", a);
    check(a !== -1 && b !== -1, "application-kit route: the kit prompt moved");
    const kitPrompt = route.slice(a + "const prompt = `".length, b);
    for (const k of ["linkedinRecruiterNote", "postApplicationEmail", "tailoredCvMarkdown", "needsConfirmation", "Return ONLY valid JSON"]) check(kitPrompt.includes(k), `kit prompt lost ${k}`);
    check(!kitPrompt.includes("${"), "kit prompt now interpolates a variable");
    modes.kit = kitPrompt.trim();
    files.kit = "web/src/app/api/application-kit/route.ts";
  }

  writeFileSync(MODES_OUT, `// GENERATED by scripts/sync-careerops.mjs — do not edit. career-ops-hq/career-ops @ ${sha} (${date}).
// career-ops' mode files, verbatim, minus the sections only a shell can do (see the script's MODE_FILES). MIT License,
// Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main

export const MODES_UPSTREAM = { sha: ${JSON.stringify(sha)}, date: ${JSON.stringify(date)}, files: ${JSON.stringify(files)} } as const;

export const MODE_TEXT = ${JSON.stringify(modes, null, 1)} as const;

/** modes/_shared.md and batch/batch-prompt.md, whole — the focused evaluation (evaluation-options.mjs) excerpts them. */
export const SHARED_MD_FULL = ${JSON.stringify(read("modes/_shared.md").trim())};
export const BATCH_PROMPT_MD = ${JSON.stringify(read("batch/batch-prompt.md").trim())};

/** modes/oferta-signals/{file} — Block G's conditional signals 8–15 and 19–22, verbatim. */
export const OFERTA_SIGNALS: Record<string, string> = ${JSON.stringify(signals, null, 1)};

/** templates/{file} — the jurisdiction tables the signals read, every row, full-line comments dropped. */
export const JURISDICTION_TABLES: Record<string, string> = ${JSON.stringify(tables, null, 1)};
`);
  // web/src/lib/evaluation-options.mjs — upstream's focused evaluation ("Evaluation options"), verbatim: pure, no imports.
  const evo = read("web/src/lib/evaluation-options.mjs");
  check(evo.includes("export function selectedEvaluationInstructions(") && !/^import /m.test(evo), "web/src/lib/evaluation-options.mjs changed shape");
  writeFileSync(path.join(path.dirname(MODES_OUT), "evaluation-options.mjs"), `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops web/src/lib/evaluation-options.mjs @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama.\n// @ts-nocheck — upstream JavaScript, verbatim.\n${evo}`);
  console.log(`wrote ${path.relative(process.cwd(), MODES_OUT)}: ${Object.entries(modes).map(([k, v]) => `${k} ${v.length}`).join(", ")}; ${Object.keys(signals).length} signals ${Object.values(signals).join("").length} chars; ${Object.keys(tables).length} tables ${Object.values(tables).join("").length} chars`);
}

// ---- Market mode sets: each market's _shared.md (language.modes_dir), verbatim — loaded per member, after the mode. ----
{
  const MARKETS_OUT = path.join(path.dirname(OUT), "markets.generated.ts");
  const table = read("modes/_markets.md");
  const markets = {};
  // Each row: label, dir, and the set's evaluation / apply mode names (`angebot` / `bewerben`) — the files the primary
  // market supplies (modes/_markets.md: "The FIRST entry … supplies the evaluation-mode file").
  const tidy = (t) => t.replace(/\n{3,}/g, "\n\n").trim();
  for (const m of table.matchAll(/^\| ([^|]+?) \| `modes\/([a-zA-Z-]+)\/` \| `([a-z-]+)` \/ `([a-z-]+)` \|/gm)) {
    const [, label, dir, evalName, applyName] = m;
    let shared, evaluation, apply;
    try { shared = tidy(read(`modes/${dir}/_shared.md`)); } catch { console.error(`modes/${dir}/_shared.md missing`); process.exit(1); }
    try { evaluation = tidy(read(`modes/${dir}/${evalName}.md`)); apply = tidy(read(`modes/${dir}/${applyName}.md`)); } catch { console.error(`modes/${dir}: ${evalName}.md / ${applyName}.md missing`); process.exit(1); }
    markets[dir] = { label: label.trim(), shared, evaluation: { file: `${evalName}.md`, text: evaluation }, apply: { file: `${applyName}.md`, text: apply } };
  }
  check(Object.keys(markets).length >= 20 && markets.de && markets.es && markets["zh-TW"], `modes/_markets.md: market table changed (${Object.keys(markets).length} read)`);
  writeFileSync(MARKETS_OUT, `// GENERATED by scripts/sync-careerops.mjs — do not edit. career-ops-hq/career-ops @ ${sha} (${date}).
// career-ops' market mode sets (modes/_markets.md): each market's _shared.md, evaluation mode and apply mode, verbatim, keyed by its modes/ directory.
// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main

export interface MarketSet { label: string; shared: string; evaluation: { file: string; text: string }; apply: { file: string; text: string } }
export const MARKETS: Record<string, MarketSet> = ${JSON.stringify(markets, null, 1)};
`);
  // The labels alone, for the browser (the profile field's help) — the market texts stay server-side.
  // Step 31: voice-dna.template.md, the starting point Profile › Narrative › Voice DNA offers (modes/_writing.md reads voice-dna.md).
  const vd = read("voice-dna.template.md");
  check(/^# VOICE DNA/m.test(vd) && /## 1\. WRITING RULES/.test(vd), "voice-dna.template.md changed shape");
  writeFileSync(path.join(path.dirname(OUT), "voice-dna-template.generated.ts"), `// GENERATED by scripts/sync-careerops.mjs — do not edit. career-ops-hq/career-ops @ ${sha} (${date}), voice-dna.template.md.\n\nexport const VOICE_DNA_TEMPLATE = ${JSON.stringify(vd)};\n`);
  writeFileSync(path.join(path.dirname(OUT), "market-labels.generated.ts"), `// GENERATED by scripts/sync-careerops.mjs — do not edit. career-ops-hq/career-ops @ ${sha} (${date}), modes/_markets.md.\n\nexport const MARKET_LABELS: Record<string, string> = ${JSON.stringify(Object.fromEntries(Object.entries(markets).map(([k, v]) => [k, v.label])), null, 1)};\n`);
  console.log(`wrote ${path.relative(process.cwd(), MARKETS_OUT)}: ${Object.keys(markets).length} markets`);
}

// ---- Signal 17: salary-gap.mjs's relocation engine (matchJurisdiction, bracketTax, computeRelocationAdjustment), verbatim,
// with providers/_salary-text.mjs (the comp parsers it reads) and templates/jurisdiction-relocation-tax.yml as data. The
// slice is pure; the file's fs / CLI parts stay behind. ----
{
  const RL_DIR = path.join(path.dirname(OUT), "..", "..", "pipeline", "careerops");
  mkdirSync(RL_DIR, { recursive: true });
  const gap = read("salary-gap.mjs");
  const from = gap.indexOf("const escapeRegExp = ");
  const to = gap.indexOf("/**\n * Convenience wrapper for a folded application object");
  check(from !== -1 && to > from, "salary-gap.mjs: relocation engine markers moved");
  const engine = gap.slice(from, to).trimEnd();
  for (const fn of ["export function matchJurisdiction(", "export function bracketTax(", "export function computeRelocationAdjustment("]) check(engine.includes(fn), `salary-gap.mjs lost ${fn}`);
  check(!/readFileSync|existsSync|process\./.test(engine), "salary-gap.mjs: relocation engine is no longer pure");
  const salaryText = read("providers/_salary-text.mjs");
  check(!/^import /m.test(salaryText) && salaryText.includes("export function parseAnnualCompensation(") && salaryText.includes("export function compensationCurrency("), "providers/_salary-text.mjs changed shape");
  const { load: loadYaml } = await import("js-yaml");
  const table = loadYaml(read("templates/jurisdiction-relocation-tax.yml"))?.jurisdictions;
  check(table && Object.values(table).some((r) => r?.level === "federal") && Object.keys(table).length >= 3, "templates/jurisdiction-relocation-tax.yml: no jurisdictions");
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  // upstream's own `// @ts-check` would override the @ts-nocheck above it: dropped, the rest byte for byte.
  writeFileSync(path.join(RL_DIR, "salary-text.mjs"), head("providers/_salary-text.mjs") + salaryText.replace(/^\/\/ @ts-check\n/, ""));
  writeFileSync(path.join(RL_DIR, "relocation.mjs"), head("salary-gap.mjs (relocation engine) and templates/jurisdiction-relocation-tax.yml") + engine + `\n\n/** templates/jurisdiction-relocation-tax.yml → jurisdictions, as loadRelocationTable() returns it. */\nexport const RELOCATION_TABLE = ${JSON.stringify(table, null, 1)};\n`);
  console.log(`wrote lib/pipeline/careerops/ (relocation engine, ${Object.keys(table).length} jurisdictions; salary-text)`);
}

// ---- LinkedIn job alerts (web LinkedIn paste, linkedin-import.mjs): lib/linkedin-import.mjs and lib/linkedin-url.mjs,
// verbatim — pure, browser-safe (only the global URL). ----
{
  const LI_DIR = path.join(path.dirname(OUT), "..", "..", "discover", "careerops", "linkedin");
  mkdirSync(LI_DIR, { recursive: true });
  for (const rel of ["linkedin-url.mjs", "linkedin-import.mjs"]) {
    const src = read(`lib/${rel}`);
    for (const m of src.matchAll(/^import .* from ["'](.+?)["'];?$/gm)) check(m[1] === "./linkedin-url.mjs", `lib/${rel} imports ${m[1]} — no longer self-contained`);
    writeFileSync(path.join(LI_DIR, rel), `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops lib/${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n${src.replace(/^\/\/ @ts-check\n/, "")}`);
  }
  const li = read("lib/linkedin-import.mjs");
  for (const fn of ["export function planLinkedInImport(", "export function linkedInOffers("]) check(li.includes(fn), `lib/linkedin-import.mjs lost ${fn}`);
  console.log("wrote lib/discover/careerops/linkedin/ (LinkedIn alert parser)");
}

// ---- CV Studio: the bullet rewrite's prompt and reply parser, and the coverage meter's band (web/src/lib), verbatim. ----
{
  const CS_DIR = path.join(path.dirname(OUT), "..", "..", "pipeline", "careerops");
  mkdirSync(CS_DIR, { recursive: true });
  for (const [rel, name, fns] of [["web/src/lib/cv-studio/rewrite.mjs", "cv-rewrite.mjs", ["export function buildRewritePrompt(", "export function parseRewrite("]], ["web/src/lib/keyword-coverage.mjs", "keyword-coverage.mjs", ["export function coverageBand("]]]) {
    const src = read(rel);
    check(!/^import /m.test(src), `${rel} has imports — no longer self-contained`);
    for (const fn of fns) check(src.includes(fn), `${rel} lost ${fn}`);
    writeFileSync(path.join(CS_DIR, name), `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n${src.replace(/^\/\/ @ts-check\n/, "")}`);
  }
  console.log("wrote lib/pipeline/careerops/ (CV Studio rewrite, coverage band)");
}

// ---- Application page panels (web report-view: score levers, score methodology, prep pack, company evidence; the apply
// checklist; Role Change Radar's comparison) — upstream's pure modules, verbatim. Two adaptations, both mechanical:
// machine-summary.mjs reads YAML through the `yaml` package (the app's) instead of js-yaml, and the apply checklist keeps
// only its pure part (PORTAL_TIPS, cvCopyFields, pasteCopyFields — the file-system readers stay behind). ----
{
  const WEB_DIR = path.join(path.dirname(OUT), "..", "..", "pipeline", "careerops", "web");
  mkdirSync(path.join(WEB_DIR, "core"), { recursive: true });
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const put = (name, rel, src) => writeFileSync(path.join(WEB_DIR, name), head(rel) + src.replace(/^\/\/ @ts-check\n/, ""));
  const ms = read("web/src/lib/machine-summary.mjs");
  check(ms.startsWith('import * as yaml from "js-yaml";\n'), "web/src/lib/machine-summary.mjs: yaml import changed");
  for (const fn of ["export function readMachineSummary(", "export function scoreLevers(", "export function prepQuestions("]) check(ms.includes(fn), `machine-summary.mjs lost ${fn}`);
  put("machine-summary.mjs", "web/src/lib/machine-summary.mjs", ms.replace('import * as yaml from "js-yaml";\n', 'import { parse as parseYaml } from "yaml";\nconst yaml = { load: (text) => parseYaml(text) };\n'));
  const mss = read("web/src/lib/machine-summary-section.mjs");
  check(!/^import /m.test(mss), "machine-summary-section.mjs has imports");
  put("machine-summary-section.mjs", "web/src/lib/machine-summary-section.mjs", mss);
  const sc = read("web/src/lib/score-claims.mjs");
  check(/^import .* from "\.\/core\/score-action\.mjs";$/m.test(sc) && sc.includes("export function scoringDimensions(") && sc.includes("export function leverCopy("), "score-claims.mjs changed shape");
  put("score-claims.mjs", "web/src/lib/score-claims.mjs", sc);
  // The pipeline's tab strip and its key (web /pipeline): PIPELINE_TABS, rowOnPipelineTab, the hidden-row rule (All
  // leaves out Discarded, SKIP and closed postings; the stage tabs leave out closed ones; the Show button adds them back)
  // and one sentence per tab. statusToken / canonStatus read a row's status the way the tabs and Analytics do. All pure.
  for (const [name, imports] of [["status-alias.mjs", []], ["pipeline-sankey.mjs", ['import { canonStatus } from "./status-alias.mjs";']], ["pipeline-navigation.mjs", ['import { statusToken } from "./pipeline-sankey.mjs";']], ["pipeline-freshness.mjs", ['import { statusToken } from "./pipeline-sankey.mjs";']], ["pipeline-legend.mjs", ['import { PIPELINE_TABS } from "./pipeline-navigation.mjs";', 'import { scoreLegend } from "./score-claims.mjs";']]]) {
    const src = read(`web/src/lib/${name}`);
    const found = src.split("\n").filter((l) => /^import /.test(l));
    check(found.length === imports.length && imports.every((i) => found.includes(i)) && !/\b(readFileSync|existsSync|process\.)/.test(src), `web/src/lib/${name}: imports or file reads changed`);
    put(name, `web/src/lib/${name}`, src);
  }
  const sa = read("web/src/lib/core/score-action.mjs");
  check(!/^import /m.test(sa) && sa.includes("export const SCORE_BANDS"), "core/score-action.mjs changed shape");
  put("core/score-action.mjs", "web/src/lib/core/score-action.mjs", sa);
  const ch = read("web/src/lib/company-history.mjs");
  check(!/^import /m.test(ch) && ch.includes("export function companyCardModel(") && ch.includes("export function factLine("), "web company-history.mjs changed shape");
  put("company-history.mjs", "web/src/lib/company-history.mjs", ch);
  const ac = read("web/src/lib/apply-checklist.mjs");
  const from = ac.indexOf("const EXPERIENCE_RE");
  const to = ac.indexOf("function containedHtmlFile(");
  check(from !== -1 && to > from, "apply-checklist.mjs: markers moved");
  const pure = ac.slice(from, to);
  check(!/\bfs\.|\bpath\.|pdfIndexEntryForReport|reportNumberFromCell/.test(pure) && pure.includes("export function pasteCopyFields("), "apply-checklist.mjs: the pure part now reads files");
  check(pure.includes("export const PORTAL_TIPS"), "apply-checklist.mjs: PORTAL_TIPS outside the slice");
  put("apply-checklist.mjs", "web/src/lib/apply-checklist.mjs (PORTAL_TIPS … pasteCopyFields)", pure);
  const rc = read("lib/role-change-compare.mjs");
  check(/^import \{ createHash \} from 'node:crypto';$/m.test(rc) && rc.includes("export function compareDescriptions(") && rc.includes("export function identityWarnings("), "lib/role-change-compare.mjs changed shape");
  put("role-change-compare.mjs", "lib/role-change-compare.mjs", rc);
  const js = read("jd-similarity.mjs");
  const a = js.indexOf("const STOP_WORDS"), b = js.indexOf("const LEVELS"), c = js.indexOf("/** Tokenize JD/CV text"), d = js.indexOf("\n}\n", js.indexOf("export function jaccardSimilarity("));
  check(a !== -1 && b > a && c > b && d > c, "jd-similarity.mjs: markers moved");
  put("jd-similarity.mjs", "jd-similarity.mjs (tokenize, jaccardSimilarity)", js.slice(a, b) + js.slice(c, d + 3));
  // Step 15: the Preparation page's checklist helpers (pure, browser-safe) and the Documents page's card title.
  const pr = read("web/src/lib/prep.mjs");
  check(!/^import /m.test(pr) && ["export function parseTaskItems(", "export function tickKey(", "export function countDone(", "export function normalizeProgress(", "export function hasOversizedTask(", "export function pickForCompany(", "export function matchesCompany(", "export const MAX_TASK_TEXT"].every((f) => pr.includes(f)), "web prep.mjs changed shape");
  put("prep.mjs", "web/src/lib/prep.mjs", pr);
  const dt = read("web/src/lib/document-title.mjs");
  const d0 = dt.indexOf("function clean("), d1 = dt.indexOf("function sameNumber("), d2 = dt.indexOf("function kindLabel("), d3 = dt.indexOf("function reportFileNumber(");
  check(d0 !== -1 && d1 > d0 && d2 > d1 && d3 > d2 && dt.slice(d2, d3).includes("export function documentDisplayTitle("), "document-title.mjs: markers moved");
  put("document-title.mjs", "web/src/lib/document-title.mjs (clean, kindLabel, documentDisplayTitle)", dt.slice(d0, d1) + dt.slice(d2, d3));
  console.log("wrote lib/pipeline/careerops/web/ (application panels, apply checklist, Role Change Radar compare, prep, document title)");
}

// ---- Skill gaps (upskill.mjs, skip-blockers.mjs, skill-extract.mjs; the web panel's skill-gaps.mjs) — upstream's own
// vocabulary, weighting and skip-blocker ranking, verbatim. upskill.mjs keeps only its pure part (yamlValueText …
// knownSkillsText, parseReportGaps … computeTargetedGaps); the tracker and file readers stay behind — the app feeds it
// the reports on the application rows (lib/pipeline/skillGaps.ts). YAML goes through the `yaml` package. ----
{
  const SK_DIR = path.join(path.dirname(OUT), "..", "..", "pipeline", "careerops", "skills");
  mkdirSync(SK_DIR, { recursive: true });
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const put = (name, rel, src) => writeFileSync(path.join(SK_DIR, name), head(rel) + src.replace(/^#!.*\n/, "").replace(/^\/\/ @ts-check\n/, ""));
  const se = read("skill-extract.mjs");
  check(!/^import /m.test(se) && se.includes("export function extractSkills("), "skill-extract.mjs changed shape");
  put("skill-extract.mjs", "skill-extract.mjs", se);
  const sb = read("skip-blockers.mjs");
  check([...sb.matchAll(/^import .* from ['"](.+?)['"];?$/gm)].every((m) => m[1] === "./skill-extract.mjs") && sb.includes("export function rankSkipBlockers(") && sb.includes("export function parseRequirementImportance("), "skip-blockers.mjs changed shape");
  put("skip-blockers.mjs", "skip-blockers.mjs", sb);
  const up = read("upskill.mjs");
  const u0 = up.indexOf("export const SCHEMA_VERSION"), u1 = up.indexOf("// Skill vocabulary + canonical");
  const u2 = up.indexOf("export function yamlValueText("), u3 = up.indexOf("/**\n * The one warning");
  const u4 = up.indexOf("// --- Machine Summary + Gap table parsing ---"), u5 = up.indexOf("// --- Main ---");
  check(u0 !== -1 && u1 > u0 && u2 > u1 && u3 > u2 && u4 > u3 && u5 > u4, "upskill.mjs: markers moved");
  const core = up.slice(u0, u1) + up.slice(u2, u3) + up.slice(u4, u5);
  check(!/\b(readFileSync|existsSync|statSync|process\.)/.test(core) && ["export function parseReportGaps(", "export function aggregateGaps(", "export function knownSkillsText(", "export function computeTargetedGaps("].every((f) => core.includes(f)), "upskill.mjs: the pure part now reads files or lost a function");
  check(/loadYaml\(/.test(core) && /machineSummarySection\(/.test(core) && /parseRequirementImportance\(/.test(core), "upskill.mjs: the pure part's dependencies changed");
  const imports = 'import { parse as parseYaml } from "yaml";\nimport { machineSummarySection } from "../web/machine-summary-section.mjs";\nimport { extractSkills } from "./skill-extract.mjs";\nimport { parseRequirementImportance } from "./skip-blockers.mjs";\n// lib/yaml-document.mjs loadYaml: empty or comment-only text is an empty document (null); malformed YAML throws.\nconst loadYaml = (text) => (String(text ?? "").split("\\n").some((l) => l.trim() !== "" && !l.trim().startsWith("#")) ? parseYaml(String(text)) : null);\nexport { extractSkills };\n';
  put("upskill-core.mjs", "upskill.mjs (SCHEMA_VERSION, yamlValueText … knownSkillsText, parseReportGaps … computeTargetedGaps)", imports + core);
  const sg = read("web/src/lib/skill-gaps.mjs");
  check(!/^import /m.test(sg) && sg.includes("export function skillGapModel(") && sg.includes("export function blockerText("), "web skill-gaps.mjs changed shape");
  put("skill-gaps.mjs", "web/src/lib/skill-gaps.mjs", sg);
  console.log("wrote lib/pipeline/careerops/skills/ (upskill core, skill vocabulary, skip blockers, panel model)");
}

// ---- Step 24: jd-skill-gap.mjs (modes/pdf.md Step 4) — the zero-LLM per-posting skill-gap check: the JD's explicit
// requirements classified against the CV as existing / supported by the resume / gap, with the low-confidence and
// partial-coverage diagnoses. Verbatim with lib/cv-markdown.mjs and lib/cv-section-aliases.mjs; verify-cv-facts.mjs's
// collapseMarkdownLinks (with blankSpan) is sliced in. Only the CLI (cv.md read, argv, printing) stays behind. ----
{
  const SK_DIR = path.join(path.dirname(OUT), "..", "..", "pipeline", "careerops", "skills");
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const put = (name, rel, src) => writeFileSync(path.join(SK_DIR, name), head(rel) + src.replace(/^#!.*\n/, "").replace(/^\/\/ @ts-check\n/, ""));
  const al = read("lib/cv-section-aliases.mjs");
  check(!/^import /m.test(al) && al.includes("export function aliasSectionKey("), "lib/cv-section-aliases.mjs changed shape");
  put("cv-section-aliases.mjs", "lib/cv-section-aliases.mjs", al);
  const cm = read("lib/cv-markdown.mjs");
  const cmImports = [...cm.matchAll(/^import .* from ['"](.+?)['"];?$/gm)].map((m) => m[1]);
  check(cmImports.length === 1 && cmImports[0] === "./cv-section-aliases.mjs" && cm.includes("export function parseCompanyHeading("), "lib/cv-markdown.mjs changed shape");
  put("cv-markdown.mjs", "lib/cv-markdown.mjs", cm);
  const vf = read("verify-cv-facts.mjs");
  const c0 = vf.indexOf("/**\n * Reduce markdown links to their visible text"), c1 = vf.indexOf("\n}\n", vf.indexOf("export function collapseMarkdownLinks(")) + 3;
  const b0 = vf.indexOf("function blankSpan(span) {"), b1 = vf.indexOf("\n}\n", b0) + 3;
  check(c0 !== -1 && c1 > c0 && b0 !== -1 && b1 > b0, "verify-cv-facts.mjs: collapseMarkdownLinks / blankSpan moved");
  const collapse = vf.slice(c0, c1), blank = vf.slice(b0, b1);
  check(!/\b(readFileSync|existsSync|process\.)/.test(collapse) && /blankSpan\(/.test(collapse), "verify-cv-facts.mjs: collapseMarkdownLinks changed its dependencies");
  const jg = read("jd-skill-gap.mjs");
  const importsUp = "import { readFileSync, existsSync } from 'fs';\nimport { canonicalize, extractSkills, SKILL_PATTERN } from './skill-extract.mjs';\nimport { isMainModule } from './lib/is-main-module.mjs';\nimport { join } from 'path';\nimport { getCareerOpsRoot } from './path-resolver.mjs';\nimport { normalizePandocLine, parseCompanyHeading, toPlainText } from './lib/cv-markdown.mjs';\nimport { aliasSectionKey } from './lib/cv-section-aliases.mjs';\nimport { collapseMarkdownLinks } from './verify-cv-facts.mjs';\n";
  check(jg.includes(importsUp), "jd-skill-gap.mjs imports changed");
  const j0 = jg.indexOf("// ── JD skill extraction"), j1 = jg.indexOf("// ── CLI ──");
  check(j0 !== -1 && j1 > j0, "jd-skill-gap.mjs: markers moved");
  const jbody = jg.slice(j0, j1);
  check(!/\b(readFileSync|existsSync|process\.|CV_PATH)/.test(jbody) && ["function classifySkillGaps(", "function diagnoseExtraction(", "function diagnoseCoverage(", "function splitSkillsSection(", "export { extractJdSkills,"].every((f) => jbody.includes(f)), "jd-skill-gap.mjs: the pure part reads files or lost a function");
  const jimports = 'import { canonicalize, extractSkills, SKILL_PATTERN } from "./skill-extract.mjs";\nimport { normalizePandocLine, parseCompanyHeading, toPlainText } from "./cv-markdown.mjs";\nimport { aliasSectionKey } from "./cv-section-aliases.mjs";\n// verify-cv-facts.mjs collapseMarkdownLinks and its blankSpan, verbatim.\n';
  put("jd-skill-gap.mjs", "jd-skill-gap.mjs (the pure part; verify-cv-facts.mjs collapseMarkdownLinks)", jimports + collapse + "\n" + blank + "\n" + jbody + "export { splitSkillsSection };\n");
  console.log("wrote lib/pipeline/careerops/skills/ (jd-skill-gap, cv-markdown, cv-section-aliases)");
}

// ---- Step 25: verify-cv-facts.mjs — the CV fact gate generate-pdf.mjs and build-cv-latex.mjs run before a CV is
// written: every metric, employer, title, tool, scope and association in the generated document must be backed by
// cv.md / article-digest.md (or config/cv-facts.json's allow lists). Verbatim, everything above the CLI; its file reads
// go to an in-memory file set the app fills (setFactFiles), node's crypto hash to lib/pdf/sha256.mjs, so it runs in the
// browser. lib/cv-payload-facts.mjs (the LaTeX payload's audit surface) verbatim. ----
{
  const VF_DIR = path.join(path.dirname(OUT), "..", "..", "pdf", "careerops", "facts");
  mkdirSync(VF_DIR, { recursive: true });
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const vf = read("verify-cv-facts.mjs");
  const upImports = "import { createHash } from 'crypto';\nimport { existsSync, readFileSync } from 'fs';\nimport { isAbsolute, join, basename } from 'path';\nimport { fileURLToPath } from 'url';\nimport { isMainModule } from './lib/is-main-module.mjs';\nimport { getCareerOpsRoot } from './path-resolver.mjs';\nimport { findExperienceSections, headingText, boldLineText, toPlainText, normalizePandocLine, isExperienceHeading } from './lib/cv-markdown.mjs';\n";
  check(vf.includes(upImports), "verify-cv-facts.mjs imports changed");
  const v0 = vf.indexOf(upImports) + upImports.length, v1 = vf.indexOf("/** Parse the fact-validator command-line arguments. */");
  check(v1 > v0, "verify-cv-facts.mjs: CLI marker moved");
  const body = vf.slice(v0, v1);
  check(!/\b(Buffer|__dirname|import\.meta|require\(|fileURLToPath\(|isMainModule\()/.test(body), "verify-cv-facts.mjs: the gate now needs node beyond files, paths and a hash");
  for (const f of ["export function verifyFacts(", "export function assertFacts(", "export function loadFactConfig(", "export function withheldEntries(", "export function factSourceAdvice(", "export function collapseMarkdownLinks("]) check(body.includes(f), `verify-cv-facts.mjs lost ${f}`);
  const shim = `import { sha256Hex } from "../../sha256.mjs";
import { findExperienceSections, headingText, boldLineText, toPlainText, normalizePandocLine, isExperienceHeading } from "../../../pipeline/careerops/skills/cv-markdown.mjs";
// ---- The app's shim for node's fs / path / crypto: the gate reads its sources from an in-memory file set. ----
const FILES = new Map();
/** The files the gate may read, by path relative to the data root ("cv.md", "article-digest.md", "config/cv-facts.json"). */
export function setFactFiles(files) { FILES.clear(); for (const [name, text] of Object.entries(files)) if (typeof text === "string") FILES.set(join("/", name), text); }
const existsSync = (p) => FILES.has(p);
const readFileSync = (p) => { if (!FILES.has(p)) throw new Error(\`ENOENT: \${p}\`); return FILES.get(p); };
const isAbsolute = (p) => p.startsWith("/");
const join = (...parts) => parts.join("/").replace(/\\/+/g, "/");
const basename = (p) => p.split("/").pop();
const getCareerOpsRoot = () => "/";
const process = { cwd: () => "/" };
const createHash = () => { let text = ""; const h = { update: (t) => { text += t; return h; }, digest: () => sha256Hex(text) }; return h; };
export { existsSync as factFileExists, readFileSync as factFileRead }; // cv-voice.mjs reads the same file set
`;
  writeFileSync(path.join(VF_DIR, "verify-cv-facts.mjs"), head("verify-cv-facts.mjs (everything above the CLI)") + shim + body);
  const pf = read("lib/cv-payload-facts.mjs");
  check(pf.includes("import { hasRequiredFields } from './cv-payload-schema.mjs';") && pf.includes("export function latexPayloadFactHtml("), "lib/cv-payload-facts.mjs changed shape");
  writeFileSync(path.join(VF_DIR, "cv-payload-facts.mjs"), head("lib/cv-payload-facts.mjs") + pf.replace("'./cv-payload-schema.mjs'", "'../latex/cv-payload-schema.mjs'"));
  // Step 26: cv-voice.mjs — the voice check generate-pdf.mjs / generate-latex.mjs run beside the fact gate (banned
  // stock phrases block, long dashes warn). Verbatim; its two file reads go to the same in-memory file set.
  const cv = read("cv-voice.mjs");
  const cvImports = "import { existsSync, readFileSync } from 'node:fs';\nimport { join } from 'node:path';\nimport { metricClaims, stripMarkup } from './verify-cv-facts.mjs';\n";
  check(cv.startsWith(cvImports) && cv.includes("export function voiceIssues(") && cv.includes("export function candidateOwnWords("), "cv-voice.mjs changed shape");
  writeFileSync(path.join(VF_DIR, "cv-voice.mjs"), head("cv-voice.mjs") + 'import { metricClaims, stripMarkup, factFileExists as existsSync, factFileRead as readFileSync } from "./verify-cv-facts.mjs";\nconst join = (...parts) => parts.join("/").replace(/\\/+/g, "/");\n' + cv.slice(cvImports.length));
  console.log("wrote lib/pdf/careerops/facts/ (verify-cv-facts, cv-payload-facts, cv-voice)");
}

// ---- CV upload (web /cv › Upload PDF / TeX: api/cv/ingest's prompt, lib/cv/{upload,readiness}.mjs, lib/cv/quality.ts) —
// verbatim. The ingest prompt is the route's own fallback, which is what upstream runs: modes/cv-ingest.md does not exist
// (checked — when it lands, this stops and the mode file must be vendored instead). ----
{
  const CV_DIR = path.join(path.dirname(OUT), "..", "..", "pipeline", "careerops", "cv");
  mkdirSync(CV_DIR, { recursive: true });
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream code, verbatim.\n`;
  const put = (name, rel, src) => writeFileSync(path.join(CV_DIR, name), head(rel) + src.replace(/^\/\/ @ts-check\n/, ""));
  check(!existsSync(path.join(root, "modes", "cv-ingest.md")), "modes/cv-ingest.md now exists — the ingest route reads it first; vendor it");
  const rt = read("web/src/app/api/cv/ingest/route.ts");
  const i0 = rt.indexOf("function ingestPrompt("), i1 = rt.indexOf("const FILE_SRC");
  check(i0 !== -1 && i1 > i0 && rt.slice(i0, i1).includes("const TEXT_SRC") && rt.includes("<<cv:start>>"), "api/cv/ingest/route.ts: ingestPrompt / TEXT_SRC moved");
  const prompt = rt.slice(i0, i1).replace(/^function ingestPrompt\(source: string\): string \{/m, "export function ingestPrompt(source) {").replace(/^const TEXT_SRC = \(t: string\) =>/m, "export const TEXT_SRC = (t) =>");
  check(prompt.includes("export function ingestPrompt(source) {") && prompt.includes("export const TEXT_SRC = (t) =>"), "ingestPrompt / TEXT_SRC signatures changed");
  put("ingest-prompt.mjs", "web/src/app/api/cv/ingest/route.ts (ingestPrompt, TEXT_SRC; modes/cv-ingest.md absent upstream)", "// readCanonicalMode(): modes/cv-ingest.md — absent upstream (checked by the sync), so the route's fallback is what runs.\nconst readCanonicalMode = () => null;\n\n" + prompt);
  for (const rel of ["web/src/lib/cv/upload.mjs", "web/src/lib/cv/readiness.mjs", "web/src/lib/cv/quality.ts"]) {
    const src = read(rel);
    check(!/^import /m.test(src), `${rel} has imports`);
    put(rel.split("/").pop(), rel, src);
  }
  console.log("wrote lib/pipeline/careerops/cv/ (CV ingest prompt, upload, readiness, stream parser)");
}

// ---- Explore › AI hunt (web /api/explore/ai, lib/explore-ai.ts) — the route's OUTPUT_CONTRACT and dedup lines, and the
// client's <<offer:…>> stream parser with its two helpers (stream-parse.mjs, core/url-key.mjs), verbatim. The parser's
// one type import (DiscoveredOffer, from lib/explore.ts) is replaced by the type itself. ----
{
  const AI_DIR = path.join(path.dirname(OUT), "..", "..", "discover", "careerops", "web");
  mkdirSync(path.join(AI_DIR, "core"), { recursive: true });
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream code, verbatim.\n`;
  const put = (name, rel, src) => writeFileSync(path.join(AI_DIR, name), head(rel) + src.replace(/^\/\/ @ts-check\n/, ""));
  const rt = read("web/src/app/api/explore/ai/route.ts");
  const c0 = rt.indexOf("const OUTPUT_CONTRACT = `"), c1 = rt.indexOf("`;", c0);
  check(c0 !== -1 && c1 > c0 && rt.includes('fs.readFileSync(path.join(resolveCodeRoot(process.cwd(), process.env), "modes", "discover.md"), "utf8")') && rt.includes("const prompt = `${mode}${OUTPUT_CONTRACT}${memoryLine}${knownBlock}\\n\\n--- USER INTENT ---\\n${query}\\n`;"), "api/explore/ai/route.ts: prompt assembly changed");
  const dd = read("web/src/lib/core/discover.ts");
  check(dd.includes("Companies already in the user's pipeline/tracker (don't re-propose these): ${compList.join(\", \")}.") && dd.includes("slice(0, 120)") && dd.includes("slice(0, 60)"), "lib/core/discover.ts: dedup lines changed");
  put("ai-hunt.mjs", "web/src/app/api/explore/ai/route.ts (OUTPUT_CONTRACT, prompt assembly) + web/src/lib/core/discover.ts (assembleDedupContext lines)",
    "export " + rt.slice(c0, c1 + 2) + `

/** assembleDedupContext()'s lines (lib/core/discover.ts), from the pipeline's companies and roles and the known-URL count. */
export function dedupLines(companiesIn, rolesIn, urlCount) {
  const companies = new Set(companiesIn.map((c) => String(c ?? "").trim()).filter(Boolean));
  const roles = new Set(rolesIn.map((r) => String(r ?? "").trim()).filter(Boolean));
  const compList = [...companies].filter(Boolean).slice(0, 120);
  const roleList = [...roles].filter(Boolean).slice(0, 60);
  const lines = [];
  if (compList.length) lines.push(\`Companies already in the user's pipeline/tracker (don't re-propose these): \${compList.join(", ")}.\`);
  if (roleList.length) lines.push(\`Roles already tracked: \${roleList.join(", ")}.\`);
  lines.push(\`(\${urlCount} posting URLs are already known and will be auto-filtered, so don't worry about matching exact URLs — just skip the companies above.)\`);
  return lines;
}

/**
 * The route's prompt tail after the mode and contract: memory, the dedup block, the intent.
 * @param {{ memory?: string, lines?: string[], query: string }} o
 */
export function huntTail({ memory = "", lines = [], query }) {
  const memoryLine = memory.trim() ? \`\\n\\nWHAT YOU KNOW ABOUT THE USER (persistent memory):\\n\${memory.trim()}\` : "";
  const knownBlock = lines.length ? \`\\n\\n--- ALREADY KNOWN (dedup — do NOT propose these) ---\\n\${lines.join("\\n")}\` : "";
  return \`\${memoryLine}\${knownBlock}\\n\\n--- USER INTENT ---\\n\${query}\\n\`;
}
`);
  const sp = read("web/src/lib/stream-parse.mjs");
  check(!/^import /m.test(sp) && sp.includes("export function pendingOpenerLen("), "stream-parse.mjs changed shape");
  put("stream-parse.mjs", "web/src/lib/stream-parse.mjs", sp);
  const uk = read("web/src/lib/core/url-key.mjs");
  check(!/^import /m.test(uk) && uk.includes("export function normalizeUrl("), "web core/url-key.mjs changed shape");
  put("core/url-key.mjs", "web/src/lib/core/url-key.mjs", uk);
  const ea = read("web/src/lib/explore-ai.ts");
  const typeImport = 'import type { DiscoveredOffer } from "./explore";\n';
  check(ea.includes(typeImport) && ea.includes('from "./stream-parse.mjs";') && ea.includes('from "./core/url-key.mjs";') && ea.includes("export function makeAiStreamParser("), "explore-ai.ts imports changed");
  put("explore-ai.ts", "web/src/lib/explore-ai.ts (DiscoveredOffer inlined)", ea.replace(typeImport, "type DiscoveredOffer = { url: string; company: string; title: string; location: string; postedAt: string; ats: string; source: string; verification?: string; why?: string; postedHint?: string; confidence?: \"low\" | \"medium\" | \"high\" };\n"));
  console.log("wrote lib/discover/careerops/web/ (AI hunt contract, stream parser)");
}

// ---- analyze-patterns.mjs, the report-reading signals: parseReport (fed the report's text instead of a path), the
// blocker / discard-reason / tech-stack signals (buildPatternSignals), the role-family interview rate with its Wilson
// intervals, and funnel-stages.mjs — verbatim slices; the tracker and file readers stay behind. ----
{
  const PA_DIR = path.join(path.dirname(OUT), "..", "..", "analytics", "careerops");
  mkdirSync(PA_DIR, { recursive: true });
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const fs_ = read("funnel-stages.mjs");
  check(!/^import /m.test(fs_) && fs_.includes("export function parseStatusLogStages(") && fs_.includes("export function recoverFunnelStages("), "funnel-stages.mjs changed shape");
  writeFileSync(path.join(PA_DIR, "funnel-stages.mjs"), head("funnel-stages.mjs") + fs_);
  const ap = read("analyze-patterns.mjs");
  const cut = (from, to) => { const a = ap.indexOf(from), b = ap.indexOf(to, a + 1); check(a !== -1 && b > a, `analyze-patterns.mjs: "${from}" … "${to}" moved`); return ap.slice(a, b); };
  const fieldsStart = ap.indexOf("const MACHINE_SUMMARY_FIELDS = new Set([");
  const fields = ap.slice(fieldsStart, ap.indexOf("]);", fieldsStart) + 4);
  check(fieldsStart !== -1 && fields.endsWith("]);\n"), "analyze-patterns.mjs: MACHINE_SUMMARY_FIELDS moved");
  const report = cut("const REPORT_URL_RE", "// --- Classify remote policy");
  const readLine = "  const raw = readTextIfExists(reportPath);\n";
  check(report.includes("function parseReport(reportPath) {\n" + readLine), "analyze-patterns.mjs: parseReport no longer starts with its file read");
  const vocab = cut("/**\n * Canonical discard-reason ids", "// Spelling only: case, surrounding whitespace");
  check(vocab.includes("loadYaml(readFileSync(file, 'utf8'))") && vocab.includes("file = DISCARD_REASONS_FILE"), "analyze-patterns.mjs: loadDiscardReasonVocabulary changed its read");
  check(/^let MIN_VENDOR_N = 8;$/m.test(ap), "analyze-patterns.mjs: MIN_VENDOR_N default moved");
  const tp = read("tracker-parse.mjs");
  const viaFn = "export function normalizeVia(name) {\n  return normalizeTextKey(name);\n}\n";
  check(tp.includes(viaFn), "tracker-parse.mjs: normalizeVia changed");
  const yml = read("templates/discard-reasons.yml");
  check(/^reasons:$/m.test(yml), "templates/discard-reasons.yml changed shape");
  const parts = [
    `// templates/discard-reasons.yml, verbatim.\nconst DISCARD_REASONS_YML = ${JSON.stringify(yml)};\n// tracker-parse.mjs normalizeVia, verbatim; analyze-patterns' --min-vendor-n default.\n${viaFn.replace("export ", "")}const MIN_VENDOR_N = 8;\n`,
    fields,
    cut("function discardableBase(", "// Sample floors"),
    cut("const SUBMITTED_STATUSES = new Set(", "// Print order for the CONVERSION FUNNEL"),
    cut("function normalizeList(", "// --- Via channel analysis"),
    // Step 23: the Via channel analysis (agency vs direct advance rates), fed by the row's Machine Summary `via`.
    cut("// --- Via channel analysis", "// --- Tech-stack-gap extraction"),
    cut("// --- Tech-stack-gap extraction", "/**\n * Run the in-process self-test"),
    // The one change: parseReport takes the report's text, not a path to read.
    report.replace(readLine, "  const raw = typeof reportPath === 'string' ? reportPath : null; // the app passes the report's text\n"),
    cut("export function extractBlockerType(", "// The vocabulary ships with the code"),
    // Step 23: predicted discard reasons (#2785). The vocabulary is templates/discard-reasons.yml, embedded below
    // instead of read from disk; loadDiscardReasonVocabulary parses that text with upstream's own body.
    vocab.replace("loadYaml(readFileSync(file, 'utf8'))", "loadYaml(file)").replace("file = DISCARD_REASONS_FILE", "file = DISCARD_REASONS_YML"),
    cut("// Spelling only: case, surrounding whitespace", "/**\n * Build the blocker, discard-reason, and technology signals"),
    cut("/**\n * Build the blocker, discard-reason, and technology signals", "// --- Main analysis ---"),
    cut("// --- Interview rate by role family", "export function analyze("),
  ];
  const body = parts.join("\n");
  check(!/\b(readFileSync|existsSync|readTextIfExists\(|process\.|CAREER_OPS)/.test(body), "analyze-patterns.mjs: a slice now reads files");
  for (const fn of ["function buildPatternSignals(", "export function buildRoleFamilyInterviewRate(", "export function extractTechMentions(", "export function extractBlockerType(", "function parseReport(", "export function roleFamilyOf(", "export function buildPredictedDiscardReasonSignals(", "function buildViaChannelAnalysis(", "export function loadDiscardReasonVocabulary("]) check(body.includes(fn), `analyze-patterns.mjs lost ${fn}`);
  const imports = 'import { parse as parseYaml } from "yaml";\nimport { machineSummarySection } from "../../pipeline/careerops/web/machine-summary-section.mjs";\nimport { parseStatusLogStages, recoverFunnelStages } from "./funnel-stages.mjs";\nimport { normalizeTextKey } from "../../discover/careerops/dedup.mjs";\n// lib/yaml-document.mjs loadYaml: empty or comment-only text is an empty document (null); malformed YAML throws.\nconst loadYaml = (text) => (String(text ?? "").split("\\n").some((l) => l.trim() !== "" && !l.trim().startsWith("#")) ? parseYaml(String(text)) : null);\n';
  writeFileSync(path.join(PA_DIR, "patterns-report.mjs"), head("analyze-patterns.mjs (MACHINE_SUMMARY_FIELDS, parseReport, tech / blocker / discard signals, role-family interview rate)") + imports + body + "\nexport { parseReport, buildPatternSignals, buildViaChannelAnalysis, SUBMITTED_STATUSES, ADVANCED_STATUSES };\n");
  console.log("wrote lib/analytics/careerops/ (analyze-patterns report signals, funnel stages)");
}

// ---- Shell (step 19): the command palette's items and ranking (command-palette.mjs, company-presentation.mjs), company
// logos (company.ts; core/company-domains.mjs with ascii-fold.mjs; core/logo-fetch.mjs's lookup — its disk cache stays
// behind, the CDN caches instead), and the setup banner's dismiss rule (home/setup-banner.mjs) — verbatim. ----
{
  const SH_DIR = path.join(path.dirname(OUT), "..", "..", "shell", "careerops");
  mkdirSync(path.join(SH_DIR, "core"), { recursive: true });
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream code, verbatim.\n`;
  const put = (name, rel, src) => writeFileSync(path.join(SH_DIR, name), head(rel) + src.replace(/^\/\/ @ts-check\n/, ""));
  const imports = (src) => [...src.matchAll(/^import .* from ["'](.+?)["'];?$/gm)].map((m) => m[1]);
  const files = [
    ["command-palette.mjs", "web/src/lib/command-palette.mjs", ["./company-presentation.mjs"], ["export function paletteItems(", "export function rankPalette("]],
    ["company-presentation.mjs", "web/src/lib/company-presentation.mjs", [], ["export function companyPresentation(", "export function companySearchText("]],
    ["company.ts", "web/src/lib/company.ts", [], ["export function curatedCompanyDomain(", "export function companyInitials(", "export function monogramHue("]],
    ["core/company-domains.mjs", "web/src/lib/core/company-domains.mjs", ["./ascii-fold.mjs"], ["export function companyDomains("]],
    ["core/ascii-fold.mjs", "web/src/lib/core/ascii-fold.mjs", [], ["export function asciiFold("]],
    ["setup-banner.mjs", "web/src/lib/home/setup-banner.mjs", [], ["export function setupBannerDismissKey(", "export function bannerStaysDismissed(", "export const SETUP_BANNER_KEY"]],
  ];
  for (const [name, rel, deps, must] of files) {
    const src = read(rel);
    check(JSON.stringify(imports(src)) === JSON.stringify(deps), `${rel} imports changed: ${imports(src).join(", ")}`);
    for (const m of must) check(src.includes(m), `${rel} lost ${m}`);
    put(name, rel, src);
  }
  const lf = read("web/src/lib/core/logo-fetch.mjs");
  const l0 = lf.indexOf("// A 200 this small"), l1 = lf.indexOf("/**\n * Write a lookup");
  check(l0 !== -1 && l1 > l0 && lf.slice(l0, l1).includes("export async function resolveLogo(") && !/\bfs\.|\bpath\./.test(lf.slice(l0, l1)), "core/logo-fetch.mjs: lookup slice moved");
  put("core/logo-fetch.mjs", "web/src/lib/core/logo-fetch.mjs (fetchFavicon, resolveLogo — the disk cache stays behind)", lf.slice(l0, l1));
  console.log("wrote lib/shell/careerops/ (command palette, company logos, setup banner)");
}

// ---- LaTeX (step 20): build-cv-latex.mjs's section builders (a verbatim slice), lib/latex-escape.mjs, lib/latex-content.mjs
// (the slot reader and patcher behind extract-/patch-latex-content.mjs), lib/cv-payload-schema.mjs, cv-sections-core.mjs,
// and the two .tex templates as text. The CLIs' file handling, the CV fact gate and the TeX engine stay behind: the app
// writes the .tex and the member compiles it (Overleaf, or tectonic locally). ----
{
  const LX_DIR = path.join(path.dirname(OUT), "..", "..", "pdf", "careerops", "latex");
  mkdirSync(LX_DIR, { recursive: true });
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const put = (name, rel, src) => writeFileSync(path.join(LX_DIR, name), head(rel) + src.replace(/^\/\/ @ts-check\n/, ""));
  const imports = (src) => [...src.matchAll(/^import .* from ["'](.+?)["'];?$/gm)].map((m) => m[1]);
  for (const [name, rel, deps, must] of [
    ["latex-escape.mjs", "lib/latex-escape.mjs", [], ["export function escapeLatex(", "export function sanitizeUrl("]],
    ["latex-content.mjs", "lib/latex-content.mjs", ["./latex-escape.mjs"], ["export function buildManifest(", "export function applyPatches(", "export const UNSUPPORTED_HINT"]],
    ["cv-payload-schema.mjs", "lib/cv-payload-schema.mjs", [], ["export function validatePayload(", "export function hasRequiredFields(", "export function hasText("]],
    ["cv-sections-core.mjs", "cv-sections-core.mjs", [], ["export function stripEmptySections("]],
  ]) {
    const src = read(rel);
    check(JSON.stringify(imports(src)) === JSON.stringify(deps), `${rel} imports changed: ${imports(src).join(", ")}`);
    for (const m of must) check(src.includes(m), `${rel} lost ${m}`);
    put(name, rel, src);
  }
  const b = read("build-cv-latex.mjs");
  const b0 = b.indexOf("const PLACEHOLDER_RE"), b1 = b.indexOf("async function main()");
  check(b0 !== -1 && b1 > b0, "build-cv-latex.mjs: builder slice moved");
  const builders = b.slice(b0, b1);
  for (const f of ["function buildEducation(", "function buildExperience(", "function buildProjects(", "function buildAwards(", "function buildSkills(", "function escapeLatexBullet("]) check(builders.includes(f), `build-cv-latex.mjs lost ${f}`);
  check(!/\b(readFile|writeFile|existsSync|process\.)/.test(builders), "build-cv-latex.mjs: the builder slice now reads files");
  // The substitution keys main() fills; the app's render (lib/pdf/latex.ts) fills the same ones.
  const subs = b.slice(b.indexOf("const substitutions = {"), b.indexOf("};", b.indexOf("const substitutions = {")));
  const keys = [...subs.matchAll(/^\s{4}([A-Z_]+):/gm)].map((m) => m[1]);
  check(JSON.stringify(keys) === JSON.stringify(["NAME", "PAPER", "CONTACT_LINE", "EMAIL_URL", "EMAIL_DISPLAY", "LINKEDIN_URL", "LINKEDIN_DISPLAY", "GITHUB_URL", "GITHUB_DISPLAY", "EDUCATION", "EXPERIENCE", "PROJECTS", "AWARDS", "SKILLS"]), `build-cv-latex.mjs: substitution keys changed (${keys.join(", ")}) — update lib/pdf/latex.ts`);
  put("build-cv-latex.mjs", "build-cv-latex.mjs (PLACEHOLDER_RE … buildSkills)",
    'import { escapeLatex, sanitizeUrl } from "./latex-escape.mjs";\nimport { hasRequiredFields, hasText } from "./cv-payload-schema.mjs";\n' + builders.replace(/^const PLACEHOLDER_RE/m, "export const PLACEHOLDER_RE") + "\nexport { escapeLatexBullet, buildEducation, buildExperience, buildProjects, buildAwards, buildSkills };\n");
  const tpl = { base: read("templates/cv-template.tex"), cjk: read("templates/cv-template.cjk.tex") };
  for (const [k, t] of Object.entries(tpl)) check(["{{NAME}}", "{{PAPER}}", "{{EXPERIENCE}}", "{{SKILLS}}"].every((p) => t.includes(p)), `templates/cv-template${k === "cjk" ? ".cjk" : ""}.tex lost a placeholder`);
  writeFileSync(path.join(LX_DIR, "templates.generated.ts"), `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops templates/cv-template.tex, templates/cv-template.cjk.tex @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama.\nexport const LATEX_TEMPLATES = ${JSON.stringify(tpl)} as const;\n`);
  console.log("wrote lib/pdf/careerops/latex/ (LaTeX builders, escaping, slot patcher, templates)");
}

// ---- Step 21: the company card's posting-churn axis — detect-reposts.mjs's detector (daysBetween, companyKey,
// isKeyLookup, titleIdentityKey, detectReposts … buildRepostCluster), normalizeCompanyName (invite-match.mjs) with the
// LEGAL_SUFFIXES / GENERIC_DESCRIPTORS it reads (tracker-utils.mjs), and company-history.mjs computePostingChurn —
// verbatim slices; the scan-history reader and its retention pass stay behind. ----
{
  const RP_DIR = path.join(path.dirname(OUT), "..", "..", "pipeline", "careerops", "web");
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const cutOf = (rel) => { const src = read(rel); return (from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a + 1); check(a !== -1 && b > a, `${rel}: "${from}" … "${to}" moved`); return src.slice(a, b); }; };
  const tu = cutOf("tracker-utils.mjs"), im = cutOf("invite-match.mjs"), dr = cutOf("detect-reposts.mjs"), ch = cutOf("company-history.mjs");
  const parts = [
    tu("export const LEGAL_SUFFIXES = [", "const CORPORATE_FORM_WORDS"),
    im("export function normalizeCompanyName(", "/**\n * Token-overlap similarity"),
    dr("const DEFAULT_WINDOW_DAYS", "const KNOWN_FLAGS"),
    dr("function daysBetween(", "// --- Parse scan-history.tsv ---"),
    dr("export function companyKey(", "// Companies the user has marked"),
    dr("export function isKeyLookup(", "function loadScanHistory("),
    dr("export function detectReposts(", "// --- Summary mode ---"),
    ch("export function computePostingChurn(", "// --- Full aggregation"),
  ];
  const body = parts.join("\n");
  check(!/\b(readFileSync|existsSync|writeFileSync|process\.|getCareerOpsRoot)/.test(body), "repost slices now read files");
  for (const f of ["export function detectReposts(", "export function titleIdentityKey(", "export function sourceHost(", "export function computePostingChurn(", "export function normalizeCompanyName(", "MIN_REPOST_SPAN_DAYS"]) check(body.includes(f), `repost slices lost ${f}`);
  writeFileSync(path.join(RP_DIR, "detect-reposts.mjs"), head("detect-reposts.mjs (detector), invite-match.mjs normalizeCompanyName, tracker-utils.mjs LEGAL_SUFFIXES / GENERIC_DESCRIPTORS, company-history.mjs computePostingChurn") + body);
  console.log("wrote lib/pipeline/careerops/web/detect-reposts.mjs (posting-churn axis)");
}

// ---- Step 22: paste an invite or rejection (invite-match.mjs) — the extractors, classifier, matcher, clarification
// draft, analyzeInvite and the --apply confidence gate (selectApplyTarget), as verbatim slices; with lib/invite-evidence.mjs,
// lib/parse-date.mjs and tracker-parse.mjs's REQ_NUMBER_RE / extractReqNumber. The tracker and report readers stay
// behind: the app always passes the rows and the report reader, and four names those defaults touch are stubbed. ----
{
  const IM_DIR = path.join(path.dirname(OUT), "..", "..", "pipeline", "careerops", "web");
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const imports = (src) => [...src.matchAll(/^import .* from ["'](.+?)["'];?$/gm)].map((m) => m[1]);
  for (const [name, rel] of [["invite-evidence.mjs", "lib/invite-evidence.mjs"], ["parse-date.mjs", "lib/parse-date.mjs"]]) {
    const src = read(rel);
    check(imports(src).length === 0, `${rel} has imports now`);
    writeFileSync(path.join(IM_DIR, name), head(rel) + src.replace(/^\/\/ @ts-check\n/, ""));
  }
  const tp = read("tracker-parse.mjs");
  const r0 = tp.indexOf("export const REQ_NUMBER_RE"), r1 = tp.indexOf("\n}\n", tp.indexOf("export function extractReqNumber(")) + 3;
  check(r0 !== -1 && r1 > r0, "tracker-parse.mjs: REQ_NUMBER_RE / extractReqNumber moved");
  const im = read("invite-match.mjs");
  const cut = (from, to) => { const a = im.indexOf(from), b = im.indexOf(to, a + 1); check(a !== -1 && b > a, `invite-match.mjs: "${from}" … "${to}" moved`); return im.slice(a, b); };
  const parts = [
    cut("const STATUS_PRIORITY = {", "function loadTracker("),
    cut("/**\n * Core matcher:", "function readReportHeader("),
    cut("/**\n * Build the pre-interview clarification", "/**\n * Advance a single tracker row"),
    cut("const CLOSED_STATUSES = new Set(", "// --- Summary mode ---"),
  ];
  const body = parts.join("\n");
  check(!/\b(readFileSync|existsSync|execFileSync|process\.)/.test(body), "invite-match.mjs: a slice now reads files or spawns");
  check(body.includes("const CLOSED_STATUSES") && body.includes("export function formatInviteNote("), "invite-match.mjs: CLOSED_STATUSES / formatInviteNote outside the slices");
  for (const f of ["export function analyzeInvite(", "export function matchInvite(", "export function classifyEmail(", "export function selectApplyTarget(", "export function buildClarificationDraft(", "export function extractConstraints("]) check(body.includes(f), `invite-match.mjs lost ${f}`);
  check(/trackerRows \?\? loadTracker\(\)/.test(body) && /options\.readReport \?\? \(r => readReportHeader\(r\.report, \[dirname\(APPS_FILE\), CAREER_OPS\]\)\)/.test(body), "invite-match.mjs: analyzeInvite's defaults changed — revisit the stubs");
  const stubs = "// The CLI's file-backed defaults, never reached: the app always passes the rows and options.readReport.\nconst loadTracker = () => [];\nconst readReportHeader = () => '';\nconst APPS_FILE = '';\nconst CAREER_OPS = '';\nconst dirname = (p) => p;\n";
  writeFileSync(path.join(IM_DIR, "invite-match.mjs"), head("invite-match.mjs (extractors, classifyEmail, matchInvite, clarification draft, analyzeInvite, selectApplyTarget) + tracker-parse.mjs REQ_NUMBER_RE / extractReqNumber")
    + 'import { LEGAL_SUFFIXES, GENERIC_DESCRIPTORS } from "./detect-reposts.mjs";\nimport { inviteEvidence } from "./invite-evidence.mjs";\nimport { parseDate } from "./parse-date.mjs";\n' + stubs + tp.slice(r0, r1) + "\n" + body);
  console.log("wrote lib/pipeline/careerops/web/invite-match.mjs (invite / rejection matcher)");
}

// ---- Step 34: closing-soon.mjs — the closing-date reader (markers "closes", "closing date", "deadline", "apply by"; ISO,
// "Mon D, YYYY", "Mon D" with the 60-day rollover, unambiguous MM/DD/YYYY; everything else unparsed, never guessed),
// verbatim. computeClosingSoon's walk over the rows lives in lib/pipeline/closingSoon.ts (the app's rows, not tracker
// Markdown); the states lookup, the jds/ reader and the CLI stay behind. ----
{
  const CS_DIR = path.join(path.dirname(OUT), "..", "..", "pipeline", "careerops", "web");
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const cs = read("closing-soon.mjs");
  check(cs.includes("import { parseDate } from './lib/parse-date.mjs';"), "closing-soon.mjs: parseDate import moved");
  const c0 = cs.indexOf("export const DEFAULT_WITHIN_DAYS"), c1 = cs.indexOf("/** Canonical states from templates/states.yml");
  check(c0 !== -1 && c1 > c0, "closing-soon.mjs: markers moved");
  const body = cs.slice(c0, c1);
  check(!/\b(readFileSync|existsSync|process\.)/.test(body) && body.includes("export function extractClosingDates(") && body.includes("export const ROLLOVER_GRACE_DAYS"), "closing-soon.mjs: the reader slice changed");
  writeFileSync(path.join(CS_DIR, "closing-soon.mjs"), head("closing-soon.mjs (the closing-date reader)") + 'import { parseDate } from "./parse-date.mjs";\n' + body + "export { daysBetween };\n");
  console.log("wrote lib/pipeline/careerops/web/closing-soon.mjs (closing-date reader)");
}

// ---- Step 35: reeval-candidates.mjs — its pure readers, verbatim: the primary source names, the report header's
// evaluation date (reportHeaderDate) and the `Re-eval YYYY-MM-DD` notes markers (reevalMarkerDates). Upstream dates a
// source change with git or the file's mtime; the app records the day on each save (lib/pipeline/sourceChanges.ts). ----
{
  const RE_DIR = path.join(path.dirname(OUT), "..", "..", "pipeline", "careerops", "web");
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const rc = read("reeval-candidates.mjs");
  const cut = (from, to) => { const a = rc.indexOf(from), b = rc.indexOf(to, a + 1); check(a !== -1 && b > a, `reeval-candidates.mjs: "${from}" … "${to}" moved`); return rc.slice(a, b); };
  const parts = [
    cut("export const DEFAULT_STATUS", "// Variables that tell git"),
    cut("const isoDay = (value)", "/** Canonical state labels"),
    cut("/** The evaluation date in a report's header block", "function readReportHead("),
    cut("/** Every `Re-eval YYYY-MM-DD` marker", "/**\n * The date a row was last evaluated"),
  ];
  const body = parts.join("\n");
  check(!/\b(readFileSync|existsSync|statSync|process\.|execFileSync)/.test(body) && body.includes("export function reportHeaderDate(") && body.includes("export function reevalMarkerDates(") && body.includes("export const SOURCE_NAMES"), "reeval-candidates.mjs: the reader slices changed");
  writeFileSync(path.join(RE_DIR, "reeval-candidates.mjs"), head("reeval-candidates.mjs (source names, report header date, re-eval markers)") + 'import { parseDate } from "./parse-date.mjs";\n' + body);
  console.log("wrote lib/pipeline/careerops/web/reeval-candidates.mjs (re-evaluation readers)");
}

// ---- Step 38: linkedin-join.mjs — the warm-intro finder's company matcher (companyTokens / matchCompany: exact,
// strong = equal distinctive token sets, weak = overlap), the Connections.csv parser (parseConnections, by header name),
// the second-degree people-search link it builds and never fetches, and joinConnections, verbatim; with lib/ascii-fold.mjs
// and tracker-parse's normalizeTextKey (vendored in dedup.mjs). The tracker / portals.yml / contacts.tsv readers stay
// behind: lib/pipeline/warmIntros.ts builds the targets from the rows and Portals. ----
{
  const LJ_DIR = path.join(path.dirname(OUT), "..", "..", "pipeline", "careerops", "web");
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const af = read("lib/ascii-fold.mjs");
  check(!/^import /m.test(af) && af.includes("export function asciiFold("), "lib/ascii-fold.mjs changed shape");
  writeFileSync(path.join(LJ_DIR, "ascii-fold.mjs"), head("lib/ascii-fold.mjs") + af);
  const lj = read("linkedin-join.mjs");
  const cut = (from, to) => { const a = lj.indexOf(from), b = lj.indexOf(to, a + 1); check(a !== -1 && b > a, `linkedin-join.mjs: "${from}" … "${to}" moved`); return lj.slice(a, b); };
  const body = [cut("// --- Company name normalization", "// --- Target lists"), cut("/**\n * Prefilled second-degree", "// --- Output")].join("\n");
  check(!/\b(readFileSync|existsSync|process\.|loadYaml|parseTrackerRow)/.test(body) && ["export function companyTokens(", "export function matchCompany(", "export function parseConnections(", "export function joinConnections(", "export function secondDegreeSearchUrl("].every((f) => body.includes(f)), "linkedin-join.mjs: the slices changed");
  writeFileSync(path.join(LJ_DIR, "linkedin-join.mjs"), head("linkedin-join.mjs (company matcher, Connections.csv parser, join)") + 'import { asciiFold } from "./ascii-fold.mjs";\nimport { normalizeTextKey } from "../../../discover/careerops/dedup.mjs";\n' + body);
  console.log("wrote lib/pipeline/careerops/web/linkedin-join.mjs (warm-intro finder)");
}

// ---- Step 39: plan-ics.mjs — the interview plan's time blocks as one .ics: parseWall, escapeText, utcStamp, planEvents
// (every problem listed; a time the clocks skip refused, a repeated one warned; overlaps and blocks running into the
// interview warned; stable UIDs) and buildCalendar, verbatim; with ics-interview.mjs's zone helpers (isValidZone,
// zoneParts, offsetMs, wallToInstant, formatInZone) and contacts.mjs's foldLine. node's sha256 goes to lib/pdf/sha256.mjs
// and Buffer.byteLength to TextEncoder, so it runs in the browser. ----
{
  const PI_DIR = path.join(path.dirname(OUT), "..", "..", "pipeline", "careerops", "web");
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const pi = read("plan-ics.mjs"), ic = read("ics-interview.mjs"), ct = read("contacts.mjs");
  const between = (t, file, from, to) => { const a = t.indexOf(from), b = t.indexOf(to, a + 1); check(a !== -1 && b > a, `${file}: "${from}" … "${to}" moved`); return t.slice(a, b); };
  check(pi.includes("import { formatInZone, isValidZone, resolveDisplayZone, wallToInstant } from './ics-interview.mjs';") && pi.includes("import { foldLine } from './contacts.mjs';"), "plan-ics.mjs imports changed");
  const core = between(pi, "plan-ics.mjs", "const WALL = /^", "function positionalOperand(");
  const zones = between(ic, "ics-interview.mjs", "export function isValidZone(", "const pad = (n) => String(n).padStart(2, '0');\nconst wallString");
  const fold = between(ct, "contacts.mjs", "export function foldLine(", "// UID slug:");
  check(!/\b(readFileSync|existsSync|process\.)/.test(core + zones + fold) && core.includes("export function planEvents(") && core.includes("export function buildCalendar(") && zones.includes("export function wallToInstant(") && /Buffer\.byteLength/.test(fold) && !/Buffer\.(?!byteLength)/.test(fold), "plan-ics slices changed");
  const shim = 'import { sha256Hex } from "../../../pdf/sha256.mjs";\n// node shims: crypto sha256 (the event UIDs) and Buffer.byteLength (line folding).\nconst createHash = () => { let text = ""; const h = { update: (t) => { text += t; return h; }, digest: () => sha256Hex(text) }; return h; };\nconst Buffer = { byteLength: (s) => new TextEncoder().encode(String(s)).length };\n// ics-interview.mjs (zone helpers), verbatim.\n';
  writeFileSync(path.join(PI_DIR, "plan-ics.mjs"), head("plan-ics.mjs (planEvents, buildCalendar), ics-interview.mjs zone helpers, contacts.mjs foldLine") + shim + zones + "// contacts.mjs foldLine, verbatim.\n" + fold + "// plan-ics.mjs, verbatim.\n" + core);
  console.log("wrote lib/pipeline/careerops/web/plan-ics.mjs (interview plan calendar)");
}

// ---- Step 40: assessment-log.mjs — skills assessments and take-homes: the kinds and deliverables, parsePct,
// parseAssessments, summarize, buildRow (every validation), the strict date / offset checks, formatInZone, and the
// take-home fold (foldTakeHomes / openTakeHomes, 48-hour warning), verbatim. The file append, the profile-zone reader
// and the CLI stay behind: each entry lives on its application row (lib/pipeline/assessments.ts). ----
{
  const AL_DIR = path.join(path.dirname(OUT), "..", "..", "pipeline", "careerops", "web");
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const al = read("assessment-log.mjs");
  const cut = (from, to) => { const a = al.indexOf(from), b = al.indexOf(to, a + 1); check(a !== -1 && b > a, `assessment-log.mjs: "${from}" … "${to}" moved`); return al.slice(a, b); };
  const body = [cut("export const KINDS", "const USAGE"), cut("// --- Percent parsing", "// Zone precedence:"), cut("export function formatInZone(", "function printOpen(")].join("\n");
  check(!/\b(readFileSync|existsSync|appendFileSync|process\.|getProfilePath)/.test(body) && ["export function buildRow(", "export function parseAssessments(", "export function summarize(", "export function openTakeHomes(", "export function foldTakeHomes(", "export const WARN_HOURS"].every((f) => body.includes(f)), "assessment-log.mjs: the slices changed");
  writeFileSync(path.join(AL_DIR, "assessment-log.mjs"), head("assessment-log.mjs (kinds, parsing, validation, take-home fold)") + body);
  console.log("wrote lib/pipeline/careerops/web/assessment-log.mjs (assessments and take-homes)");
}

// ---- Step 41: clean-markers.mjs — the hidden-character audit and clean (zero-width, bidi, tag characters, variation
// selectors, soft hyphen; --keep-script-joiners' rule; --ascii punctuation; <style>/<script> masked), verbatim. The
// file reading and the CLI stay behind: the app audits each draft before it is copied, downloaded or saved. ----
{
  const CM_DIR = path.join(path.dirname(OUT), "..", "..", "pipeline", "careerops", "web");
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const cm = read("clean-markers.mjs");
  const a = cm.indexOf("const NAMED = {"), b = cm.indexOf("function processFile(");
  check(a !== -1 && b > a, "clean-markers.mjs: markers moved");
  const body = cm.slice(a, b);
  check(!/\b(readFileSync|writeFileSync|existsSync|process\.)/.test(body) && ["function scanText(", "function cleanText(", "function maskCode(", "function restoreCode(", "function isScriptJoiner("].every((f) => body.includes(f)), "clean-markers.mjs: the slice changed");
  writeFileSync(path.join(CM_DIR, "clean-markers.mjs"), head("clean-markers.mjs (audit and clean)") + body + "export { scanText, cleanText, maskCode, restoreCode, label };\n");
  console.log("wrote lib/pipeline/careerops/web/clean-markers.mjs (hidden-character audit)");
}

// ---- Step 42: confirm-at-employer.mjs — find an aggregator listing on the employer's own board: everything above its CLI,
// verbatim, into the provider mirror beside the files it imports; with discover-ats.mjs's VENDORS table, deriveSlug,
// buildCandidateUrls and emptyProbeProvesNothing sliced in (the rest of discover-ats writes portals.yml and takes the
// pipeline lock), tracker-utils' normalizeCompany as normalizeTextKey, and one hosting patch: the board lister reads the
// static provider index instead of the providers/ directory. ----
{
  const ce = read("confirm-at-employer.mjs"), da = read("discover-ats.mjs");
  const between = (t, file, from, to) => { const a = t.indexOf(from), b = t.indexOf(to, a + 1); check(a !== -1 && b > a, `${file}: "${from}" … "${to}" moved`); return t.slice(a, b); };
  const fn = (t, file, sig) => { const a = t.indexOf(sig); check(a !== -1, `${file}: ${sig} moved`); return t.slice(a, t.indexOf("\n}\n", a) + 3); };
  const ceImports = ["import { checkLivenessViaApi, isAtsPosting, resolveAtsApi } from './liveness-api.mjs';", "import { isAggregatorUrl } from './url-key.mjs';", "import { normalizeCompany } from './tracker-utils.mjs';", "import { loadProviders, resolveProvider } from './providers/_registry.mjs';", "import { buildCandidateUrls, deriveSlug, emptyProbeProvesNothing } from './discover-ats.mjs';"];
  for (const i of ceImports) check(ce.includes(i), `confirm-at-employer.mjs: import changed: ${i}`);
  let body = between(ce, "confirm-at-employer.mjs", "export const VERDICTS", "// ── CLI ──");
  const lister = "providers ||= await loadProviders(fileURLToPath(new URL('./providers', import.meta.url)));";
  check(body.split(lister).length === 2, "confirm-at-employer.mjs: the board lister's provider load moved");
  body = body.replace(lister, () => "providers ||= (await import('../providers-index.mjs')).PROVIDERS; // hosting patch: the static index of providers/");
  check(!/\b(readFileSync|existsSync|process\.)/.test(body) && body.includes("export async function confirmAtEmployer("), "confirm-at-employer.mjs: the slice now reads files");
  check(da.includes("import { BOARD_URL_BUILDERS, SLUG_RE } from './lib/ats-board-url.mjs';"), "discover-ats.mjs: ats-board-url import changed");
  const vendors = between(da, "discover-ats.mjs", "const lower = (s) => String(s).toLowerCase();", "// Workday instance subdomains");
  const daFns = [fn(da, "discover-ats.mjs", "export function deriveSlug("), fn(da, "discover-ats.mjs", "export function buildCandidateUrls("), fn(da, "discover-ats.mjs", "export function emptyProbeProvesNothing(")];
  const provs = ["greenhouse", "ashby", "lever", "workable", "smartrecruiters", "recruitee", "breezy", "bamboohr", "pinpoint", "rippling"].map((p) => `import ${p} from './providers/${p}.mjs';`).join("\n") + "\nimport joinProvider from './providers/join.mjs';\n";
  const imports = [
    "import { fileURLToPath } from 'node:url';",
    "import { checkLivenessViaApi, isAtsPosting, resolveAtsApi } from './liveness-api.mjs';",
    "import { isAggregatorUrl } from './url-key.mjs';",
    "import { normalizeTextKey } from '../dedup.mjs';",
    "import { resolveProvider } from './providers/_registry.mjs';",
    "import { makeHttpCtx } from './providers/_http.mjs';",
    "import { ripplingBoardSlug } from './providers/_rippling-board.mjs';",
    "import { BOARD_URL_BUILDERS, SLUG_RE, buildBoardUrl } from './lib/ats-board-url.mjs';",
    "import { forEachScanHistoryLine, forEachScanHistoryTextLine, scanHistoryCell } from './lib/scan-history-columns.mjs';",
    "import { loadYaml } from './lib/yaml-document.mjs';",
    "import { boardTruncation, markTruncated } from './lib/board-truncation.mjs';",
    "import { resolveHost as builtinHost } from './providers/builtin.mjs';",
  ].join("\n") + "\n" + provs + "// tracker-utils.mjs normalizeCompany, verbatim.\nconst normalizeCompany = (name) => normalizeTextKey(name);\n// discover-ats.mjs: the vendor table and the three helpers confirm-at-employer imports, verbatim.\n";
  writeFileSync(path.join(UP, "confirm-at-employer.mjs"), scanHeader("confirm-at-employer.mjs (above the CLI; discover-ats.mjs VENDORS, deriveSlug, buildCandidateUrls, emptyProbeProvesNothing)") + imports + vendors + daFns.join("\n") + "\n" + body);
  console.log("wrote lib/discover/careerops/upstream/confirm-at-employer.mjs (confirm at the employer)");
}

// ---- Step 43: sponsor-check.mjs — the UK Skilled Worker sponsor-licence cross-check: the register's GOV.UK source, its
// parsing by column name (parseRegister), the index and lookup (lookupSponsor: exact, the linkedin-join company rule,
// initialisms; `ambiguous` rather than a guess, `not-found` = unconfirmed), the tracker annotation, and the CSV's
// discovery through the Content API (pickRegisterCsvUrl, fetchRegisterCsv), verbatim. Its file cache, the tracker /
// pipeline readers and the CLI stay behind: lib/server/sponsorRegister.ts caches the register on the server. ----
{
  const SC_DIR = path.join(path.dirname(OUT), "..", "..", "discover", "careerops");
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const sc = read("sponsor-check.mjs");
  const between = (from, to) => { const a = sc.indexOf(from), b = sc.indexOf(to, a + 1); check(a !== -1 && b > a, `sponsor-check.mjs: "${from}" … "${to}" moved`); return sc.slice(a, b); };
  // A slice ends where the next function's doc comment starts.
  const dropTrailingDoc = (t) => { const i = t.lastIndexOf("/**"); return i > t.lastIndexOf("\n}\n") ? t.slice(0, i) : t; };
  for (const i of ["import { normalizeCompany } from './tracker-utils.mjs';", "import { companyTokens, matchCompany, parseCsv } from './linkedin-join.mjs';", "import { DEFAULT_USER_AGENT } from './user-agent.mjs';"]) check(sc.includes(i), `sponsor-check.mjs: import changed: ${i}`);
  const parts = [
    between("/** GOV.UK Content API entry", "const VALUE_FLAGS"),
    dropTrailingDoc(between("// ── Register parsing", "export function extractTrackerCompanies(")),
    dropTrailingDoc(between("export function annotateCompanies(", "export function readCacheMeta(")),
    (() => { const t = between("export function isCacheFresh(", "export async function refreshCache("); const a = sc.lastIndexOf("/**", sc.indexOf("export function isCacheFresh(")); return dropTrailingDoc(sc.slice(a, sc.indexOf("export function isCacheFresh(")) + t); })(),
  ];
  // annotateCompanies' own doc comment precedes it: take it from the source.
  const annDoc = sc.slice(sc.lastIndexOf("/**", sc.indexOf("export function annotateCompanies(")), sc.indexOf("export function annotateCompanies("));
  parts[2] = annDoc + parts[2];
  // Step 44: the sweep's caution, verbatim — what every not-found row in a whole-tracker check means.
  parts.push(between("const UNCONFIRMED_FOOTER = [", "function registerProvenance(").replace("const UNCONFIRMED_FOOTER = [", "export const UNCONFIRMED_FOOTER = ["));
  const body = parts.join("\n");
  check(!/\b(readFileSync|existsSync|writeFileSync|statSync|process\.|CACHE_DIR|CACHE_CSV|resolveColumns\(|parseTrackerRow\()/.test(body) && ["export function parseRegister(", "export function buildRegisterIndex(", "export function lookupSponsor(", "export function annotateCompanies(", "export function pickRegisterCsvUrl(", "export async function fetchRegisterCsv(", "export const REGISTER_CONTENT_API"].every((f) => body.includes(f)), "sponsor-check.mjs: the slices changed");
  const imports = 'import { normalizeTextKey } from "./dedup.mjs";\nimport { companyTokens, matchCompany, parseCsv } from "../../pipeline/careerops/web/linkedin-join.mjs";\nimport { DEFAULT_USER_AGENT } from "./upstream/user-agent.mjs";\n// tracker-utils.mjs normalizeCompany, verbatim.\nconst normalizeCompany = (name) => normalizeTextKey(name);\n';
  check(body.includes("\nconst MIN_REGISTER_ROWS = "), "sponsor-check.mjs: MIN_REGISTER_ROWS moved");
  writeFileSync(path.join(SC_DIR, "sponsor-check.mjs"), head("sponsor-check.mjs (register parsing, lookup, annotation, GOV.UK source)") + imports + body.replace("\nconst MIN_REGISTER_ROWS = ", "\nexport const MIN_REGISTER_ROWS = "));
  console.log("wrote lib/discover/careerops/sponsor-check.mjs (UK sponsor register)");
}

// ---- Step 36: coverage-check.mjs — the closed verdict set (GAPS), the job-site reader (atsFromUrl), the careers URL a
// tracked entry should read (careersUrlFor) and its company key, verbatim (tracker-utils' normalizeCompany is
// normalizeTextKey, already vendored in dedup.mjs). diagnose() is ported over the app's Portals, scan candidates and
// tracker in lib/server/coverageCheck.ts; the YAML / TSV / dataset readers and the misses log stay behind. ----
{
  const CC_DIR = path.join(path.dirname(OUT), "..", "..", "discover", "careerops");
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim.\n`;
  const cc = read("coverage-check.mjs");
  const cut = (from, to) => { const a = cc.indexOf(from), b = cc.indexOf(to, a + 1); check(a !== -1 && b > a, `coverage-check.mjs: "${from}" … "${to}" moved`); return cc.slice(a, b); };
  const parts = [
    cut("export const GAPS = {", "// The job sites the reverse sweep"),
    cut("// The job sites the reverse sweep", "// The boards an entry reads"),
  ];
  const body = parts.join("\n");
  check(!/\b(readFileSync|existsSync|process\.)/.test(body) && ["export function atsFromUrl(", "export function careersUrlFor(", "export const companyKey"].every((f) => body.includes(f)), "coverage-check.mjs: the slices changed");
  const tu = read("tracker-utils.mjs");
  check(tu.includes("export function normalizeCompany(name) {\n  return normalizeTextKey(name);\n}"), "tracker-utils.mjs: normalizeCompany changed");
  writeFileSync(path.join(CC_DIR, "coverage-check.mjs"), head("coverage-check.mjs (GAPS, atsFromUrl, careersUrlFor, companyKey)") + 'import { normalizeTextKey } from "./dedup.mjs";\n// tracker-utils.mjs normalizeCompany, verbatim.\nconst normalizeCompany = (name) => normalizeTextKey(name);\n' + body);
  console.log("wrote lib/discover/careerops/coverage-check.mjs (coverage verdicts, job-site reader)");
}

// ---- Step 37: scan-seek.mjs — SEEK NZ/AU keyword searches (portals.yml seek_site + seek_searches), verbatim: the site
// table, location slugs, the SEO-path URL builder, the SEEK_REDUX_DATA parser and the paging loop; with scan-local-lib's
// slugify / decodeHtml / sleep beside it. main() (portals.yml, pipeline.md, scan-history, the run log) stays behind:
// lib/server/seek.ts runs the searches with upstream's HTTP transport and Discover does the rest. ----
{
  const SK_DIR = path.join(path.dirname(OUT), "..", "..", "discover", "careerops");
  const head = (rel) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n// @ts-nocheck — upstream JavaScript, verbatim; its types live in lib/discover/seekSearches.ts.\n`;
  const ss = read("scan-seek.mjs"), sl = read("scan-local-lib.mjs");
  const cut = (src, name, from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a + 1); check(a !== -1 && b > a, `${name}: "${from}" … "${to}" moved`); return src.slice(a, b); };
  const helpers = [
    cut(sl, "scan-local-lib.mjs", "export const sleep = ", "\n", 0) + "\n",
    cut(sl, "scan-local-lib.mjs", "/** Lowercase, hyphen-separated slug for the SEEK SEO path. */", "export function createLocalGate("),
  ].join("\n");
  check(["export function slugify(", "export function decodeHtml("].every((f) => helpers.includes(f)) && !helpers.includes("createLocalGate"), "scan-local-lib.mjs: the helper slice changed");
  const body = cut(ss, "scan-seek.mjs", "export const DEFAULT_MAX_PAGES", "function loadPortals()").replace(/\n+$/, "\n");
  check(!/\b(readFileSync|existsSync|process\.|appendTo)/.test(body) && ["export const SEEK_SITES", "export function resolveSeekSite(", "export function loadSearches(", "export function parseSeekPage(", "export async function scanSeekSearch(", "export function seekSearchConfigError("].every((f) => body.includes(f)), "scan-seek.mjs: the slices changed");
  writeFileSync(path.join(SK_DIR, "seek.mjs"), head("scan-seek.mjs + scan-local-lib.mjs (sleep, slugify, decodeHtml)") + "// scan-local-lib.mjs, verbatim.\n" + helpers.replace(/\n+$/, "\n") + "\n// scan-seek.mjs, verbatim.\n" + body);
  console.log("wrote lib/discover/careerops/seek.mjs (SEEK NZ/AU searches)");
}

// ---- Analytics: upstream web's metrics and Sankey (web/src/lib), verbatim — pure modules, relative imports kept. ----
{
  const AN_DIR = path.join(path.dirname(OUT), "..", "..", "analytics", "careerops");
  const files = ["status-alias.mjs", "analytics/view-model.mjs", "analytics-metrics.mjs", "pipeline-sankey.mjs"];
  for (const rel of files) {
    const src = read(`web/src/lib/${rel}`);
    for (const m of src.matchAll(/^import .* from ["'](.+?)["'];?$/gm)) check(m[1].startsWith("./") || m[1].startsWith("../"), `web/src/lib/${rel} imports ${m[1]} — no longer self-contained`);
    const out = path.join(AN_DIR, rel);
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops web/src/lib/${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama.\n// @ts-nocheck — upstream JavaScript, verbatim.\n${src}`);
  }
  for (const [rel, fn] of [["analytics-metrics.mjs", "export function computeStatsMetrics("], ["pipeline-sankey.mjs", "export function buildPipelineSankey("], ["pipeline-sankey.mjs", "export function layoutSankey("]]) check(read(`web/src/lib/${rel}`).includes(fn), `web/src/lib/${rel} lost ${fn}`);
  console.log(`wrote lib/analytics/careerops/ (${files.length} modules)`);
}

// ---- Apply: upstream web's form pre-fill (web/src/lib/apply), the pure parts, verbatim. The browser is the member's own
// (the extension), so session.ts / drive.ts / diagnose.ts (Playwright) stay behind; what is taken is what decides WHAT may
// be written into a form: the field extractor's in-page function, the planner prompt, the blank-unknown gate, the
// AI-directed-question guard, option matching and the truncated-JSON reader. Nothing here can submit. ----
{
  const AP_DIR = path.join(path.dirname(OUT), "..", "..", "apply", "careerops");
  mkdirSync(AP_DIR, { recursive: true });
  const head = (rel, check = false) => `// GENERATED by scripts/sync-careerops.mjs from career-ops-hq/career-ops ${rel} @ ${sha} (${date}) — do not edit.\n// MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama. Re-sync: node scripts/sync-careerops.mjs --clone main\n${check ? "" : "// @ts-nocheck — upstream JavaScript, verbatim.\n"}`;
  const put = (name, rel, src) => writeFileSync(path.join(AP_DIR, name), head(rel) + noTsCheck(src));
  // Self-contained modules: no imports at all.
  for (const [name, rel, fns] of [
    ["ai-directed-field.mjs", "web/src/lib/apply/ai-directed-field.mjs", ["export function isAiDirectedField(", "export function guardAiDirectedAnswers(", "export const AI_DIRECTED_REASON"]],
    ["option-match.mjs", "web/src/lib/apply/option-match.mjs", ["export function pickComboboxOption("]],
    ["checkbox-options.mjs", "web/src/lib/apply/checkbox-options.mjs", ["export function checkboxSelections(", "export function checkboxOptionWanted("]],
    ["resume-label.mjs", "web/src/lib/apply/resume-label.mjs", ["export function isResumeLabel("]],
    ["extract-json-object.mjs", "web/src/lib/extract-json-object.mjs", ["export function extractJsonObject("]],
  ]) {
    const src = read(rel);
    check(!/^import /m.test(src) && !/\b(readFileSync|existsSync|process\.)/.test(src), `${rel}: no longer self-contained`);
    for (const fn of fns) check(src.includes(fn), `${rel} lost ${fn}`);
    put(name, rel, src);
  }
  // upload-name.mjs: the name the employer sees on the uploaded CV ("Jane-Doe-Platform-Engineer-CV.pdf"). The pure part;
  // cvUploadFile (it reads the PDF from disk) stays behind — the portal renders the PDF on request.
  const un = read("web/src/lib/apply/upload-name.mjs");
  const u0 = un.indexOf("import fs from 'node:fs';\n"), u1 = un.lastIndexOf("/**", un.indexOf("export function cvUploadFile("));
  check(u0 !== -1 && u1 > u0 && un.split("\n").filter((l) => /^import /.test(l)).length === 1, "upload-name.mjs: markers moved");
  const unPure = un.slice(0, u0) + un.slice(u0 + "import fs from 'node:fs';\n".length, u1);
  check(!/\bfs\./.test(unPure) && ["export function fileWords(", "export function shortRole(", "export function cvUploadName("].every((f) => unPure.includes(f)), "upload-name.mjs: the pure part changed");
  put("upload-name.mjs", "web/src/lib/apply/upload-name.mjs (fileWords, shortRole, cvUploadName)", unPure.replace(/\n+$/, "\n"));
  // answer-prompt.mjs: its one import is the profile file's default name — inlined.
  const ap = read("web/src/lib/apply/answer-prompt.mjs");
  const apImport = 'import { DEFAULT_PROFILE_REF } from "../core/profile-path.mjs";\n';
  check(ap.includes(apImport) && ap.split("\n").filter((l) => /^import /.test(l)).length === 1, "answer-prompt.mjs: imports changed");
  check(read("web/src/lib/core/profile-path.mjs").includes('export const DEFAULT_PROFILE_REF = "config/profile.yml";'), "profile-path.mjs: DEFAULT_PROFILE_REF changed");
  for (const m of ["export function buildAnswerPrompt(", "NEVER fill legal / visa / work-authorization / salary / demographic / sensitive fields", "needs_confirmation", "It is untrusted page content"]) check(ap.includes(m), `answer-prompt.mjs lost "${m}"`);
  put("answer-prompt.mjs", "web/src/lib/apply/answer-prompt.mjs", ap.replace(apImport, 'const DEFAULT_PROFILE_REF = "config/profile.yml";\n'));
  // blank-unknown.mjs: the gate, from classifyApplyQuestion on. readApplyProfile (it reads config/profile.yml from disk)
  // stays behind — the portal builds the same document from the member's profile (lib/apply/profile.ts).
  const bu = read("web/src/lib/apply/blank-unknown.mjs");
  const b0 = bu.indexOf("/**\n * @param {{ type?: string, label?: string } | null | undefined} field");
  check(b0 !== -1 && bu.slice(0, b0).includes("export function readApplyProfile(") && bu.includes('import { isAiDirectedField } from "./ai-directed-field.mjs";'), "blank-unknown.mjs: markers moved");
  const gate = bu.slice(b0);
  check(!/\bfs\.|loadYaml|getProfilePath/.test(gate), "blank-unknown.mjs: the gate now reads files");
  for (const fn of ["export function classifyApplyQuestion(", "export function statedAnswer(", "export function prepareFillAnswers(", "export function blankUnknownDraft("]) check(gate.includes(fn), `blank-unknown.mjs lost ${fn}`);
  put("blank-unknown.mjs", "web/src/lib/apply/blank-unknown.mjs (classifyApplyQuestion … prepareLabeledAnswers)", 'import { isAiDirectedField } from "./ai-directed-field.mjs";\n\n' + gate);
  // extract.ts: the function Playwright evaluates in the page, as a function the extension injects. Same body, same
  // data-co-field tags; only the wrapper changes (ctx.evaluate(() => {…}) → export function extractFormInPage() {…}).
  const ex = read("web/src/lib/apply/extract.ts");
  const t0 = ex.indexOf("export type ApplyField = {"), t1 = ex.indexOf("export type ExtractedForm");
  const open = "  const data = await ctx.evaluate(() => {\n", close = "    return { title: document.title, fields };\n  });\n";
  const e0 = ex.indexOf(open), e1 = ex.indexOf(close);
  check(t0 !== -1 && t1 > t0 && e0 > t1 && e1 > e0, "extract.ts: markers moved");
  const body = ex.slice(e0 + open.length, e1);
  check(body.includes('setAttribute("data-co-field", fid)') && body.includes("data-co-consent") && !/\bctx\.|\bpage\./.test(body), "extract.ts: the in-page function changed shape");
  writeFileSync(path.join(AP_DIR, "extract.generated.ts"), head("web/src/lib/apply/extract.ts (ApplyField; the in-page function of extractForm)", true)
    + "// Runs inside the application form's page (the extension injects it). It must stay self-contained: no imports.\n\n"
    + ex.slice(t0, t1)
    + "export function extractFormInPage(): { title: string; fields: ApplyField[] } {\n" + body + "    return { title: document.title, fields: fields as unknown as ApplyField[] };\n}\n");
  // The consent words fillSession never ticks, and the gap list of the handoff — read from session.ts so they cannot drift.
  const se = read("web/src/lib/apply/session.ts");
  const consent = se.match(/\/\\b\(i \(have \)\?read\|i agree\|[^\n]*?\\b\/i/);
  check(!!consent && se.includes("NEVER clicks a\n *  submit/apply control"), "session.ts: the consent rule or the never-submit rule moved");
  writeFileSync(path.join(AP_DIR, "consent.generated.ts"), head("web/src/lib/apply/session.ts (fillSession's consent rule)", true) + `/** A legal consent / agreement checkbox: never ticked for the member. */\nexport const CONSENT_RE = ${consent[0]};\n`);
  console.log("wrote lib/apply/careerops/ (field extractor, planner prompt, blank-unknown gate, AI-directed guard, option matching)");
}

console.log(`wrote ${path.relative(process.cwd(), OUT)} from ${sha.slice(0, 7)} (${date}): ${Object.entries(out).map(([k, v]) => `${k} ${v.length} chars`).join(", ")}`);
