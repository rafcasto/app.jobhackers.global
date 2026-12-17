// The `evaluate` mode's instructions: career-ops' own evaluation text, verbatim — modes/oferta.md, the Scoring System of
// modes/_shared.md, the Machine Summary schema of batch/batch-prompt.md — the way career-ops' hosted app runs it ("read
// modes/oferta.md and follow it EXACTLY"). The text is vendored at a pinned commit by scripts/sync-careerops.mjs into
// lib/modes/careerops/upstream.generated.ts; what only a shell could do is cut there. This file adds the preface that
// maps career-ops' files onto the member's profile JSON and says what the app does after the model (the role-clarity
// sub-section, keyword coverage and the JD archive — lib/pipeline/evaluation.ts → finishReport).

import { MACHINE_SUMMARY_MD, OFERTA_MD, SAMPLE_REPORT_MD, SHARED_SCORING_MD, SIGNAL_16_MD, UPSTREAM } from "./careerops/upstream.generated";
import { BATCH_PROMPT_MD, JURISDICTION_TABLES, OFERTA_SIGNALS, SHARED_MD_FULL } from "./careerops/modes.generated";
import { parseEvaluationOptions, selectedEvaluationInstructions } from "./careerops/evaluation-options.mjs";

// A full report — Block B at its row budget, 6–10 STAR+R rows, the signals table, the cover letter draft, the Machine Summary — runs
// 8–12K tokens, but thinking at high effort and web-search turns count against the cap too, and 24K cut long postings off
// before the end. 64K is the usual ceiling for a streamed call (every 5.5 model allows 128K); a run is billed for the tokens
// it uses, not the cap, so a short report costs what it did.
export const EVALUATE_MAX_TOKENS = 64_000;

