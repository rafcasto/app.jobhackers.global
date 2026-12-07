# JobHackers vs career-ops — gap analysis

Checked against `career-ops-hq/career-ops` v1.41.0, first on 2026-12-04, refreshed 2026-12-06 (after the browser extension, the in-browser scan and the archetype search). Goal: the web app functions as effectively as career-ops, labelled JobHackers. Page and field names in §A describe the app as it was when each row was decided; since 2026-12-07 the app uses career-ops' names — the map is in [TERMINOLOGY_REALIGNMENT.md](TERMINOLOGY_REALIGNMENT.md). Three lists: what the app had that career-ops does not (and what was done about it), what career-ops has that the app still lacks, and — in its own section — how roles are **sourced**, since that is where the two diverge most.

## A. In the app but not career-ops

| # | In the app | Upstream | Decision | Status |
|---|---|---|---|---|
| 1 | Chat "coach" — persona, dock on every page, free-form chat | No persona, no chat after onboarding; everything is a named **mode** | Chat dock removed; `/api/coach` → `/api/modes` with four modes (`evaluate`, `tailor-cv`, `outreach`, `classify-reply`); no persona in the system prompt | Done |
| 2 | Seven-stage funnel of our own, with `discovered` | `states.yml` 11 states incl. `hired`; funnel = `funnel-stages.mjs` (Applied 1 → Responded 2 (Rejected counts) → Assessment 3 → Interview 4 → Offer 5 → Hired 6); scan results sit in an inbox before the tracker | Funnel aligned to upstream ranks and cumulative "ever reached" counting; `discovered` kept as the inbox, labelled Inbox | Done |
| 3 | Dashboard rates: % best-fit, % best-fit applied, % human replied (sent ÷ best-fit) | `stats.mjs`: `responseRate`, `interviewRate`, `offerRate` over everApplied; `smallSample` under 10 | Replaced with upstream's three; benchmarks and velocity kept (they are upstream) | Done |
| 4 | Reject patterns (off-archetype / level / comp / red-flags / soft) with a 740-listing seed | `templates/discard-reasons.yml` — 8 canonical ids; `analyze-patterns.mjs` counts the member's own rows only | Adopted the 8 ids as `discardReason`; the evaluation's Machine Summary now emits `discard_reasons`; seed dropped | Done |
| 5 | Target companies ranked Top 3 / 10 / 40 | `portals.yml` `tracked_companies` is one flat list | Flattened to one **Tracked companies** list + Watchlist; existing tiers fold in once on first visit | Done |
| 6 | LinkedIn profile artefact page | No counterpart | Kept as a JobHackers extra | Kept |
| 7 | "True North", "Narrative", "JobHacker Compass", "Artefacts" naming and the statement card | Content maps 1:1 to `profile.yml` + `_profile.md` | **Reversed 2026-12-07** — renamed to career-ops' words (Profile › Narrative · Targets, CV, Story bank, Portals, Explore, Pipeline, Follow-ups, Analytics). See [TERMINOLOGY_REALIGNMENT.md](TERMINOLOGY_REALIGNMENT.md) | Done |
| 8 | Industry, company type + culture signals, dealbreakers as structured fields | Free text in `_profile.md`; scored as dimensions | Kept — structured input for the same gates | Kept |
| 9 | Sample-search remnant | — | Removed | Done |
| 10 | Admin page, Firebase auth, Google sign-in, member removal, Settings › You | Local-first, single user | Kept — hosting plumbing | Kept |
| 11 | Design system / brand | None in UI | Kept | Kept |
| 12 | Export to career-ops files (`profile.yml`, `cv.md`, …) | The CLI's user layer | Removed — everything is managed in the app | Done |
| 13 | **Archetypes read by AI** — the member describes their target roles in prose; Haiku turns it into named archetypes with ~15 title variants and exclusions each; listing titles are matched against those and labelled with the archetype | `title_filter.positive/negative` is a hand-written keyword list; `titles` mode *suggests* adjacent titles but the member copies them into `portals.yml` by hand | Kept — the keyword list survives as an advanced override ("Extra title keywords" / "Always exclude") | Added 2026-12-06 |
| 14 | **Scan in the member's own browser** — the extension opens each careers page in a hidden tab, settles it, reads it as rendered; daily on an alarm with a badge | Playwright from the checkout (scan Level 1), run by the agent | Kept — it is upstream's Level 1 without a local install, and reaches signed-in and script-drawn pages the server can't | Added 2026-12-05 |
| 15 | **The latest scan is kept** — `users/{uid}/discover/lastScan`, written by the page (server scan) and by the extension (`/api/extension/scan`, incl. the daily alarm's), so Discover reopens on it | `scan-runs.tsv` (counters) and `data/pipeline.md` (the inbox); the scan's own result is the terminal output | Kept — a hosted page has no terminal to scroll back | Added 2026-12-06 |
| 16 | **Admin › Usage and Models** — one ledger line per model call (`usage` collection: member, mode, model, tokens, cache, searches, USD), summed per member / mode / model / day; and which model runs which mode (`config/models`), switchable without a deploy | `spend_tier` in `config/profile.yml` (economy / standard / premium) picks the model per CLI; no per-user accounting (single user) | Kept — multi-member hosting needs the bill per member; the tiers survive as the defaults (evaluation on standard, the rest on economy) | Added 2026-12-06 |

The evaluation report was re-aligned to `modes/oferta.md` on 2026-12-06 (`lib/modes/evaluatePrompt.ts`): the gates stop and ask (blacklist, dealbreaker, agency — `needs_confirmation`), Step 0 archetype detection with "Not a target", Blocks A–H in upstream's order with Block B's importance bands and evidence tiers, Block D's company-type and comp-reliability tables, Block G signals 1–7, 16 and 18, Verdict (lead), Risk Summary, Score Evidence with the confidence tier and positioning band, the Cover Letter Draft, Keywords extracted, the JD archived verbatim, and the full Machine Summary schema of `batch/batch-prompt.md`. What upstream does by script the app does after the stream (`lib/pipeline/evaluation.ts` → `finishReport`): `role-clarity.mjs` and `keyword-match.mjs` ported to TypeScript, the JD archive, Block F's stories offered to the Story Bank. Block G signals 8–15, 17 and 19–22 (the jurisdiction tables) are rendered `— not evaluated` / `not_evaluated` — upstream's first-class state — until they are ported. Web search runs inside the evaluation, capped at 5, as upstream's bounded budget. The evaluation runs on the standard model (Sonnet), the rest on the economy one (Haiku), as upstream's tiers.

Everything else — Intake (incl. the AI-assistant export prompt), evaluation order and score bands, tailoring rules, follow-up cadence defaults, contacts + ≤300-char outreach, reply-classification labels, Story Bank STAR+R, blacklist gate, work-authorisation tiers, benchmarks, censored velocity medians — is career-ops and stays.

## B. career-ops features the app lacks (or has in part)

| Mode / script | What it does | Priority | Status |
|---|---|---|---|
| `cover` | Cover letter with keyword mirroring, angle prompts, approval gate | High | Done — `cover` mode, application kit › Cover letter (four answers first) |
| `apply` / `application-answers` | Draft every form question's answer from CV + story bank; the member submits | High | Done — `answers` mode, application kit › Form answers. Upstream's live Playwright form-filler is deliberately not reproduced |
| `email` | Formal application / recruiter email with attachment checklist | High | Done — `email` mode, five variants, application kit › Email |
| `scan` + `providers/` | Zero-token discovery from public ATS feeds → the inbox | High | Done for tracked companies — see §C. Greenhouse · Ashby · Lever · Workable · SmartRecruiters · Workday, plus plain-HTML listing pages, plus the extension's rendered read |
| `capture` / `capture-server` + the career-ops capture extension | Save the posting you're looking at, without evaluating it | High | Done — the JobHackers extension (Chrome/Firefox, MV3): one click captures a posting or a whole listing into the inbox; `/capture` share target on mobile |
| `check-liveness`, `detect-reposts`, `posting-guard` | Still open? A repost? Before a token is spent | High | Done — liveness on fetch (closed → Discarded · posting_closed), repost check against the tracker |
| `fetch-jd` / `browser-extract` | Paste a URL, get the posting text | High | Done — `/api/posting`: ATS API → JSON-LD → page text |
| `pdf` | ATS CV + cover letter as PDF | Medium (print view) | Done — `/print/{id}?doc=cv|cover`, one clean document, browser Print → PDF |
| `deep` | Company research with web search | Medium (cost decision) | Done — `research` mode, web search capped at 5/run (`RESEARCH_WEB_SEARCH=off` → the paste-elsewhere prompt, as upstream) |
| `interview-prep`, `interview/practice`, `interview/debrief`, `interview-redflag`, `match-star` | Prep, practice with feedback, debrief, red-flag detector, story matching | Medium | Done — Interview view on the row: prep (with story bank mapping), practice (multi-turn mock), debrief, red flags |
| `offer-prep`, `salary-gap`, `negotiation-roi` | Contract walk, lawyer questions, desired/advertised/actual gap | Medium | Done — offer walk-through (describe, never judge), salary gap computed in the sheet + verified-figure talking points |
| `followup`, `reply-watch`, `contacto` | Cadence, reply classification, contact + LinkedIn message | High | Done — the cadence per application as `followup-cadence.mjs` computes it (`lib/pipeline/followups.ts`: urgency, next date, logged follow-ups, pins) on Follow-ups and Today; Follow-ups › Replies and Contacts, `outreach` and `classify-reply` modes |
| `tracker`, `outcome`, `stats`, `funnel-velocity`, `analyze-patterns` | Where everything stands; record the outcome; funnel, rates, lead times, discard reasons | High | Done — Pipeline and Analytics. Upstream's "archive the artefacts" on outcome has no equivalent (the Kit stays on the row) |
| `titles` | Suggest adjacent titles from the CV to broaden the search | Medium | Superseded — the archetype reading expands each archetype to ~15 title variants (A13). What's missing is the *CV-driven* suggestion: "titles your CV would qualify you for that you haven't named" |
| `triage` | Zero-file, fast go/no-go score from `_brief.md` before a full evaluation | Medium | Done — triage on every new role and inbox row (the Pipeline inbox, the extension, the share sheet), server-side after the write (`lib/server/triage.ts`): the brief is built from the profile (`lib/pipeline/triage.ts` → `triageBrief`, `_brief.md`'s shape, plus a **Priority companies** section on Portals for the override list), the posting is fetched once and archived on the row, the model returns the one `TRIAGE:` line, the verdict is re-derived from the score (PASS ≥ 3.5 · MARGINAL ≥ 3.0 · FAIL · SKIP). The row stays Exploreed — nothing is filtered on the member's behalf |
| `ofertas` | Compare and rank several evaluated offers side by side | Medium | Done — Pipeline › Compare (`/pipeline/compare`): up to 3 rows side by side, then the vendored ofertas ranking (`compare` mode) |
| `batch` | Evaluate many inbox URLs with parallel headless workers | Medium | Done — Inbox › Passed triage › Evaluate {n}: sequential headless runs (`lib/pipeline/evaluateRun.ts`) with upstream's unattended gate defaults, up to 10 per run |
| `discover` (names → boards), `discover-new-companies`, `company-funded` | Resolve a list of company names to ATS boards; feed back companies the scanners met; recently funded companies from public feeds | Medium | Partly — Explore already probes Greenhouse/Ashby/Lever/Workable/SmartRecruiters by the company's name when its URL isn't a feed (`boardCandidates`). No "add companies by name" entry, no feedback loop, no funded-company feed. See §C |
| `linkedin-import` | Paste a LinkedIn job-alert email → rows in the pipeline | Medium | — . The extension captures a LinkedIn *page*; nothing reads an alert email. A paste box on the inbox tab, parsed server-side, is a small job |
| `weekly-digest`, `rejection-latency` | Retro analytics | Medium | — |
| `gambit`, `proposal` | Pitch a role the company hasn't posted; Upwork-style proposal | Low | — . The `speculative` state exists for gambit rows; the mode doesn't |
| `upskill`, `training`, `project`, `ideas` | Skill-gap plan across reports; evaluate a course / a portfolio project; ideas to close a JD's gaps | Low | — |
| `calibrate` | Do the scores predict the outcomes? | Low | Done — Analytics › Calibration (`lib/pipeline/calibrate.ts`, calibrate.mjs ported); outcomes recorded on each row (`outcome`) |
| `voice` / `writing-samples` / `_writing.md` | Write in the member's voice (Tier 2 rules) | Low–Medium | — |
| `_custom.md`, `retro`, `agent-inbox` | House rules that grow from corrections; a queue for the next session | Low (single-user, session-bound concepts) | — . Not meaningful in a hosted app without a session |
| `ats` (CV ATS-friendliness score), `text`, `latex`, `latex-tex` | Score a generated CV; markdown / LaTeX exports | Low | — . The tailored CV is Markdown already (`text`); no ATS score, no LaTeX |
| `eu-swe` and `modes/regional/` | Regional calibration before CV / apply / interview | Low | — |
| Plugin system (Gmail, Notion, Apify, registry) | Opt-in integrations | Low | — . Out of scope for a hosted product; Gmail reply-watch would be the one worth a connector |
| `update` | Update the system files with a diff preview | — | n/a — the app deploys |

## C. Sourcing: where roles come from

career-ops has **three sources** in `portals.yml`, read by **four methods** (the scan "levels"), and a few **feeders** that grow the first source. Counted in `templates/portals.example.yml` of v1.41.0.

### C.1 The three sources

| Source | career-ops | JobHackers | Gap |
|---|---|---|---|
| **`tracked_companies`** — one entry = one employer's careers page | 205 entries shipped; provider auto-detected from the URL or set with `provider:`; optional per-company `parser:` script | **Done.** Portals › Tracked companies (`Company — careers URL`, one per line). Explore scans them on the server or in the browser (§C.2). The extension tracks the company you're on with one click (deduped per company, not per host, since 2026-12-06) | **Starter list shipped 2026-12-07** (`lib/discover/starter.ts`): 40 of the template's switched-on companies that our feeds read and that returned roles on a live probe, in template order. Shown and scanned until the member saves Tracked companies (Explore, profile, the extension's `/me`); tracking a company from the extension adds to it; clearing it stays cleared; it shrinks to leave room for any not-yet-folded Watchlist URL in a scan (the Watchlist itself folded into Tracked companies on 2026-12-07). Like upstream it leans AI/tech — starter lists per archetype or industry are the next step |
| **`job_boards`** — multi-employer aggregators, one request returns many companies | 32 entries in the template (SolidJobs IT switched on); any board-wide provider (`provider: remoteok`…) can be listed | **Done 2026-12-07:** Portals › Job boards, by name, from a catalog of the template's 32 entries plus 30 board-wide providers that read with only `provider:` set (RemoteOK, Himalayas, Remotive, WWR, Working Nomads, Jobicy, Hacker News, Tech in Asia, Get on Board…). Read on the server by career-ops' own providers, up to 10 per scan, with either engine; postings keep their own employer and go through the same filters → dedup → scoring → inbox. Default: the template's enabled boards | Kariyer.net left out (22k rows per read) |
| **`search_queries`** — WebSearch strings with `site:` filters, e.g. `site:boards.greenhouse.io OR site:jobs.lever.co "Head of ML" remote` | 42 shipped, most disabled; run only by the **agent** (scan Level 3) — `scan.mjs` itself ignores this section; upstream warns results may be stale | **Not supported.** The server has no search tool | A different animal in a hosted product (a search API per member per scan costs money and returns stale hits). Reframe as *company discovery* — see C.3 |

### C.2 The four methods (scan levels)

| Level | career-ops | JobHackers |
|---|---|---|
| 0 — local parser script per company | `parser.command` + `parser.script`, output `jobs-json-v1` | n/a — no member scripts on a hosted server. Not needed: Levels 1–2 cover what parsers were for |
| 1 — rendered page (Playwright) | Agent-driven, from the checkout | **Done, differently:** the extension renders the page in the member's own browser (hidden tab, settle, snapshot → `/api/capture` classifies it). Reaches signed-in sites. Daily on an alarm |
| 2 — public ATS API | ~160 provider modules (`providers/*.mjs`): every major ATS, dozens of regional boards and aggregators | **Done 2026-12-07, with upstream's own code:** `scripts/sync-careerops.mjs` vendors the provider layer (164 providers, 207 modules incl. `_http.mjs` with its SSRF guard, DNS memoisation and host pacing) into `lib/discover/careerops/upstream/`, with a static index for `resolveProvider`. Explore routes each careers URL through upstream's detect() first; our six readers and the careers-page resolution (embedded board, listing, name probe) are the fallback. `local-parser` left out (member scripts). `undici` isn't a dependency yet: aliased to a throwing stub so upstream falls back to the built-in fetch |
| 3 — WebSearch | 42 `search_queries` | — |
| Verification | `--verify`: Playwright liveness pass after the API pass | Liveness on every posting fetch (`/api/posting`), not on scan results |
| Filtering | `title_filter.positive/negative/seniority_boost` (keywords), per-entry overrides, `content_filter`, `scan_history.tsv` dedup, blacklist | Archetype matcher (A13) + keyword override, dedup against the tracker by normalised URL, blacklist gate at evaluation. No per-company filter override, no `seniority_boost`, no content (JD-text) filter at scan time |
| Location & age | `location_filter` (always_allow / allow / block / block_hard, US states and metros, Remote-title rescue) and `max_posting_age_days` (45 by onboarding); onboarding writes countries → always_allow + allow, cities → allow | **Done 2026-12-07, with upstream's own code:** `scripts/sync-careerops.mjs` vendors scan.mjs's Location filter and Posting-age filter sections plus `providers/_country.mjs`, `lib/location-normalize.mjs`, `lib/us-metros.mjs` into `lib/discover/careerops/` at the pinned commit. Portals › Location filter & posting age holds countries / cities / blocked places / max age; until saved, Authorized in countries and 45 days. Applied in Explore to both engines' results; hidden roles are counted. Not yet: `block_hard`, `strict`, `workplace_policy`, `country_eligibility_filter` |
| Scan → pipeline | `scan.mjs` appends every new, filtered, deduped URL to `data/pipeline.md` and logs it in `scan-history.tsv`; `/career-ops pipeline` then runs liveness → triage gate (PASS ≥ 3.5) → full evaluation | **Done 2026-12-07:** after a scan run in Explore, each new role (deduped by URL and by career-ops' company+role key, vendored as `lib/discover/careerops/dedup.mjs`) gets triage server-side (`/api/discover/score` → `triagePosting`: fetch, liveness, score). ≥ 3.5 (or a Priority company) → created in the inbox already scored; below → the Pipeline inbox › Needs review; closed → dropped. `users/{uid}/discoverCandidates` is the scan history. Up to 60 scored per scan; a kept (extension daily) scan's roles wait under Explore › Unscored. Not yet: the full A–H evaluation as a batch |

The provider gap (6 vs ~160) is mostly long tail — BambooHR, Teamtailor, Breezy, Recruitee, Personio, Rippling, iCIMS, Taleo, SuccessFactors, Oracle Cloud, Eightfold, Phenom are the ones members in NZ/AU/EU would actually hit. Each is 10–20 lines in `lib/posting/ats.ts` (`detectBoard` + `parseBoardJobs` case) with a fixture; `providers/*.mjs` upstream documents every endpoint.

### C.3 The feeders (growing `tracked_companies`)

| career-ops | What it does | JobHackers |
|---|---|---|
| `discover` mode / `discover-ats.mjs` | A list of company names → their ATS boards, previewed, written to `portals.yml` with `--write` | Partly: the probe exists inside Explore (`boardCandidates`), but there's no "paste names, get boards, tick to track" flow |
| `discover-new-companies.mjs` | Companies the scanners met but nobody configured → candidates | — . Aggregator rows (once C.1 is done) are exactly this signal: "companies hiring for your archetypes you don't track yet" |
| `company-funded.mjs` | Recently funded companies from structured public feeds, for review | — |
| `linkedin-import.mjs` | Paste a LinkedIn alert email → rows | — (the extension captures LinkedIn *pages*) |
| `scan-hn.mjs`, `scan-seek.mjs`, `scan-topdev.mjs`, `scan-interamt.mjs` | Standalone scanners for one board each | — (Seek matters for NZ/AU members) |

### C.4 Recommended order

1. **Aggregators as a board kind** (`job_boards`). Add `Ats` kinds `remoteok`, `remotive`, `weworkremotely`, `himalayas`, `hackernews` to `lib/posting/ats.ts`; `BoardJob` gains `company`; `detectBoard` recognises their hosts so job boards get their own Portals section (done: Portals › Job boards) (help text: "careers pages and job boards"). Server scan only. Pass archetypes into `/api/discover` at the same time so the matcher does the filtering — on an aggregator that is the whole product.
2. **Long-tail ATS providers** by member demand: Teamtailor, BambooHR, Breezy, Recruitee, Personio, Rippling, then the enterprise ones (iCIMS, Taleo, SuccessFactors, Oracle, Eightfold, Phenom). Seek via its public listing for NZ/AU.
3. **Company discovery, not web search.** (a) "Add companies by name" on Portals: paste names → `boardCandidates` probes → tick to track (upstream `discover --write`). (b) "More companies like these": one Haiku call from archetypes + industry proposes names, same probe — `discover-new-companies` without a search API. (c) Later, a shared nightly index of boards per vendor (their public sitemaps) so Explore can say "companies hiring for your archetypes you don't track yet" — one cost for all members; this is what `search_queries` was for.
4. **LinkedIn alert paste** on the inbox tab (`linkedin-import`): small, and members already get those emails.
5. **Scan-time refinements** from upstream's filter: per-company include/exclude overrides, a `seniority_boost`, and `--verify`-style liveness on scan results before they enter the inbox.

## Order of work

1. Realign (A1–A5, A9, A12) — done.
2. High row of B: cover, apply answers, email, URL fetch + liveness, scan → inbox — done.
3. Medium row: print-view PDF, interview suite, offer stage, research — done.
4. Hygiene: README, ESLint (`eslint-config-next`, flat config), `node:test` suites for the pure libs, the design-system doc rewritten to what exists, the pre-realignment UX docs archived under `docs/archive/` — done.
5. Extension: capture, My boards, in-browser scan, daily scan — done (PR #14–#16).
6. Archetype search and per-company tracking — done (PR #17).
7. Next: §C.4 in order — aggregators first.
