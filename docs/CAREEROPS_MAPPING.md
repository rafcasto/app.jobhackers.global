# How the Compass feeds career-ops

What each field on the portal becomes in career-ops' user layer, and which career-ops mode reads it. Source: `career-ops-hq/career-ops` — `modes/_shared.md` (Sources of Truth, Scoring System), `modes/oferta.md`, `modes/scan.md`, `modes/apply.md`, `config/profile.example.yml`, `modes/_profile.template.md`, `modes/_brief.template.md`, `templates/portals.example.yml`, `templates/story-bank.template.md`, `templates/blacklist.example.md`. Audited 2026-12-03.

The portal reaches career-ops two ways:

1. **Export for career-ops** (every Compass / Artefacts page) — `lib/careerops/export.ts` renders the files below into a zip. Unzipped into a career-ops data root, the CLI and its agents score against *the member's* targeting instead of the template author's.
2. **In the app** — *Evaluate a posting* (Tracker) and *Tailor my CV* (an evaluated row) send the same Compass data and Master CV to Haiku with career-ops' rules as the task (`app/api/coach/route.ts` → `evaluate`, `tailor-cv`). The evaluation follows `oferta`'s order — gates → Block A → work-authorisation tier → Block B two-pass evidence table → five dimensions → one global score → Machine Summary — and the score bands are `lib/score-action.mjs`'s (4.5 strong apply · 4.0 apply · 3.0 maybe · below skip).

## Field by field

| Portal | career-ops file · key | Read by |
|---|---|---|
| Narrative › Contact (name, phone, email, LinkedIn, GitHub, location, portfolio) | `config/profile.yml` → `candidate.*` | CV header (`pdf`), cover-letter contact block, form autofill (`apply`): "authoritative, never overridden by any CV" |
| Narrative › Headline | `profile.yml` → `narrative.headline` | CV summary, LinkedIn |
| Narrative › Bridge story | `profile.yml` → `narrative.exit_story`; `_profile.md` → *Your Exit Narrative* | "This frames everything": PDF summaries, STAR stories, first draft answer |
| Narrative › Core competencies | `profile.yml` → `narrative.superpowers`; `_profile.md` → *Your Cross-cutting Advantage* | Block B match, level strategy |
| Narrative › Proof points | `profile.yml` → `narrative.proof_points[]`; `article-digest.md`; `_brief.md` → *Proof Points*; `_profile.md` → *Portfolio / Demo* | Block B evidence ("exact metrics in matching"); article metrics beat `cv.md` |
| True North › Target roles › Job title | `profile.yml` → `target_roles.primary[]`; `portals.yml` → `title_filter.positive` | scan title filter |
| True North › Target roles › Archetypes (name — level — fit — what they buy) | `profile.yml` → `target_roles.archetypes[]`; `_profile.md` → *Your Target Roles*; `_brief.md` → *Target Archetypes* | **Block A archetype classification and the North Star dimension** — direct hit 4–5, adjacent 3, mismatch 1–2 |
| True North › Target roles › Adaptive framing | `_profile.md` → *Your Adaptive Framing* | Block H / tailoring: what to emphasise per archetype and which CV line proves it |
| True North › Target roles › Keywords to include / Titles to exclude | `portals.yml` → `title_filter.positive / negative` | `scan.mjs` filters every scanned title |
| True North › Seniority (+ natural level by stage) | `archetypes[].level`; `_profile.md` → *Natural Level & Company-Stage Calibration* | Block C level strategy, `gambit` |
| True North › Salary (range, currency, floor, script) | `profile.yml` → `compensation.target_range / currency / minimum`; `_profile.md` → *Comp Targets*, *Negotiation Scripts*; `_brief.md` → *Comp Strategy* | **Hard-rule gate** (`compensation.minimum`), Comp dimension, offer stage |
| True North › Location (base, timezone, policy) | `profile.yml` → `location.city / timezone`, `compensation.location_flexibility`; `_profile.md` → *Your Location Policy*; `_brief.md` → *Location Scoring* | Block A Remote row, location scoring |
| True North › Work rights (authorised in, needs sponsorship, visa status) | `profile.yml` → `location.authorized_in[] / needs_sponsorship / visa_status` | **Work-authorisation check**: ⛔ No sponsorship outside `authorized_in` is a hard stop; ⚠️ unstated is neutral |
| True North › Company type (+ culture signals required) | `profile.yml` → `preferences.company_type`, `culture_screen.require[]` | Cultural-signals dimension: contradicted criteria cap it at 2/5 |
| True North › Boundaries › Dealbreakers | `profile.yml` → `dealbreakers[]` | **Hard-rule gate** before Block A |
| True North › Boundaries › Red flags | `_profile.md` → *Location Policy* notes | Red-flags dimension |
| True North › Boundaries › Do-not-apply companies | `data/blacklist.md` | `scan`, `oferta`, `apply` stop on a match; never a scoring input |
| Target companies › Top 3 / 10 / 40 (Company — careers URL) | `portals.yml` → `tracked_companies[]` (`name`, `careers_url`, `tier`, `enabled`) | the scanner — a company without a URL is exported `enabled: false` |
| Target companies › Watchlist | `portals.yml` → `tracked_companies[]` | the scanner |
| Artefacts › Master CV | `cv.md` | **ALWAYS** — Block B pass 2, every tailored CV, every answer. The allowlist nothing may exceed |
| Artefacts › Story Bank | `interview-prep/story-bank.md` (`### ` blocks, `**A (Action):**` required) | `apply`/`match-star`, interview modes, `npm run star` |
| Artefacts › LinkedIn | — | stays on the portal (career-ops has no LinkedIn file) |

