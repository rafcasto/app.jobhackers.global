import { test } from "node:test";
import assert from "node:assert/strict";
import { appendStories, archiveJd, displayReport, finishReport, hasReport, insertKeywordCoverage, insertRoleClarity, machineSummaryStart, parseMachineSummary, parseNeedsConfirmation, parseStopNote, priorContactLines, readableReport, reportDrift, STOP_NOTE_PREFIX, storiesFromReport, summaryForRow } from "../lib/pipeline/evaluation";
import { SAMPLE_REPORT_MD } from "../lib/modes/careerops/upstream.generated";

const FULL = `company: "Acme"
role: "Head of AI"
job_facts_cache: null
score: 4.25
legitimacy_tier: "High Confidence"
archetype: "AI Platform Lead"
final_decision: "Apply"
seniority: "Head"
remote: "hybrid"
hard_stops: []
soft_gaps:
  - "No Kubernetes in production"
top_strengths:
  - "Eval harness shipped"
risk_level: "Low"
confidence: "Medium"
score_evidence:
  cv_match: "supported"
  north_star: "supported"
  compensation: "unknown"
  culture: "partial"
  red_flags: "supported"
confidence_gaps:
  - "Confirm the base salary"
positioning_band: "target"
positioning_band_reason: "Same family, same band."
evidence_freshness: "not_evaluated"
next_action: "Apply this week"
work_auth: "not_needed"
discard_reasons: []
via: null
company_confidential: false
advertised_comp: "180-200k NZD"
reports_to: "CTO"
posting_location: null
requirement_importance:
  - requirement: "Python"
    jd_signal: "Python is required"
    evidence: "stated"
    importance: "critical"
    match: "strong"
  - requirement: "Kubernetes"
    jd_signal: null
    evidence: "inferred"
    importance: "critical"
    match: "missing"
risk_summary:
  legitimacy: "high_confidence"
  classification: "clear"
  culture: "caution"
  interview_redflags: "not_evaluated"
  ai_infra: "consistent"
  ai_screening_disclosure: "not_evaluated"
  fixed_term: "not_detected"
  relocation_purchasing_power: "not_evaluated"
  vacancy_disclosure: "not_evaluated"
  unpaid_placement: "not_evaluated"
  candidate_fees: "not_evaluated"
  accommodation_notice: "not_evaluated"`;

const report = (yaml: string, body = "# Evaluation: Acme — Head of AI\n\n## A) Role Summary\n…\n") => `${body}\n## Machine Summary\n\`\`\`yaml\n${yaml}\n\`\`\`\n`;

test("reads career-ops' full Machine Summary schema, rounding the score to one decimal", () => {
  const s = parseMachineSummary(report(FULL));
  assert.ok(s);
  assert.equal(s.company, "Acme");
  assert.equal(s.score, 4.3);
  assert.equal(s.legitimacy_tier, "High Confidence");
  assert.equal(s.work_auth, "not_needed");
  assert.equal(s.confidence, "Medium");
  assert.equal(s.advertised_comp, "180-200k NZD");
  assert.equal(s.reports_to, "CTO");
  assert.equal(s.posting_location, null);
  assert.equal(s.via, null);
  assert.equal(s.positioning_band, "target");
  assert.deepEqual(s.soft_gaps, ["No Kubernetes in production"]);
  assert.deepEqual(s.confidence_gaps, ["Confirm the base salary"]);
  assert.equal(s.score_evidence.compensation, "unknown");
  assert.equal(s.risk_summary.culture, "caution");
  assert.equal(s.risk_summary.vacancy_disclosure, "not_evaluated");
  assert.equal(s.hard_stop, false);
  assert.equal(s.requirement_importance.length, 2);
  // Block B's gate holds in the YAML: an inferred row can't be critical.
  assert.equal(s.requirement_importance[1].importance, "meaningful");
  assert.equal(s.requirement_importance[1].evidence, "inferred");
});