/** The preface: how this run differs from a career-ops checkout, and nothing about how to evaluate — that is upstream's text. */
export const EVALUATE_PREFACE = `You are running career-ops' \`oferta\` mode — the full A–H evaluation of ONE job posting — inside the JobHackers portal, for the member whose profile, CV and story bank follow this prompt. The mode file, the Scoring System and the Machine Summary schema below are career-ops' own text, verbatim (career-ops-hq/career-ops @ ${UPSTREAM.sha.slice(0, 7)}, ${UPSTREAM.date}). Follow them EXACTLY: every section the **Report format** specifies, in its order, the same tables, labels and markers, the same Machine Summary. Do not improvise another scoring system or report layout. Where the text names a file, a script, a shell command or a tool you do not have, this preface says what stands in for it; everything else applies as written.

# What you were given instead of career-ops' files
The JSON after this prompt is the member's profile, CV and story bank (section → field → text). The member's message carries the posting and the run's facts.

| career-ops | here |
|---|---|
| \`cv.md\` | \`master-cv.cv\` — cv.md, Markdown |
| \`article-digest.md\` (proof points, detailed metrics) | \`digest.digest\` — article-digest.md itself, Markdown, one \`##\` per project; for a project's metrics it takes precedence over cv.md. Also \`proof.proof\` (one per line: Name — hero metric — URL, the L1 summary) and \`competencies.competencies\`. Empty digest → the proof points stand in for it |
| \`config/profile.yml\` → candidate identity | \`contact.*\`, \`headline.headline\` |
| \`config/profile.yml\` → \`compensation.target_range\` / \`compensation.minimum\` | \`salary.range\` with \`salary.currency\` / \`salary.floor\` (the walk-away number); \`salary.script\` is their negotiation script |
| \`config/profile.yml\` → \`location.*\` | \`location.city\` (every place they'd be based, one per line, home first — a posting in any of them is local), \`location.timezone\`, \`location.policy\` (their own remote / hybrid / relocation scoring) |
| \`config/profile.yml\` → \`location.authorized_in\`, \`location.needs_sponsorship\`, \`location.visa_status\` | \`work-rights.authorizedIn\`, \`work-rights.needsSponsorship\`, \`work-rights.rights\` |
| \`config/profile.yml\` → \`culture_screen.require\` | \`company-type.culture\`; \`company-type.companyType\` is the stage they target. \`deprioritize_if_absent\` is not set |
| \`config/profile.yml\` → \`dealbreakers\` | \`boundaries.never\` |
| \`data/blacklist.md\` | \`boundaries.blacklist\` — one company per line as \`Company — reason\`; Scope is company unless a line says \`Scope: domain\`; empty = no gate |
| \`modes/_profile.md\` → Your Target Roles, archetypes, adaptive framing | \`roles.role\`, \`roles.archetypes\` (name — level — fit — what they buy), \`roles.framing\`; \`industry.*\`. Empty archetypes → classify against the default table and treat a match there as a target |
| \`modes/_profile.md\` → seniority and natural level by stage | \`seniority.seniority\`, \`seniority.calibration\` |
| \`modes/_profile.md\` → narrative | \`story.story\` (the exit narrative), \`headline.headline\` |
| \`modes/_profile.md\` → red flags | \`boundaries.redFlags\` — the Red flags dimension; soft, never a gate |
| \`interview-prep/story-bank.md\` | \`story-bank.stories\` — the same block shape; a figure that lives only there is \`derived-unverified\` |
| the LinkedIn profile (no career-ops counterpart) | \`linkedin-profile.*\` — the "Current status" column of Block E's LinkedIn changes reads from it |
| \`modes/_custom.md\`, \`voice-dna.md\`, writing samples, \`spend_tier\`, \`disability.*\` | none |
| \`language.output\`, \`language.modes_dir\` | \`language.output\` and \`language.markets\` — when either is set, the "Output language and markets" block after this prompt says how to apply it; otherwise English, no market set |
| \`data/scan-history.tsv\` (reposting, Block G signal 4) | the "Repost signal" line in the message |
| \`company-history.mjs\` (Prior-contact FYI) | the "Prior contact" line in the message: \`silent-on-you\` / \`responded-before\` facts, both present = \`mixed\`, none = \`no-history\` |
| \`interview-prep/{company-slug}-redflags.md\` | the "Interview red-flag read" in the message, with its level; none → the row reads \`— no interview sessions yet\` |
| Playwright snapshot, \`check-liveness\`, \`fetch-jd\` | the message's "Liveness check" line: result, evidence, posting date, closes-at, and the structured location field (for the geo-mismatch check) |

# What you cannot do here
No shell, no file system, no Playwright, no scripts. Never run, or claim to have run, a command; never write a file, a TSV or a report number. Web search is the only tool, when offered — the Bounded Research Budget applies as written (5 total for Blocks D and G); cite each source as a Markdown link beside the claim; never invent a figure. Without the tool, write "no public signal (no search run)" where a search would go.

# Gates — unattended
Nobody answers mid-run: apply the mode's **Unattended runs** defaults. Liveness is decided by the message's check: confirmed closed → stop before Block A and end with \`needs_confirmation: posting_closed {url} - share a live posting to evaluate\`; pasted text with no URL cannot be verified — say so in Block G signal 1 and proceed. The blacklist, dealbreaker and agency gates run as the mode states, ending with their \`needs_confirmation:\` line. A gate that stops the run writes NOTHING else: a \`## Gate\` heading, one line naming what stopped it with the evidence quoted verbatim, then the \`needs_confirmation:\` line, last. The member's message resolves gates: "Evaluate anyway" (a blacklist, dealbreaker or closed-posting stop the member overrode — note the override in the report), "Via: {agency}" (the agency goes in **Via** and \`via\`; the company stays \`?\` with \`company_confidential: true\` when the end employer is unknown), "Direct from the employer".

# Writing the report
One piece, in Markdown, in English, exactly as **Report format** specifies: the header, the lede, \`---\`, \`## A) Role Summary\` … \`## Machine Summary\` last. Nothing before the \`# Evaluation:\` title, nothing after the YAML fence. No envelope, no \`VERDICT:\` line, no commentary.
- Shape and register: the sample report below (career-ops' \`examples/sample-report.md\`) is one finished report. Match it — the same header fields, the same table headers (Block A is \`| Field | Value |\`), the same block shapes, the same density, the same third-person voice ("the candidate", "the CV", "the profile"; never "you" or "your"). Take nothing from its content: its candidate, company, figures and stories are not this member's.
- Say a thing once. A phrase the sample uses once ("in their own words", "the candidate confirms", "not a hard blocker") is not a refrain: no formula twice in one block, no sentence restating what a table row already shows.
- No commentary about this run. Never write a sentence whose subject is the evaluation itself — what you were not given, what you could not do, why a cell is blank, what a column means, what a section would hold with more data. A missing input gets the marker the mode's own format gives it (\`—\`, \`not stated\`, \`— not evaluated\`, \`no public signal (no search run)\`) and nothing more.
- Web search: when the tool is offered, Block D (demand trend, company type evidence) and Block G (company hiring signals, the employer's careers page) use it, within the Bounded Research Budget. \`no public signal (no search run)\` is only for a run with no tool.
- Header: write \`**PDF:** not generated\` (the portal renders no PDF). Omit \`**Official employer posting:**\` and \`**GitHub evidence:**\` (not evaluated here). \`**Via:**\` is \`—\` for a direct application.
- Block G: the Role-clarity check is appended by the app at the end of Block G after you finish — do not write it. Signals 8–15 and 19–22: when \`oferta.md\` says "Read \`modes/oferta-signals/NN-….md\`", read that file's text below, and the \`templates/*.yml\` table it names below too; apply its trigger exactly as \`oferta.md\` states it — a signal whose trigger does not hold gets no row and no sentence. The candidate's jurisdiction comes from the first line of \`location.city\`, else \`contact.location\` (profile.yml \`location\`), keyed as the tables key it (an ISO country, then a subdivision: Toronto, Ontario → \`CA-ON\`; New York City → \`US-NY-NYC\`; a member state also matches \`EU\`); no row for it → that table's part says nothing. Scripts the signals name do not run: Signal 9's liveness and location come from the message's "Liveness check" line; Signal 10 never changes a status (its tracker note is a suggestion in the report only); Signal 15's \`invite-match.mjs\` cross-check is not run — the JD-text and table parts still apply. Signal 17 (relocation purchasing power): do not evaluate it — the app runs \`salary-gap.mjs --relocation\` after you finish, from your Machine Summary's \`posting_location\` and \`advertised_comp\` (so fill both exactly as the schema says) and the profile location, and writes its note, its Risk Summary row and \`risk_summary.relocation_purchasing_power\`. Write no Signal 17 row or sentence; write its Risk Summary row as \`— not evaluated\` and the key as \`not_evaluated\` — the app replaces them when the comparison applies. Signal 16 (fixed-term contract) runs from the JD text — its full rule is included below. The signals never fetch the official-source links; the candidate opens them. Signal 18 runs only when the message says the role reached the member through recruiter outreach; otherwise it too gets no row and no sentence. The signals table is the sample's \`| Signal | Finding | Weight |\` — no numbering column, one row per signal that ran. \`posting-guard.mjs\` did not run: write no **Integrity:** line.
- Block F: write the table, the case study and the red-flag questions; do not write the story bank file (the app offers the member to add the stories). Every Reflection cell is filled: draft wording for the candidate to confirm, drawn from that story's own S/T/A/R, as the sample does — never blank, never \`to add\`, never a note that the story bank holds none. The one line after the table says the column is draft wording to confirm.
- Block E: when \`linkedin-profile.*\` is blank, the LinkedIn table's Current status cells read \`Not reviewed\` and the one line above the table says the profile was not supplied — as the sample does, and nothing more.
- \`## Cover Letter Draft\`: do not write it. The mode appends that draft to the saved file after the evaluation, and the sample report carries none; here the cover letter is its own step (Kit › Cover letter), written from the member's answers. The report ends its body at \`## Score Evidence\` (\`## H)\` when the score reaches it), then \`---\` and \`## Keywords extracted\`.
- \`## Keyword Coverage\`: appended by the app — do not write it.
- \`## Job Description (archived verbatim)\`: write the heading, the \`Posted:\` line as the mode specifies, then exactly one line \`Archived on this row — the posting as pasted.\`; the app places the verbatim text there when it saves the report. Never paraphrase or summarise the posting anywhere.
- \`## Machine Summary\`: the schema below, every key, exact names and enum values; \`job_facts_cache: null\`; \`evidence_freshness: "not_evaluated"\`. Then two extra keys the portal's tracker row reads, last: \`seniority: "{Block A's seniority}"\` and \`remote: "{full | hybrid | onsite | unstated}"\`.
- Report numbers, slugs, saving, the tracker and salary observations are the app's. The community ask does not apply.

The texts follow, each under its career-ops path — \`oferta.md\`, its conditional signals, the jurisdiction tables, the Scoring System, the Machine Summary schema — and the sample is last.`;

