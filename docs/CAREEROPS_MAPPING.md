# How the Compass feeds the evaluation

What each field on the portal does inside the app. Everything is managed here — there is no export, no import, no file on disk; the Compass, the Artefacts and the tracker are the member's documents in Firestore (`users/{uid}/…`), and the coach reads them straight from there. The rules the evaluation follows are career-ops' (`career-ops-hq/career-ops` — `modes/_shared.md` scoring, `modes/oferta.md` evaluation order, `lib/score-action.mjs` score bands), carried as the mode instructions in `app/api/modes/route.ts`. Each is a named, single-purpose mode — there is no chat.

The modes that read the Compass, in the order a posting meets them:

0. **First pass** (every inbox row, server-side) — `triage`: career-ops' `modes/triage.md` over a brief built from the Compass in `_brief.md`'s shape (`lib/pipeline/triage.ts` → `triageBrief`): identity, target archetypes (as the AI read them), proof points, comp strategy and hard floor, location scoring, hard DQs (Dealbreakers + Do-not-apply), soft red flags, the Priority Override List. Four weighted dimensions (archetype 35 · comp 25 · location 25 · CV match 15, red flags −0.5 each; unknown comp drops out and reweights), one `TRIAGE:` line; PASS ≥ 3.5 · MARGINAL ≥ 3.0 · FAIL below · SKIP when the posting can't be read. The row stays Discovered; the line sits on it (`Application.triage`).
1. **Evaluate a posting** (Tracker) — `evaluate`: `modes/oferta.md` **verbatim**, vendored at a pinned commit (`lib/modes/careerops/upstream.generated.ts`, written by `npm run sync:careerops`; the preface that maps career-ops' files onto the Compass is `lib/modes/evaluatePrompt.ts`). The hosted career-ops app does the same — it tells the agent to read `modes/oferta.md` and follow it exactly — so the report comes out in the same shape. career-ops' `examples/sample-report.md` rides along as the exemplar (shape and register only), the call runs at full effort, and after the stream `reportDrift` (`lib/pipeline/evaluation.ts`) names any required heading missing or out of order before the member saves; `docs/careerops/` holds the report template and the sample for reading. The flow: liveness → blacklist → dealbreaker → agency gates (a hit stops and asks — `needs_confirmation`) → Step 0 archetype detection → A) Role Summary with the culture screen, geo-mismatch and work-authorisation checks → B) two-pass requirement table (importance bands · evidence tiers · the inferred cap · 12-row budget · Gaps) → C) level → D) company type, comp reliability, advertised figure first → E) customisation → F) STAR+R stories → G) legitimacy signals → Verdict (lead) → Risk Summary → Score Evidence (confidence tier, positioning band) → H) at 4.5+ → Cover Letter Draft → Keywords → the JD archived verbatim → the Machine Summary (`batch/batch-prompt.md`'s schema). Five dimensions, one holistic Global; bands 4.5 strong apply · 4.0 apply · 3.0 maybe · below skip (`lib/pipeline/stages.ts`). After the stream the app appends role clarity (`lib/pipeline/roleClarity.ts`) and keyword coverage against the Master CV (`lib/pipeline/keywords.ts`) and archives the JD (`lib/pipeline/evaluation.ts` → `finishReport`); the Machine Summary becomes the tracker row.
2. **Tailor my CV** (an evaluated row) — `tailor-cv`: the Master CV reordered and reworded for one posting; every fact must already be in the Master CV or the proof points.

3. **Draft outreach** (Messaging) — `outreach`: career-ops' `contacto`, one ≤300-character message per contact type.
4. **Classify a reply** (Messaging) — `classify-reply`: career-ops' `reply-watch` labels, the member accepts the tracker change.

## Field by field

| Portal | What reads it |
|---|---|
| Narrative › Contact (name, phone, email, LinkedIn, GitHub, location, portfolio) | The tailored CV header; outreach drafts |
| Narrative › Headline | Tailored CV summary; LinkedIn page |
| Narrative › Bridge story | "This frames everything": the tailored CV summary, interview answers, the first draft of any outreach |
| Narrative › Core competencies | Block B match; level strategy |
| Narrative › Proof points | Block B evidence ("exact metrics in matching"); the allowlist a tailored CV may claim from, with the Master CV |
| True North › Target roles › Job title | Archetype classification; the True North statement |
| True North › Target roles › Archetypes (name — level — fit — what they buy) | **Block A archetype classification and the North Star dimension** — direct hit 4–5, adjacent 3, mismatch 1–2 |
| True North › Target roles › Adaptive framing | Tailoring: what to emphasise per archetype and which CV line proves it |
| True North › Target roles › Keywords to include / Titles to exclude | The member's own title filter when they look at postings (the scanner's `title_filter`, once Discover exists) |
| True North › Seniority (+ natural level by stage) | Block A level comparison; level strategy |
| True North › Salary (range, currency, floor, script) | **Hard-rule gate** (the floor), the Comp dimension, the offer stage |
| True North › Location (base, timezone, policy) | Block A Remote row; location scoring |
| True North › Work rights (authorised in, needs sponsorship, visa status) | **Work-authorisation check**: ⛔ no sponsorship outside the authorised list is a hard stop; ⚠️ unstated is neutral |
| True North › Company type (+ culture signals required) | Cultural-signals dimension: contradicted criteria cap it at 2/5 |
| True North › Boundaries › Dealbreakers | **Hard-rule gate** before Block A — the evaluation stops and asks "Evaluate anyway?"; the triage's Hard DQ list |
| True North › Boundaries › Red flags | Red-flags dimension; the triage's soft red flags (−0.5 each) |
| True North › Boundaries › Do-not-apply companies | The first gate: a match stops the evaluation and asks; a blacklist entry never changes a score |
| Target companies › Tracked companies (Company — careers URL) | career-ops' `tracked_companies`; the URL is a click away on the page, and the list Discover will scan. Until the member saves it, it holds the starter list taken from `templates/portals.example.yml` (`lib/discover/starter.ts`) |
| Target companies › Scan filters (countries, cities, blocked places, maximum posting age) | portals.yml `location_filter` (countries → `always_allow` + `allow`, cities → `allow`, as `onboard-write.mjs` writes them) and `max_posting_age_days`; applied by career-ops' own vendored code (`lib/discover/careerops/`). Until saved: Work rights countries and 45 days |
| Target companies › Watchlist | Boards and careers pages to check by hand |
| Target companies › Priority companies | The triage's **Priority Override List**: a company here returns PASS whatever the score (enforced in code too); the full evaluation still scores it honestly |
| Artefacts › Master CV | **ALWAYS** — Block B pass 2, every tailored CV, every answer. The allowlist nothing may exceed |
| Artefacts › Story Bank | Interview-prep block of the evaluation (which story answers which question); outreach drafts |
| Artefacts › LinkedIn | The LinkedIn page — a JobHackers extra with no career-ops counterpart |

