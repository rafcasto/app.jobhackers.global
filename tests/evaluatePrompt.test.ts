import { test } from "node:test";
import assert from "node:assert/strict";
import { EVALUATE_INSTRUCTIONS, EVALUATE_PREFACE, focusedEvaluateInstructions } from "../lib/modes/evaluatePrompt";
import { MACHINE_SUMMARY_MD, OFERTA_MD, SAMPLE_REPORT_MD, SHARED_SCORING_MD, SIGNAL_16_MD, UPSTREAM } from "../lib/modes/careerops/upstream.generated";

// The evaluate mode runs career-ops' own text. These pin what the vendored copy must carry (the report contract) and what
// the sync script must have cut (what only a shell can do), so a re-sync that drifts fails here, not in a member's report.

test("the vendored text is pinned to an upstream commit", () => {
  assert.match(UPSTREAM.sha, /^[0-9a-f]{40}$/);
  assert.match(UPSTREAM.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(UPSTREAM.files.oferta, "modes/oferta.md");
  assert.ok(EVALUATE_PREFACE.includes(UPSTREAM.sha.slice(0, 7)), "the preface names the commit the model is following");
});

test("oferta.md keeps the whole report contract", () => {
  for (const s of [
    "## Blacklist gate", "## Dealbreaker gate", "## Agency confirmation gate", "## Bounded Research Budget", "## Step 0 — Archetype Detection",
    "## Block A — Role Summary", "### Geo-mismatch check", "### Work-authorization check", "## Block B — Match with CV", "### Two-pass rule", "### Importance bands", "### Evidence tiers", "### The gate (mandatory)", "### Gaps",
    "## Block C — Level and Strategy", "## Block D — Comp and Demand", "| Advertised (JD) |", "## Block E — Customization Plan", "## Block F — Interview Plan", "| # | JD Requirement | STAR+R Story | S | T | A | R | Reflection |",
    "## Block G — Posting Legitimacy", "**6. Employment Classification Risk**", "**7. AI-Buzzword vs. Infrastructure Mismatch**", "**18. Recruiter Identity Verification**", "### Prior-contact FYI (non-scoring)", "### Edge case handling:",
    "## Verdict (lead)", "## Risk Summary (after Block G)", "| Posting legitimacy | Block G assessment tier |", "## Cover Letter Draft (auto-generated after Block G)", "## Post-evaluation", "## Score Evidence", "**Positioning band:**",
    "**Report format:**", "# Evaluation: {Company} — {Role}", "**Decision:** {Apply | Consider | Research first | Skip}", "## H) Draft Application Answers (draft)", "## Keywords extracted", "## Job Description (archived verbatim)", "## Machine Summary",
    "**Decision line (required):**", "**Machine Summary (required):**", "**JD archival (required, #2789):**", "Posted: {date or relative string as shown}",
  ]) assert.ok(OFERTA_MD.includes(s), `oferta.md should carry ${JSON.stringify(s)}`);
});

test("the sync cut only what a hosted run cannot do", () => {
  for (const s of ["## Liveness gate", "## Local public facts reuse", "## GitHub evidence freshness", "### Role-clarity check", "### 1b. Embed ATS keyword coverage", "### 2. Record in tracker", "### 3. Salary observations", "community-asks.mjs", "**Command arguments (#5853):**"])
    assert.ok(!OFERTA_MD.includes(s), `oferta.md should not carry ${JSON.stringify(s)}`);
});

test("the Scoring System, the Machine Summary schema and signal 16 ride along verbatim", () => {
  assert.ok(SHARED_SCORING_MD.startsWith("## Scoring System"));
  for (const s of ["| Match con CV |", "| North Star alignment |", "### Evidence confidence for the Global Score", "**How to score the \"Cultural signals\" dimension:**", "## Posting Legitimacy (Block G)", "## Company Type and Compensation Reliability", "## Archetype Detection", "| AI Platform / LLMOps |"])
    assert.ok(SHARED_SCORING_MD.includes(s), `_shared.md should carry ${JSON.stringify(s)}`);
  assert.ok(!SHARED_SCORING_MD.includes("## Global Rules"));
  assert.ok(MACHINE_SUMMARY_MD.startsWith("#### Machine Summary"));
  for (const s of ["company: \"{company}\"", "requirement_importance:", "risk_summary:", "positioning_band_evidence:", "advertised_comp:", "accommodation_notice:", "- `score` is numeric only, without `/5`."])
    assert.ok(MACHINE_SUMMARY_MD.includes(s), `the schema should carry ${JSON.stringify(s)}`);
  assert.ok(!MACHINE_SUMMARY_MD.includes("#### Local job-facts cache"));
  assert.ok(SIGNAL_16_MD.startsWith("**16. Fixed-Term Contract Disclosure**"));
});

test("the instructions are the preface, then the five upstream texts, the sample report last", () => {
  const at = (s: string) => { const i = EVALUATE_INSTRUCTIONS.indexOf(s); assert.ok(i >= 0, `missing ${JSON.stringify(s)}`); return i; };
  const preface = at("You are running career-ops' `oferta` mode"), oferta = at("==================== modes/oferta.md ===="), s16 = at("==================== modes/oferta-signals/16-"), shared = at("==================== modes/_shared.md"), ms = at("==================== batch/batch-prompt.md");
  const sample = at("==================== examples/sample-report.md");
  assert.ok(preface < oferta && oferta < s16 && s16 < shared && shared < ms && ms < sample);
  // The exemplar: one finished report, byte for byte, so the model has the shape in front of it and not only the rules.
  assert.ok(SAMPLE_REPORT_MD.startsWith("# Evaluation: Acme AI"));
  for (const s of ["| Field | Value |", "## Verdict (lead)", "## Risk Summary", "## Score Evidence", "## Machine Summary"]) assert.ok(SAMPLE_REPORT_MD.includes(s), `the sample should carry ${JSON.stringify(s)}`);
  assert.ok(EVALUATE_INSTRUCTIONS.indexOf(SAMPLE_REPORT_MD) > ms);
  // The drift the first reports showed, named in the preface: run commentary, "to add" reflections, numbered signals, second person.
  for (const s of ["No commentary about this run", "never \`to add\`", "no numbering column", "never \"you\" or \"your\"", "`| Field | Value |`", "`## Cover Letter Draft`: do not write it", "Say a thing once"]) at(s);
  assert.ok(!EVALUATE_PREFACE.includes("here write it inside the report"), "the cover letter draft is no longer asked for inline");
  // What the app does after the model, the preface says once, so the model leaves those parts out.
  for (const s of ["do not write it", "`**PDF:** not generated`", "Archived on this row — the posting as pasted.", "`seniority: \"{Block A's seniority}\"`", "needs_confirmation: posting_closed {url} - share a live posting to evaluate"]) at(s);
  // Every profile section the mode's files map onto is named.
  for (const s of ["`master-cv.cv`", "`digest.digest`", "`proof.proof`", "`salary.floor`", "`work-rights.authorizedIn`", "`company-type.culture`", "`boundaries.never`", "`boundaries.blacklist`", "`boundaries.redFlags`", "`roles.archetypes`", "`seniority.calibration`", "`story-bank.stories`"]) at(s);
  // LinkedIn is out of the portal: no profile input, and Block E drops its LinkedIn changes table.
  assert.ok(!EVALUATE_PREFACE.includes("`linkedin-profile.*`"));
  at("Omit the **Top 5 LinkedIn changes** heading");
})

test("focused evaluation also drops Block E's LinkedIn table", () => {
  assert.ok(focusedEvaluateInstructions(["customization"])?.includes("the CV changes only — no LinkedIn changes"));
});
