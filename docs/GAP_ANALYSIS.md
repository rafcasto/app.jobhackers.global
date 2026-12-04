# JobHackers vs career-ops — gap analysis

Checked against `career-ops-hq/career-ops` v1.41.0 on 2026-12-04. Goal: the web app functions as effectively as career-ops, labelled JobHackers. Two lists: what the app had that career-ops does not (and what was done about it), and what career-ops has that the app still lacks.

## A. In the app but not career-ops

| # | In the app | Upstream | Decision | Status |
|---|---|---|---|---|
| 1 | Chat "coach" — persona, dock on every page, free-form chat | No persona, no chat after onboarding; everything is a named **mode** | Chat dock removed; `/api/coach` → `/api/modes` with four modes (`evaluate`, `tailor-cv`, `outreach`, `classify-reply`); no persona in the system prompt | Done |
| 2 | Seven-stage funnel of our own, with `discovered` | `states.yml` 11 states incl. `hired`; funnel = `funnel-stages.mjs` (Applied 1 → Responded 2 (Rejected counts) → Assessment 3 → Interview 4 → Offer 5 → Hired 6); scan results sit in an inbox before the tracker | Funnel aligned to upstream ranks and cumulative "ever reached" counting; `discovered` kept as the inbox, labelled Inbox | Done |
| 3 | Dashboard rates: % best-fit, % best-fit applied, % human replied (sent ÷ best-fit) | `stats.mjs`: `responseRate`, `interviewRate`, `offerRate` over everApplied; `smallSample` under 10 | Replaced with upstream's three; benchmarks and velocity kept (they are upstream) | Done |
| 4 | Reject patterns (off-archetype / level / comp / red-flags / soft) with a 740-listing seed | `templates/discard-reasons.yml` — 8 canonical ids; `analyze-patterns.mjs` counts the member's own rows only | Adopted the 8 ids as `discardReason`; the evaluation's Machine Summary now emits `discard_reasons`; seed dropped | Done |
| 5 | Target companies ranked Top 3 / 10 / 40 | `portals.yml` `tracked_companies` is one flat list | Flattened to one **Tracked companies** list + Watchlist; existing tiers fold in once on first visit | Done |
| 6 | LinkedIn profile artefact page | No counterpart | Kept as a JobHackers extra | Kept |
| 7 | "True North", "Narrative", "JobHacker Compass" naming and the statement card | Content maps 1:1 to `profile.yml` + `_profile.md` | Kept — this is the JobHackers label | Kept |
| 8 | Industry, company type + culture signals, dealbreakers as structured fields | Free text in `_profile.md`; scored as dimensions | Kept — structured input for the same gates | Kept |
| 9 | Sample-search remnant | — | Removed | Done |
| 10 | Admin page, Firebase auth, Google sign-in, member removal, Settings › You | Local-first, single user | Kept — hosting plumbing | Kept |
| 11 | Design system / brand | None in UI | Kept | Kept |
| 12 | Export to career-ops files (`profile.yml`, `cv.md`, …) | The CLI's user layer | Removed — everything is managed in the app | Done |

Everything else — Intake (incl. the AI-assistant export prompt), evaluation order and score bands, tailoring rules, follow-up cadence defaults, contacts + ≤300-char outreach, reply-classification labels, Story Bank STAR+R, blacklist gate, work-authorisation tiers, benchmarks, censored velocity medians — is career-ops and stays.

## B. career-ops features the app lacks

| Mode / script | What it does | Priority | Status |
|---|---|---|---|
| `cover` | Cover letter with keyword mirroring, angle prompts, approval gate | High | Done — `cover` mode, Kit › Cover letter (four answers first) |
| `apply` / `application-answers` | Draft every form question's answer from CV + story bank; the member submits | High | Done — `answers` mode, Kit › Form answers |
| `email` | Formal application / recruiter email with attachment checklist | High | Done — `email` mode, five variants, Kit › Email |
| `scan` + `providers/` | Zero-token discovery from public ATS feeds → the inbox | High | Done — Discover page, on demand; Greenhouse · Ashby · Lever · Workable · SmartRecruiters |
| `check-liveness`, `detect-reposts`, `posting-guard` | Still open? A repost? Before a token is spent | High | Done — liveness on fetch (closed → Discarded · posting_closed), repost check against the tracker |
| `fetch-jd` / `browser-extract` | Paste a URL, get the posting text | High | Done — `/api/posting`: ATS API → JSON-LD → page text |
| `pdf` | ATS CV + cover letter as PDF | Medium (print view) | Done — `/print/{id}?doc=cv|cover`, one clean document, browser Print → PDF |
| `deep` | Company research with web search | Medium (cost decision) | Done — `research` mode, web search capped at 5/run (`RESEARCH_WEB_SEARCH=off` → the paste-elsewhere prompt, as upstream) |
| `interview-prep`, `interview/practice`, `interview/debrief`, `interview-redflag`, `match-star` | Prep, practice with feedback, debrief, red-flag detector, story matching | Medium | Done — Interview view on the row: prep (with Story Bank mapping), practice (multi-turn mock), debrief, red flags |
| `offer-prep`, `salary-gap`, `negotiation-roi` | Contract walk, lawyer questions, desired/advertised/actual gap | Medium | Done — offer walk-through (describe, never judge), salary gap computed in the sheet + verified-figure talking points |
| `weekly-digest`, `rejection-latency` | Retro analytics | Medium | — |
| `gambit`, `upskill`, `calibrate` | Speculative pitch; skill-gap plan; score calibration | Low | — |
| `voice` / `writing-samples` / `_writing.md` | Write in the member's voice (Tier 2 rules) | Low–Medium | — |
| `_custom.md`, `retro` | House rules that grow from corrections | Low (single-user concept) | — |

## Order of work

1. Realign (A1–A5, A9, A12) — done.
2. High row of B: cover, apply answers, email, URL fetch + liveness, scan → inbox — done.
3. Medium row: print-view PDF, interview suite, offer stage, research — done.
4. Hygiene: README, ESLint (`eslint-config-next`, flat config), `node:test` suites for the pure libs (27 tests), the design-system doc rewritten to what exists, the pre-realignment UX docs archived under `docs/archive/` — done.