test("hard stops: a non-empty hard_stops list is a hard stop; discard reasons split canonical from other", () => {
  const s = parseMachineSummary(report(`company: "Acme"\nscore: 2.1\nfinal_decision: "Skip"\nhard_stops:\n  - "No sponsorship"\ndiscard_reasons: [geo_restriction, "salary_too_low: below floor", vibes]`));
  assert.ok(s);
  assert.equal(s.hard_stop, true);
  assert.deepEqual(s.discard_reasons, ["geo_restriction", "salary_too_low"]);
  assert.deepEqual(s.other_reasons, ["vibes"]);
  assert.equal(s.risk_summary.legitimacy, "not_evaluated");
});

test("the archived JD can carry its own Machine Summary heading — the report's own block, after the archive, wins", () => {
  const r = `# Evaluation\n\n## Job Description (archived verbatim)\n\nWe hire.\n\n## Machine Summary\n\`\`\`yaml\nscore: 1.0\ncompany: "Trap"\n\`\`\`\n\nMore JD text.\n\n## Machine Summary\n\`\`\`yaml\nscore: 4.0\ncompany: "Real"\n\`\`\`\n`;
  assert.equal(parseMachineSummary(r)?.company, "Real");
  assert.ok(machineSummaryStart(r) > r.indexOf("Trap"));
});

