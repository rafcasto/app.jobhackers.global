# Alignment assessment — JobHackers vs career-ops

Checked 2026-12-07 against `career-ops-hq/career-ops` main `6dbc19c` (2026-12-06): `modes/` (43 modes), `web/` (its own web UI), the root scripts. Terminology and flow were realigned first — [TERMINOLOGY_REALIGNMENT.md](TERMINOLOGY_REALIGNMENT.md). This is what is left for full alignment.

## Aligned

Navigation, page names, profile fields, inbox → pipeline flow · the 11 states, funnel ranks, rates · `oferta` A–H evaluation, `_shared.md` scoring, Machine Summary, `pdf` — all vendored verbatim · scan: 164/166 providers, location and age filters, dedup vendored · triage, capture, liveness · follow-up cadence per application (`followup-cadence.mjs` ported) · contacts (`contacto`) and reply classification (`reply-watch`).

## 1. Divergences in what exists

| # | Gap | To align |
|---|---|---|
| 1 | ~~Mode instructions paraphrased~~ — **done 2026-12-07**: `cover`, `email`, `contacto`, `deep`, `reply-watch`, `text`, `apply` (answer steps 4b/5b/6/7 only), `interview-prep`, `interview/practice`, `interview/debrief`, `interview-redflag`, `offer-prep`, `triage`, `intake` now run career-ops' own file, synced verbatim (`scripts/sync-careerops.mjs` → `lib/modes/careerops/modes.generated.ts`), behind a preface that maps files and fixes the output the portal reads (`lib/modes/vendored.ts`); `_writing.md` and `heuristics/recruiter-side.md` load where upstream loads them. Left app-written: negotiation (upstream is a script, `negotiation-roi.mjs`). Prompts are now 0.6k–10.7k tokens, in the cached half | — |
| 2 | ~~Block G signals not evaluated~~ — **done 2026-12-07**: signals 8–15 and 19–22 (`modes/oferta-signals/*.md`) and the 8 tables they read ride in the evaluation; the model derives the candidate's jurisdiction key from the profile location. **Signal 17 done (step 10):** `salary-gap.mjs`'s relocation engine (`matchJurisdiction`, `bracketTax`, `computeRelocationAdjustment`), `providers/_salary-text.mjs` and `templates/jurisdiction-relocation-tax.yml` vendored verbatim (`lib/pipeline/careerops/`); the app runs it after the report, from the Machine Summary's `posting_location` / `advertised_comp` and Location › City, and writes the 📍 note, the Risk Summary row and `risk_summary.relocation_purchasing_power` (`computed` / `no_jurisdiction_match`, every other reason left `not_evaluated`). Differences: monthly and hourly figures are not annualised (hourly needs the JD's weekly hours) → not evaluated; the note is written in English. Still out: Signal 15's `invite-match.mjs` cross-check | — |
| 3 | ~~Inbox triage~~ — **decided 2026-12-07: a setting per member** (Config › Triage after a scan): Automatic, the default (career-ops' CLI pipeline), or Manual (career-ops' web: new roles wait in Explore unscored; tick, then Triage). Applies to scans you run and scheduled scans. Capturing a single posting (extension, share sheet) still triages it | — |
| 4 | Assistant chat — **decided 2026-12-07: no chat.** Upstream web has one; the app keeps every AI step a named mode (GAP_ANALYSIS A1) | — |
| 5 | ~~Vendored snapshot behind~~ — **re-synced 2026-12-07** to `6dbc19c`; 165 providers (+`instahyre`) | — |
| 6 | ~~English only~~ — **done 2026-12-07**: Profile › Narrative › Language holds `language.output` (ISO code) and `language.modes_dir` (markets, primary first). Every mode writes human-facing prose in the output language (labels, headings and Machine Summary keys stay English, so parsing holds); each declared market's `_shared.md` (23 vendored) loads in evaluate, cover and form answers as its own cached block. **Step 11:** the primary market's own evaluation file (`angebot.md`, `offre.md`, `kyujin.md`, … — every set in `modes/_markets.md`) layers on `oferta.md` in evaluate, and its apply file (`bewerben.md`, `postuler.md`, …) on the apply answers — English first, English workflow and report format win conflicts, as `_markets.md` says. CV PDF: `lang` now follows `language.output` (pdf.md Step 5; it was fixed to `en`), so the vendored template's `zh-CN` / `zh-TW` / `ja` / `ko` / `ar` typography applies; spellings like `zh-Hans` or `ja-JP` are brought to the template's codes. Not done: `modes` as a list entry (global rules for a market with no set) | — |
| 7 | ~~Follow-ups: retire, enabled, redirects~~ — **done 2026-12-07 (step 9)**: retire directive (`isRetired`, the bell-off button on a follow-up row: out of the cadence, outranks a pin, a follow-up logged after it revives it, same-day ties keep it; counted, listed under "n retired" with Bring back); `follow_ups.enabled` (Config › Follow-ups on, stored as `cadence.enabled`). Redirects not needed: a row keeps its id for life, so follow-ups never change owner | — |
| 8 | ~~No report numbers~~ — **done 2026-12-07 (step 9)**: the first report a row gets hands it the next number (one transaction on `settings/counters`, `reserve-report-num.mjs`'s job); re-evaluation keeps it. Shown as `#NNN` on the row and the application; the tracker CSV's `id` is the number and `report` the upstream filename `{###}-{company-slug}-{date}.md`. Rows evaluated before this get theirs on their next evaluation. PDF column was already there | — |

## 2. Modes missing

- **Done 2026-12-07:** `ofertas` — Pipeline › Compare (upstream web's side-by-side of up to 3 rows, plus the vendored ofertas ranking as the `compare` mode); `batch` — Inbox › Passed triage › Evaluate {n} (headless, one at a time, up to 10, upstream's unattended gate defaults; runs while the tab is open); `auto-pipeline` — a new evaluation saves, then the CV PDF builds by itself (Step 4's answers are oferta's Block H); `outcome` — Status › Outcome on each applied row (outcome.md's types and mapping, append-only journal, verbatim feedback; nothing to archive — the kit stays on the row); `calibrate` — Analytics › Calibration (`calibrate.mjs` computeCalibration ported, its self-test cases as tests).
- **Done 2026-12-07 (step 7):** `discover` — Portals › Find boards by company name (`/api/discover/names`: Greenhouse, Ashby, Lever, Workable, SmartRecruiters probed by name, tick to track); Career tools (`/tools`, one `tool` mode, each running career-ops' own file behind a preface): `titles`, `upskill`, `training`, `project`, `add`, `expand`, `master-profile`, `proposal`, `gambit` (pitch → Track as Speculative), `eu-swe`; on each application's Kit: `ideas`, PDF `hm-audit`, `ats` (judged from the text — upstream's deterministic checks don't run).
- **Done 2026-12-07 (step 12):** LinkedIn alert paste — Pipeline › Inbox › LinkedIn job alerts (paste the email, a saved `.eml`, or links): upstream's `lib/linkedin-import.mjs` and `lib/linkedin-url.mjs` vendored verbatim find each posting, drop tracked ones and read title / company / location; each new job takes the pipeline step (liveness, triage) — the scan's title filters skipped, you picked them — so 3.5+ lands in the inbox and the rest under Needs review (upstream adds them to `pipeline.md` untriaged). `interview` — Career tools › Interview me for my CV: the mode's own text as a conversation, one question per turn, ending at Step 5's preview for the member to apply.
- **Left:** `latex` / `latex-tex` (need a TeX engine), the other regional mode sets.
- **Out of scope (hosted):** `agent-inbox`, `retro`, `update`, `_custom.md`, plugins, live form filler (submits — excluded on purpose), local parsers, `search_queries`.

## 3. Upstream web features missing

- ~~Scheduled scans~~ — **done 2026-12-07** (decision: opt-in per member): `/scheduled-scans` — on/off and a local hour; Vercel Cron calls `/api/cron/scan` hourly (`CRON_SECRET`), which runs the same scan Explore runs (`lib/server/scan.ts`) for each member whose hour has come, keeps the result for Explore, and triages the new roles when triage is automatic (`lib/server/scoreRoles.ts`). Missed runs are picked up the next hour; members beyond the 4-minute budget are due again next hour.
- Explore › AI hunt.
- ~~Inbox tools~~ — **done 2026-12-07**: facet chips (upstream's seniority scale, 24h / 14d / 30d, company-or-role text), sort preference (Best fit / Newest, remembered), a shortlist you evaluate together ("Evaluate {n}", the only step that spends), Skip with Undo, keyboard j / k / s / x / Shift+X.
- ~~Pipeline tools~~ — **done 2026-12-07**: search, score floor (≥ 3.5 / 4 / 4.2), saved views (up to 8, per browser), Download CSV (upstream's columns and formula escape), status for selected rows. Not ported: the commute filter (upstream reads a commute time the app does not keep).
- Application: **Step 14 done 2026-12-07** — on the Evaluation section, in upstream report-view's order: Role Change Radar (baseline = the posting saved on the row, or the first capture; check the public posting or paste; upstream's `role-change-compare.mjs` and `jd-similarity.mjs` vendored, `radar()` ported to `/api/role-radar`, state on the row; blocked / partial / other-posting captures refused), score levers, the report, the prep pack, the company evidence card (responsiveness from your tracker, `computeResponsiveness` ported, 28-day silence window; upstream's card model vendored; the repost axis is left out — `detect-reposts.mjs` is not ported), the score methodology (`machine-summary.mjs` — YAML via the `yaml` package — `score-claims.mjs`, `score-action.mjs` vendored). Apply checklist at `/pipeline/{id}/apply` (`PORTAL_TIPS`, `cvCopyFields`, `pasteCopyFields` vendored; work history and education from the tailored CV as it prints, else cv.md; Mark applied). Skill gaps moves to step 16 (upstream shows it on the CV editor). (**Done 2026-12-07:** evaluation options — upstream's `evaluation-options.mjs` vendored verbatim, Full / Essentials / pick sections, remembered per browser, search only with research, invalid selections rejected before any run; CV Studio at `/pipeline/{id}/cv-studio` — upstream's bullet pairing (Jaccard, greedy, 0.3 floor), same / rewritten / new, tailored / original / own wording, hide / show, add back dropped bullets, one-page preset, conservative tone, live preview; edits bound to the tailored payload and printed by the CV PDF. **Step 13:** the job-keyword coverage meter — the report's extracted keywords the CV as it will print carries, upstream's 75 / 50 bands (`keyword-coverage.mjs` `coverageBand`, vendored), what your edits removed, what is missing; and Rewrite with AI per bullet — upstream's `buildRewritePrompt` / `parseRewrite` (`cv-studio/rewrite.mjs`, vendored) run through the `tool` mode, its four quick instructions, the keywords a rewrite added, Accept / Reject; a rewrite carrying a figure the bullet doesn't is discarded (upstream's bullet check; its cv.md `verify-cv-facts.mjs` check does not run).)
- ~~New application workspace~~ — **done 2026-12-07**: `/workspace`, upstream's kit prompt vendored as the `kit` mode (answers, cover letter, tailored CV, 7 outreach messages, fit summary, gaps), edited in place, saved only on **Mark applied now** (new row, or the existing row for that company and role → Applied).
- Documents page, Preparation page.
- ~~Analytics~~ — **done 2026-12-07**: upstream web's `analytics-metrics.mjs` and `pipeline-sankey.mjs` (with `status-alias.mjs`, `analytics/view-model.mjs`) vendored verbatim; the pipeline Sankey, role mix with average fit, fit-quality tiers, seniority, work mode, top locations, USD compensation; Insights from `analyze-patterns.mjs`'s pure parts (outcome classes, best / worst archetype family by decided outcomes, the score-cutoff rule, ATS-vendor advance rates with the 8-per-vendor floor). Not ported: the weekly cadence chart and analyze-patterns' report-reading signals (tech stack, blockers, role-family Wilson intervals).
- CV: upload PDF / TeX → review → update cv.md, live preview.
- Command palette, first-score view, onboarding banner, company logos.

## Order

1. ~~Re-sync; vendor every mode text plus `_writing.md` and `heuristics/recruiter-side.md`.~~ **Done 2026-12-07.**
2. ~~Block G jurisdiction tables; output language.~~ **Done 2026-12-07** (Signal 17 in step 10, market mode files in step 11).
3. ~~Compare, batch, auto-pipeline, outcome, calibrate.~~ **Done 2026-12-07.**
4. ~~Workspace, CV studio, evaluation options.~~ **Done 2026-12-07.**
5. ~~Inbox shortlist and facets; pipeline views, CSV, bulk status.~~ **Done 2026-12-07.**
6. ~~Analytics: Sankey, insights, compensation, location.~~ **Done 2026-12-07.**
7. ~~Remaining modes.~~ **Done 2026-12-07** (latex, interview and LinkedIn paste left — see §2).
8. ~~Decide: assistant chat, server-side scheduled scans.~~ **Decided and built 2026-12-07:** no chat; triage per member (auto default); scheduled scans opt-in per member.

## Order, round 2 (remaining gaps)

9. ~~Follow-up retire / enabled; report numbers.~~ **Done 2026-12-07.**
10. ~~Signal 17: port `salary-gap.mjs --relocation`.~~ **Done 2026-12-07.**
11. ~~Market evaluation / apply files; `zh-CN` PDF typography.~~ **Done 2026-12-07.**
12. ~~LinkedIn alert paste; `interview` mode.~~ **Done 2026-12-07.**
13. ~~CV Studio: keyword-coverage meter, AI bullet rewrite.~~ **Done 2026-12-07.**
14. ~~Application panels: Role Change Radar, score levers, score methodology, company evidence, prep pack, apply checklist.~~ **Done 2026-12-07** (skill gaps → 16).
15. Documents page, Preparation page.
16. CV upload (PDF / TeX → review → cv.md); skill gaps across the pipeline (`upskill` / `jd-skill-gap.mjs`, on the CV page as upstream has it).
17. Explore › AI hunt.
18. Analytics leftovers: weekly cadence chart, report-reading signals.
19. Command palette, first-score view, onboarding banner, company logos.
20. `latex` / `latex-tex` (export `.tex`; no TeX engine on the server).

Not planned: the commute filter (needs a commute time the app does not keep).

Rough estimate: ~100% on wording and flow, ~72% on features (out-of-scope items excluded).