## Intake — how the documents get in

career-ops fills the user layer two ways: the first-run onboarding questions (`modes/_onboarding.md` Steps 2 and 5, written by `onboard-write.mjs`) and the `intake` mode (`modes/intake.md` + `intake.mjs`): documents in `documents/` — CV, LinkedIn "Save to PDF", diplomas, references, an AI assistant's export of what it remembers (`docs/INTAKE_AI_EXPORT.md`) — extracted to text, mapped to proposals, confirmed one by one, written with a source annotation, and fingerprinted so a re-run proposes only new material. The portal's **Intake** page (`/intake`, `components/intake/IntakeView.tsx`) is the same flow laid over the Compass and Artefacts:

| career-ops | Portal |
|---|---|
| `documents/{cv,linkedin,diplomas,references,ai-export}/` | Add files (.pdf / .docx / .md / .txt) or paste; each tagged with its kind (`lib/intake/targets.ts` → `SOURCE_KINDS`) |
| `intake.mjs` text extraction (`pdftotext`; no OCR) | `app/api/intake/extract` (`unpdf`, `mammoth`; a scan with no text layer is refused with the same advice: paste it) |
| `modes/intake.md` Step 3 mapping — CV → experience/skills, LinkedIn → certifications/about, diplomas → degrees, references → competency language, AI export → dated facts with their own confidence | `app/api/intake/propose`: Haiku, forced tool call with a fixed schema; one proposal per registry field (`INTAKE_TARGETS` = every field of every section), each with `source` and `confidence`, conflicts in `note` |
| Step 4 proposal table, confirm per item, never silently overwrite | Proposals grouped Compass/Artefacts › page › section; ticked by default only when stated directly and the field is blank; a proposal that would replace a value shows "what's there now" and starts unticked; every value editable |
| Step 5 write + `data/intake-state.json` fingerprints | `Apply` merges field by field into `users/{uid}/workbook/sections`; `users/{uid}/intake/state` records each source's SHA-256 so the same document shows "brought in {date}" next time |
| Onboarding Step 2 (name, email, location, timezone, target roles, salary range + currency) and Step 5 (superpower, what excites/drains, deal-breakers, best achievement, published work) | `INTAKE_QUESTIONS`: the same questions, each pointing at the section that holds the answer, listed on Intake while still blank (`openQuestions`) |

What the onboarding asks that the portal keeps elsewhere: `spend_tier` (the portal runs one model), `years_of_experience` / `experience_filter` and `location_filter` (scanner settings — `portals.yml` from the export carries title and company filters only), `cv.max_pages` (a PDF concern; the portal has no PDF).

## What career-ops reads that the portal does not hold

| career-ops | Why not | Where it would go |
|---|---|---|
| `voice-dna.md`, `writing-samples/` | Writing voice is a separate workflow (career-ops' `voice` mode) | A Narrative › Voice section, later |
| `modes/_custom.md` house rules | Procedural, grows from `retro` corrections | Not applicable to a web member |
| `config/cv-facts.json` allowlist | Derived from `cv.md`; the in-app tailoring enforces the same rule in the prompt | — |
| `portals.yml` → `provider` / `api` per company | Needs ATS detection per careers URL | career-ops' `discover-ats.mjs` fills it from the URLs the export provides |

## Gaps closed in this pass

Before this change the Compass had one reader — the coach's system prompt. Fields career-ops scores against that the portal did not capture: proof points, archetype level and fit, adaptive framing, structured work rights (`authorized_in`, `needs_sponsorship`), positive title keywords, currency, culture signals, the do-not-apply list, GitHub. All added, and every one has a column above.
