# How the profile feeds the evaluation

What each field on the portal does inside the app. Everything is managed here — there is no export, no import, no file on disk; the profile, CV, story bank, portals and tracker are the member's documents in Firestore (`users/{uid}/…`), and the coach reads them straight from there. The rules the evaluation follows are career-ops' (`career-ops-hq/career-ops` — `modes/_shared.md` scoring, `modes/oferta.md` evaluation order, `lib/score-action.mjs` score bands), carried as the mode instructions in `app/api/modes/route.ts`. Each is a named, single-purpose mode — there is no chat.

The modes that read the profile, in the order a posting meets them:

0. **Triage** (every new role from Explore and every inbox row, server-side) — `triage`: career-ops' `modes/triage.md` over a brief built from the profile in `_brief.md`'s shape (`lib/pipeline/triage.ts` → `triageBrief`): identity, target archetypes (as the AI read them), proof points, comp strategy and hard floor, location scoring, hard DQs (Dealbreakers + Do-not-apply), soft red flags, the Priority Override List. Four weighted dimensions (archetype 35 · comp 25 · location 25 · CV match 15, red flags −0.5 each; unknown comp drops out and reweights), one `TRIAGE:` line; PASS ≥ 3.5 · MARGINAL ≥ 3.0 · FAIL below · SKIP when the posting can't be read. The row stays Discovered; the line sits on it (`Application.triage`).
1. **Evaluate a posting** (Pipeline) — `evaluate`: `modes/oferta.md` **verbatim**, vendored at a pinned commit (`lib/modes/careerops/upstream.generated.ts`, written by `npm run sync:careerops`; the preface that maps career-ops' files onto the profile is `lib/modes/evaluatePrompt.ts`). The hosted career-ops app does the same — it tells the agent to read `modes/oferta.md` and follow it exactly — so the report comes out in the same shape. career-ops' `examples/sample-report.md` rides along as the exemplar (shape and register only), the call runs at full effort, and after the stream `reportDrift` (`lib/pipeline/evaluation.ts`) names any required heading missing or out of order before the member saves; `docs/careerops/` holds the report template and the sample for reading. The flow: liveness → blacklist → dealbreaker → agency gates (a hit stops and asks — `needs_confirmation`) → Step 0 archetype detection → A) Role Summary with the culture screen, geo-mismatch and work-authorisation checks → B) two-pass requirement table (importance bands · evidence tiers · the inferred cap · 12-row budget · Gaps) → C) level → D) company type, comp reliability, advertised figure first → E) customisation → F) STAR+R stories → G) legitimacy signals → Verdict (lead) → Risk Summary → Score Evidence (confidence tier, positioning band) → H) at 4.5+ → Cover Letter Draft → Keywords → the JD archived verbatim → the Machine Summary (`batch/batch-prompt.md`'s schema). Five dimensions, one holistic Global; bands 4.5 strong apply · 4.0 apply · 3.0 maybe · below skip (`lib/pipeline/stages.ts`). After the stream the app appends role clarity (`lib/pipeline/roleClarity.ts`) and keyword coverage against cv.md (`lib/pipeline/keywords.ts`) and archives the JD (`lib/pipeline/evaluation.ts` → `finishReport`); the Machine Summary becomes the tracker row.
2. **Tailor my CV** (an evaluated row) — `tailor-cv`: cv.md reordered and reworded for one posting; every fact must already be in cv.md or the proof points.

3. **Draft outreach** (Follow-ups) — `outreach`: career-ops' `contacto`, one ≤300-character message per contact type.
4. **Classify a reply** (Follow-ups) — `classify-reply`: career-ops' `reply-watch` labels, the member accepts the tracker change.

## Field by field

Labels as the portal shows them (career-ops' names); the stored key in brackets where it differs.

| Portal | career-ops | What reads it |
|---|---|---|
| Profile › Narrative › Candidate (name, phone, email, LinkedIn, GitHub, location, portfolio) [`contact`] | `profile.yml` `candidate` | The tailored CV header; outreach drafts |
| Narrative › Headline | `narrative.headline` | Tailored CV summary; LinkedIn page |
| Narrative › Exit narrative [`story`] | `narrative.exit_story`, `_profile.md` Your Exit Narrative | "This frames everything": the tailored CV summary, interview answers, the first draft of any outreach |
| Narrative › Superpowers [`competencies`] | `narrative.superpowers` | Block B match; level strategy |
| Narrative › Proof points | `narrative.proof_points`, `article-digest.md` (its L1 summary) | Block B evidence ("exact metrics in matching"); the allowlist a tailored CV may claim from, with cv.md; the only proof the inbox triage reads |
| Narrative › Article digest [`digest`] | `article-digest.md` | Block B evidence, quoted per project (hero metrics, architecture, decisions, role); wins over cv.md on a project's metrics; part of the fact gate's `article-digest.md`, so a tailored CV may claim what it states. Imported verbatim from Import |
| Narrative › Language (output language, markets) [`language`] | `language.output`, `language.modes_dir` | Output language: the prose language of every mode's answer (structure stays English). Markets: each one's `modes/{dir}/_shared.md` loads in the evaluation, cover letter and form answers |
| Profile › Targets › Target roles › Primary role | `target_roles.primary` | Archetype classification; the target statement |
| Targets › Target roles › Archetypes | `target_roles.archetypes` | **Block A archetype classification and the North Star dimension** — direct hit 4–5, adjacent 3, mismatch 1–2 |
| Targets › Target roles › Adaptive framing | `_profile.md` Your Adaptive Framing | Tailoring: what to emphasise per archetype and which CV line proves it |
| Targets › Natural level & company-stage calibration [`seniority`] | `_profile.md` Your Natural Level & Company-Stage Calibration | Block A level comparison; level strategy |
| Targets › Compensation (target range, currency, minimum, negotiation scripts) [`salary`] | `compensation.*`, `_profile.md` Your Negotiation Scripts | **Hard-rule gate** (the minimum), the Comp dimension, the offer stage |
| Targets › Location (city, timezone, location policy) | `location.*`, `_profile.md` Your Location Policy | Block A Remote row; location scoring |
| Targets › Visa status (authorized in, needs sponsorship, visa status) [`work-rights`] | `location.authorized_in` / `needs_sponsorship` / `visa_status` | **Work-authorization check**: ⛔ no sponsorship outside the authorized list is a hard stop; ⚠️ unstated is neutral |
| Targets › Culture screen | `culture_screen.require` | Cultural-signals dimension: contradicted criteria cap it at 2/5 |
| Targets › Dealbreakers & blacklist › Dealbreakers [`boundaries.never`] | `dealbreakers` | **Hard-rule gate** before Block A — the evaluation stops and asks "Evaluate anyway?"; triage's Hard DQ list |
| Dealbreakers & blacklist › Red flags in a JD | red flags | Red-flags dimension; triage's soft red flags (−0.5 each) |
| Dealbreakers & blacklist › Blacklist | `data/blacklist.md` | The first gate: a match stops the evaluation and asks; a blacklist entry never changes a score |
| Portals › Tracked companies | `portals.yml` `tracked_companies` | The list Explore scans. Until saved, career-ops' starter list (`templates/portals.example.yml`). Old Watchlist URLs fold in here on the first Portals visit |
| Portals › Job boards | `job_boards` | Read by career-ops' own providers, up to 10 per scan |
| Portals › SEEK (switch, custom searches) [`seek`] | `seek_searches` (`keyword`, `location`, `daterange`) and `seek_site` | **Built from the member's own settings, no SEEK set-up** (`seekBasis`): keywords = Title filter positives, else Primary role + main-target archetypes (3 max); places = Targets › Location (New Zealand / Australia picks the site(s), each city SEEK knows is a search, else the whole country); `daterange` = posting age. Custom lines replace them. **Extension only:** each search is a board in the extension's scan, `/api/capture` parses it with career-ops' `scan-seek.mjs` parser, up to 5 searches × 3 pages; before triage the extension reads each new ad (`read-postings`, v0.2.0+) and its text goes to triage as `jd`. The server never fetches from SEEK |
| Portals › Title filter (positive / negative) [`roles.keywords` / `roles.exclude`] | `title_filter.positive` / `negative` | On top of the archetypes in every scan, the extension's listing filter and Capture; negatives also go in the triage brief |
| Portals › Title filter overrides [`title-overrides`] | `title_filter_overrides` (`companies` + `positive_extra`), one rule per line: `Company, Company: Extra title, Extra title` | Additive to the title filter for those companies only; the Negative list still wins (as buildTitleFilterWithOverrides). Companies match the Tracked companies name or a job board's employer, case and punctuation aside — upstream matches the ATS tenant slug. Applied where a scan's matched jobs are picked: lib/server/scan.ts and lib/extension/discoverMap.ts (the extension's and SEEK's scans, and the stored daily scan) |
| Targets › Location (places) + Portals › Posting age [`scan-filters`] | `location_filter` built from Targets › Location only (each line's country → `always_allow` + `allow`, its city → `allow`; no `block` / `block_hard`) and `max_posting_age_days` (the one field on Portals) | Applied by Explore to both engines' results; hidden roles are counted |
| Portals › Salary, workplace & job type [`job-filters`] | `salary_filter` (`min` + `currency`), `workplace_filter.allow`, `employment_type_filter.allow`, `skip_tiers` (classify-tier.mjs on the title) | scan.mjs's own predicates (vendored as `lib/discover/careerops/job-filters.mjs`) on the job fields providers report (`salary`, `workplaceType`, `employmentType`; SEEK's pay label, work arrangement and work type too). A role that doesn't say passes. The salary floor defaults to Targets › Compensation minimum + currency; `0` turns it off. Applied in Explore and again server-side before triage |
| Portals › Description filters [`description-filters`] | `content_filter` (positive / negative, `word:` / `stem:`), `visa_filter` (enabled, require_mention), `experience_filter` (years, stretch_years, action label / drop) | Upstream's predicates (vendored as `jd-filters.mjs`, `jd-years.mjs`, `title-keywords.mjs`) on the text triage reads, after reading and before the model call; a hidden role is stored dismissed with `filtered`, so it is never read twice. The `yrs:` segment goes on the inbox row's notes. Scan roles only, never a role the member adds. Not mapped: `by_title_keyword`, `min_match`, `rescue_title_misses`, custom visa vocabularies |
| Portals › Priority companies | `_brief.md` Priority Override List | Triage returns PASS whatever the score (enforced in code too); the full evaluation still scores it honestly |
| CV [`master-cv`] | `cv.md` | **ALWAYS** — Block B pass 2, every tailored CV, every answer. The allowlist nothing may exceed |
| Story bank | `interview-prep/story-bank.md` | Interview-prep block of the evaluation (which story answers which question); outreach drafts |
| LinkedIn | — | The LinkedIn page — a JobHackers extra |

Every mode receives these as JSON under their stored keys, preceded by `PROFILE_KEY_LEGEND` (`lib/modes/context.ts`), which names each key as career-ops does.

## Intake — how the documents get in

The portal's **Intake** page (`/intake`, `components/intake/IntakeView.tsx`) is career-ops' `intake` mode and first-run onboarding laid over the profile, CV and story bank:

| Step | Portal |
|---|---|
| Documents in | Add files (.pdf / .docx / .md / .txt) or paste; each tagged with its kind (`lib/intake/targets.ts` → `SOURCE_KINDS`): CV, LinkedIn "Save to PDF", diploma, reference letter, an AI assistant's export (`lib/intake/aiExportPrompt.ts`), something else |
| Text extraction | `app/api/intake/extract` (`unpdf`, `mammoth`; a scan with no text layer is refused: paste it instead) |
| Mapping | `app/api/intake/propose`: Haiku, forced tool call with a fixed schema; one proposal per registry field (`INTAKE_TARGETS` = every field of every section except those stored in another section's fields, i.e. Portals › Title filter), each with `source` and `confidence`, conflicts in `note` |
| Confirmation | Proposals grouped Profile/Search › page › section; ticked by default only when stated directly and the field is blank; a proposal that would replace a value shows "what's there now" and starts unticked; every value editable |
| Write | `Apply` merges field by field into `users/{uid}/workbook/sections`; `users/{uid}/intake/state` records each source's SHA-256 so the same document shows "brought in {date}" next time |
| Onboarding questions | `INTAKE_QUESTIONS`: name/email/location, target roles, compensation range and minimum, city and timezone, visa status, superpower, best achievement, deal-breakers, company stage, the story, the archetypes — listed on Intake while still blank (`openQuestions`) |

## What career-ops has that the portal does not

| career-ops | Status |
|---|---|
| Portal scanner (`scan.mjs`, `portals.yml`) | **In the app** — Explore, with career-ops' providers and filters vendored; see GAP_ANALYSIS §C |
| PDF CV | **In the app** — the application kit's *CV PDF*: career-ops' `pdf` mode (content step, `lib/modes/pdfPrompt.ts`) emits the JSON Input Schema in a `<<cv-json>>` envelope; `lib/pdf/cvHtml.ts` fills the vendored `templates/cv-template.html` + `sections/*.html`; `app/api/pdf` prints it with headless Chromium and the browser downloads it. Nothing is stored server-side: the payload stays on the row (`cvPayload`) and the report's `**PDF:**` line names the file |
| PDF cover letter | Not in the app yet. The cover letter is Markdown on the row (and the print view) |
| `voice-dna.md`, writing samples | A Profile › Narrative › Voice section, later |
| `modes/_custom.md` house rules, `retro` | Not applicable to a web member |
| Block G signals 8–15, 17, 19–22 (the jurisdiction YAML tables) | Rendered `— not evaluated` until ported |
| `spend_tier` | Admin › Models picks the model per mode; the tiers are the defaults |