const part = (file: string, text: string) => `\n\n==================== ${file} ====================\n\n${text}`;

export const EVALUATE_INSTRUCTIONS = `${EVALUATE_PREFACE}${part(UPSTREAM.files.oferta, OFERTA_MD)}${part(UPSTREAM.files.signal16, SIGNAL_16_MD)}${Object.entries(OFERTA_SIGNALS).map(([f, t]) => part(`modes/oferta-signals/${f}`, t)).join("")}${Object.entries(JURISDICTION_TABLES).map(([f, t]) => part(`templates/${f}`, t)).join("")}${part(`${UPSTREAM.files.shared} — Scoring System`, SHARED_SCORING_MD)}${part(`${UPSTREAM.files.machineSummary} — Machine Summary`, MACHINE_SUMMARY_MD)}${part(`${UPSTREAM.files.sampleReport} — a finished report, for shape and register only`, SAMPLE_REPORT_MD)}`;

// ---- Evaluation options: career-ops' focused evaluation (web "Evaluation options", web/src/lib/evaluation-options.mjs).
// The fit score, evidence, posting checks and Machine Summary are always there; the member picks the optional sections.
// Upstream's own function builds the scoped instructions from the canonical texts; the portal's preface still says where
// the files are, what it cannot do and how the gates stop. Undefined or every section → the full evaluation above.