## Intake — how the documents get in

The portal's **Intake** page (`/intake`, `components/intake/IntakeView.tsx`) is career-ops' `intake` mode and first-run onboarding laid over the Compass and Artefacts:

| Step | Portal |
|---|---|
| Documents in | Add files (.pdf / .docx / .md / .txt) or paste; each tagged with its kind (`lib/intake/targets.ts` → `SOURCE_KINDS`): CV, LinkedIn "Save to PDF", diploma, reference letter, an AI assistant's export (`lib/intake/aiExportPrompt.ts`), something else |
| Text extraction | `app/api/intake/extract` (`unpdf`, `mammoth`; a scan with no text layer is refused: paste it instead) |
| Mapping | `app/api/intake/propose`: Haiku, forced tool call with a fixed schema; one proposal per registry field (`INTAKE_TARGETS` = every field of every section), each with `source` and `confidence`, conflicts in `note` |
| Confirmation | Proposals grouped Compass/Artefacts › page › section; ticked by default only when stated directly and the field is blank; a proposal that would replace a value shows "what's there now" and starts unticked; every value editable |
| Write | `Apply` merges field by field into `users/{uid}/workbook/sections`; `users/{uid}/intake/state` records each source's SHA-256 so the same document shows "brought in {date}" next time |
| Onboarding questions | `INTAKE_QUESTIONS`: name/email/location, target roles, salary range and floor, base and timezone, work rights, superpower, best achievement, deal-breakers, company stage, the story, the archetypes — listed on Intake while still blank (`openQuestions`) |

## What career-ops has that the portal does not

| career-ops | Status |
|---|---|
| Portal scanner (`scan.mjs`, `portals.yml`) | Not in the app. Postings are pasted into *Evaluate a posting*; the Target companies page holds the URLs to check |
| PDF CV | **In the app** — the Kit's *CV PDF*: career-ops' `pdf` mode (content step, `lib/modes/pdfPrompt.ts`) emits the JSON Input Schema in a `<<cv-json>>` envelope; `lib/pdf/cvHtml.ts` fills the vendored `templates/cv-template.html` + `sections/*.html`; `app/api/pdf` prints it with headless Chromium and the browser downloads it. Nothing is stored server-side: the payload stays on the row (`cvPayload`) and the report's `**PDF:**` line names the file |
| PDF cover letter | Not in the app yet. The cover letter is Markdown on the row (and the print view) |
| `voice-dna.md`, writing samples | A Narrative › Voice section, later |
| `modes/_custom.md` house rules, `retro` | Not applicable to a web member |
| Block G signals 8–15, 17, 19–22 (the jurisdiction YAML tables) | Rendered `— not evaluated` until ported |
| `spend_tier` | Admin › Models picks the model per mode; the tiers are the defaults |
