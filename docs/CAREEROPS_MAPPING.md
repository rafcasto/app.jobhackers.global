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

## What career-ops reads that the portal does not hold

| career-ops | Why not | Where it would go |
|---|---|---|
| `voice-dna.md`, `writing-samples/` | Writing voice is a separate workflow (career-ops' `voice` mode) | A Narrative › Voice section, later |
| `modes/_custom.md` house rules | Procedural, grows from `retro` corrections | Not applicable to a web member |
| `config/cv-facts.json` allowlist | Derived from `cv.md`; the in-app tailoring enforces the same rule in the prompt | — |
| `portals.yml` → `provider` / `api` per company | Needs ATS detection per careers URL | career-ops' `discover-ats.mjs` fills it from the URLs the export provides |

## Gaps closed in this pass

Before this change the Compass had one reader — the coach's system prompt. Fields career-ops scores against that the portal did not capture: proof points, archetype level and fit, adaptive framing, structured work rights (`authorized_in`, `needs_sponsorship`), positive title keywords, currency, culture signals, the do-not-apply list, GitHub. All added, and every one has a column above.