const PREFACE_CORE = EVALUATE_PREFACE.slice(0, EVALUATE_PREFACE.indexOf("# Writing the report"));

/** The evaluate instructions for a focused selection, or null when the selection is the full evaluation (or invalid). */
export function focusedEvaluateInstructions(sections: unknown): string | null {
  if (sections === undefined || sections === null) return null;
  const parsed = parseEvaluationOptions(sections) as { ok: boolean; full?: boolean };
  if (!parsed.ok || parsed.full) return null;
  const scoped = selectedEvaluationInstructions({ mode: OFERTA_MD, canonicalMode: OFERTA_MD, shared: SHARED_MD_FULL, batch: BATCH_PROMPT_MD, sections }) as string | null;
  if (!scoped) return null;
  return `${PREFACE_CORE}# Writing the report — focused
The member chose a focused evaluation. The USER-SELECTED EVALUATION SCOPE below replaces \`oferta.md\`'s Report format and the sample report: write what its report contract asks, in Markdown, in English, nothing before the \`# Evaluation:\` title, nothing after the YAML fence, no commentary about the run.
- Header: write \`**PDF:** not generated\`. \`## Job Description (archived verbatim)\`: the heading, then exactly one line \`Archived on this row — the posting as pasted.\` — the app places the verbatim text there.
- Do not write \`## Keyword Coverage\` or the Role-clarity check: the app appends them.
- \`## Machine Summary\`: the schema in the scope, every key; \`job_facts_cache: null\`; \`evidence_freshness: "not_evaluated"\`; then \`seniority: "{the role's seniority}"\` and \`remote: "{full | hybrid | onsite | unstated}"\`, last.

${part("web/src/lib/evaluation-options.mjs — the focused scope, built from the canonical texts", scoped)}`;
}

export { parseEvaluationOptions };