test("the member's view ends where the Machine Summary begins; the saved report keeps it", () => {
  const r = report(FULL, BODY);
  const shown = readableReport(r);
  assert.ok(!/## Machine Summary/.test(shown));
  assert.ok(shown.endsWith("Archived on this row."));
  assert.equal(parseMachineSummary(r)?.company, "Acme");
  assert.equal(readableReport("# Just prose\n"), "# Just prose");
});

test("no Machine Summary → null; a bad score → null score; the row summary carries the schema's keys", () => {
  assert.equal(parseMachineSummary("# Nothing here"), null);
  assert.equal(parseMachineSummary(report(`score: n/a`))?.score, null);
  const row = summaryForRow(parseMachineSummary(report(FULL))!);
  assert.equal(row.legitimacy_tier, "High Confidence");
  assert.equal(row.next_action, "Apply this week");
});

test("a gate stop ends with needs_confirmation — read from the last lines", () => {
  const g = parseNeedsConfirmation(`## Gate\n**Dealbreaker:** "5 days on site" — the posting says "5 days a week in our Auckland office"\n\nneeds_confirmation: dealbreaker "5 days on site" - rerun with "evaluate anyway" to evaluate\n`);
  assert.ok(g);
  assert.equal(g.gate, "dealbreaker");
  assert.equal(g.detail, `"5 days on site"`);
  assert.match(g.resume, /evaluate anyway/);
  assert.equal(parseNeedsConfirmation("# Evaluation\nAll good."), null);
  assert.equal(parseNeedsConfirmation("needs_confirmation: agency Acme / Head of AI - rerun with the agency it came through")?.gate, "agency");
});

const JD = "Head of AI — Acme\n\nYou will own the ML platform. Reports to the CTO in the Engineering department. Weekly releases. Python and Kubernetes required. Participate in planning as needed.";
const BODY = `# Evaluation: Acme — Head of AI\n\n## A) Role Summary\n…\n\n## G) Posting Legitimacy\n**Assessment:** High Confidence\n\n## Verdict (lead)\n**Apply.** Fit.\n\n## Risk Summary\n| Signal | Status |\n|---|---|\n\n## Keywords extracted\n- Python\n- Kubernetes\n- Terraform\n\n## Job Description (archived verbatim)\nPosted: 3 days ago\nArchived on this row.\n`;

test("finishReport appends what career-ops' scripts append: role clarity under G, keyword coverage after the keywords, the JD verbatim, the summary still last", () => {
  const out = finishReport(report(FULL, BODY), { jd: JD, cv: "# CV\n## Skills\nPython, k8s" });
  const iG = out.indexOf("## G)"), iRC = out.indexOf("### Role clarity"), iV = out.indexOf("## Verdict (lead)"), iKW = out.indexOf("## Keywords extracted"), iKC = out.indexOf("## Keyword Coverage"), iJD = out.indexOf("## Job Description (archived verbatim)"), iMS = out.indexOf("## Machine Summary");
  assert.ok(iG < iRC && iRC < iV, "role clarity sits at the end of Block G");
  assert.ok(iKW < iKC && iKC < iJD, "keyword coverage follows the keyword list");
  assert.ok(iJD < iMS, "the Machine Summary stays last");
  assert.match(out, /ATS coverage: 67%/);
  assert.match(out, /Missing \(1\):\*\* Terraform/);
  assert.ok(out.includes("Posted: 3 days ago\n\n" + JD), "the posting text is archived verbatim under the kept Posted line");
  assert.equal(parseMachineSummary(out)?.company, "Acme");
});

test("insertions are idempotent and a missing archive section is created before the summary", () => {
  const once = insertKeywordCoverage(insertKeywordCoverage(report(FULL, BODY), "Python"), "Python");
  assert.equal(once.match(/## Keyword Coverage/g)?.length, 1);
  const rc = insertRoleClarity(insertRoleClarity(BODY, JD), JD);
  assert.equal(rc.match(/### Role clarity/g)?.length, 1);
  const noArchive = archiveJd(report(FULL, "# Evaluation\n\n## A) Role Summary\n…\n"), "The posting.");
  assert.ok(noArchive.indexOf("## Job Description (archived verbatim)") < noArchive.indexOf("## Machine Summary"));
  assert.match(noArchive, /Posted: not visible in source\n\nThe posting\./);
});

test("Block F's table becomes story bank blocks; titles already in the bank are skipped", () => {
  const r = `## F) Interview Plan\n| # | JD Requirement | STAR+R Story | S | T | A | R | Reflection |\n|---|---|---|---|---|---|---|---|\n| 1 | Ship ML to prod | Eval harness | Regressions weekly | Own the gate | Built the harness | 40% fewer | Gate before model |\n| 2 | Lead a team | — | — | — | — | — | — |\n\n## G) Posting Legitimacy\n`;
  const stories = storiesFromReport(r);
  assert.equal(stories.length, 1);
  assert.equal(stories[0].title, "Eval harness");
  const { text, added } = appendStories("[Leadership] Eval harness\nS: x\nT: y\nA: z\nR: w\nReflection: v\nBest for: q", stories);
  assert.equal(added, 0);
  assert.equal(appendStories("", stories).added, 1);
  assert.match(appendStories("", stories).text, /^\[Ship ML to prod\] Eval harness\nS: Regressions weekly/);
  assert.ok(text.startsWith("[Leadership]"));
});

test("prior-contact lines come from the member's own tracker, per company, never for the row itself", () => {
  const apps = [
    { id: "a", company: "Acme", state: "applied" as const, appliedAt: "2026-11-01", stateAt: "2026-11-01" },
    { id: "b", company: "ACME Ltd", state: "rejected" as const, appliedAt: "2026-10-01", stateAt: "2026-10-20" },
    { id: "c", company: "Acme", state: "applied" as const, appliedAt: "2026-11-20", stateAt: "2026-11-20" },
  ];
  const lines = priorContactLines(apps, "Acme", "2026-12-06", "c");
  assert.equal(lines.length, 1);
  assert.match(lines[0], /silent-on-you: applied 2026-11-01, no response in 35 days/);
  assert.deepEqual(priorContactLines(apps, "Other", "2026-12-06"), []);
});

test("career-ops' own sample report conforms; a report missing a block or with the verdict before G is named", () => {
  assert.deepEqual(reportDrift(SAMPLE_REPORT_MD), []);
  assert.deepEqual(reportDrift(finishReport(SAMPLE_REPORT_MD, { jd: "Senior AI Platform Engineer. Kubernetes required.", cv: "Kubernetes, AWS" })), []);
  const noF = SAMPLE_REPORT_MD.replace(/^## F\) Interview Plan$/m, "## Interview stories");
  assert.deepEqual(reportDrift(noF), ["missing ## F) Interview Plan"]);
  const early = SAMPLE_REPORT_MD.replace(/^## Verdict \(lead\)\n\n\*\*Apply\.\*\*[^\n]*\n/m, "").replace(/^## A\) Role Summary$/m, "## Verdict (lead)\n\n**Apply.** Early.\n\n## A) Role Summary");
  assert.ok(reportDrift(early).some((d) => /out of order/.test(d)), reportDrift(early).join("; "));
  // Headings inside the archived posting are the posting's, not the report's.
  const injected = SAMPLE_REPORT_MD.replace("## Job Description (archived verbatim)\n", "## Job Description (archived verbatim)\n\n## A) Role Summary\n\n## Verdict (lead)\n");
  assert.deepEqual(reportDrift(injected), []);
  assert.deepEqual(reportDrift("Just prose, no report."), ["no `# Evaluation:` title", ...["A) Role Summary", "B) Match with CV", "C) Level and Strategy", "D) Comp and Demand", "E) Customization Plan", "F) Interview Plan", "G) Posting Legitimacy", "Verdict (lead)", "Risk Summary", "Score Evidence", "Keywords extracted", "Job Description (archived verbatim)", "Machine Summary"].map((s) => `missing ## ${s}`)]);
});

test("displayReport ends the header fields in hard breaks and the view at the Verdict (lead) block", () => {
  const shown = displayReport(SAMPLE_REPORT_MD);
  assert.ok(shown.endsWith("## Verdict (lead)\n\n**Apply.** The role's core is production ML platform work the CV already proves, no gap is a hard stop, and Block G returned High Confidence."), shown.slice(-200));
  for (const s of ["## Risk Summary", "## Score Evidence", "## H)", "## Keywords extracted", "## Keyword Coverage", "## Job Description"]) assert.ok(!shown.includes(s), `${s} is the saved report's, not the reader's`);
  assert.ok(shown.includes("## G) Posting Legitimacy") && shown.includes("### Role clarity"), "everything up to and including G stays");
  assert.equal(displayReport("# Evaluation: X — Y\n\n**Date:** 2026-01-01\n\nNo verdict block here."), "# Evaluation: X — Y\n\n**Date:** 2026-01-01\n\nNo verdict block here.", "no Verdict block → shown whole");
  assert.ok(shown.includes("**Date:** 2026-10-29  \n**URL:**"), "consecutive header fields get a two-space hard break");
  assert.ok(shown.includes("**PDF:** output/cv-alex-chen-acme-ai-2026-10-29.pdf\n\n**Apply.**"), "the last header line, followed by a blank line, is left alone");
  assert.ok(!shown.includes("## Machine Summary"));
  assert.equal(displayReport(shown), shown, "idempotent");
  // An older report that still carries the inline draft: the reader does not see it; the saved text keeps it.
  const withDraft = SAMPLE_REPORT_MD.replace("\n---\n\n## Keywords extracted", "\n## Cover Letter Draft\n\n> Draft generated at evaluation time.\n\n**Opening** text\n\n---\n\n## Keywords extracted");
  assert.ok(withDraft.includes("## Cover Letter Draft"));
  const shownDraft = displayReport(withDraft);
  assert.ok(!shownDraft.includes("Cover Letter Draft") && !shownDraft.includes("**Opening** text"));
  assert.deepEqual(reportDrift(withDraft), []);
});

test("a run that stopped short carries the route's stop note; an answer with no title is not a report", () => {
  const cut = `${SAMPLE_REPORT_MD.slice(0, 4000)}${STOP_NOTE_PREFIX}max_tokens — the output cap (24000 tokens) was reached before the end_`;
  assert.equal(parseStopNote(cut), "max_tokens — the output cap (24000 tokens) was reached before the end");
  assert.equal(parseStopNote(SAMPLE_REPORT_MD), null);
  assert.equal(parseStopNote(`${STOP_NOTE_PREFIX}no text — the model returned nothing (end_turn)_`), "no text — the model returned nothing (end_turn)");
  assert.ok(hasReport(SAMPLE_REPORT_MD) && hasReport(cut));
  assert.ok(!displayReport(cut).includes("Stopped before finishing"), "the sheet says it once, in its own words");
  assert.ok(!hasReport("") && !hasReport("needs_confirmation: blacklist \"Acme\" - rerun with \"evaluate anyway\"") && !hasReport("Here is my evaluation:\n\n## A) Role Summary"));
});
