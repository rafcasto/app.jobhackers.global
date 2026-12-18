# Terminology & flow realignment to career-ops

Checked against `career-ops-hq/career-ops` main on 2026-12-07 — the CLI (`modes/`, `config/profile.example.yml`, `modes/_profile.template.md`, `templates/states.yml`, `templates/portals.example.yml`) and, for page names and flow, upstream's own web UI (`web/src/lib/nav-items.ts` and its views).

Goal: the app reads as career-ops. Upstream words win over JobHackers words. This reverses the "Kept" decision in [GAP_ANALYSIS.md](GAP_ANALYSIS.md) A7 (Compass / True North / Narrative).

**Rule for every rename: change labels and routes, never Firestore keys.** Section keys (`true-north`, `master-cv`, `story-bank`, …) stay as stored, so no data moves. Old URLs redirect (`next.config.ts` `redirects`), so links in the extension and in old emails keep working.

## 1. Where the app stands

| Layer | State |
|---|---|
| Tracker states (`lib/pipeline/stages.ts`) | Already upstream's 11 states + funnel ranks. Only `Skip` → `SKIP` label |
| Evaluation (A–H, Machine Summary, gates) | Already aligned to `modes/oferta.md` (GAP_ANALYSIS) |
| Mode names (`/api/modes`) | Mostly upstream names (`cover`, `email`, `deep`→`research`, …) |
| Navigation and page names | **Not aligned** — JobHackers IA (Compass, Artefacts, Discover, Tracker, Messaging, Dashboard) |
| Profile fields | Content maps to `profile.yml` + `_profile.md`, but **labels differ** (Bridge story, Core competencies, Salary range, Boundaries…) |
| UI copy | "member", "first pass", "Watchlist", "To decide" — not upstream words |

## 2. Navigation — target (upstream web IA)

Upstream web nav: Today · Explore · Scheduled scans · Pipeline · Follow-ups · Portals · Analytics · CV · New application · Documents · Preparation · Config.

| Now (label · route) | career-ops (label · route) | Upstream source |
|---|---|---|
| Today · `/today` | **Today** · `/today` | web `/` |
| Discover · `/pipeline/discover` | **Explore** · `/explore` | web `/explore`, `scan.mjs` |
| Tracker · `/pipeline/tracker` | **Pipeline** · `/pipeline` (inbox + tracked applications) | web `/pipeline`, `data/pipeline.md` + `data/applications.md` |
| Tracker › new · `/pipeline/tracker/new` | **Evaluate a posting** · `/pipeline/new` | `oferta` / `auto-pipeline` |
| Application row · `/pipeline/tracker/{id}` | **Application** · `/pipeline/{id}` | web `/pipeline/[id]` |
| Messaging · `/pipeline/messaging` | **Follow-ups** · `/followups` (contacts inside) | web `/followups`, `followup`, `contacto` |
| Compass › Target companies · `/compass/companies` | **Portals** · `/portals` | web `/portals`, `portals.yml` |
| Dashboard · `/pipeline/dashboard` | **Analytics** · `/analytics` | web `/analytics`, `stats.mjs` |
| Artefacts › Master CV · `/artefacts/master-cv` | **CV** · `/cv` | web `/cv`, `cv.md` |
| Compass › Narrative + True North | **Profile** · `/profile/{narrative,targets}` | `config/profile.yml` + `modes/_profile.md` |
| Artefacts › Story Bank | **Story bank** · `/story-bank` | `interview-prep/story-bank.md` |
| Artefacts › LinkedIn profile | **LinkedIn** · `/linkedin` (JobHackers extra, kept) | — |
| Intake · `/intake` | **Intake** (unchanged) | `intake` mode |
| Settings · `/settings` | **Config** · `/settings` | web `/config` |
| Admin | Admin (hosting, kept) | — |

Groups "JobHacker Compass", "Artefacts" disappear. Sidebar groups become: *Search* (Explore, Pipeline, Follow-ups, Portals, Analytics) · *You* (Profile, CV, Story bank, LinkedIn, Intake).

## 3. Profile field labels → `profile.yml` / `_profile.md`

| Now | career-ops | Upstream key / heading |
|---|---|---|
| Narrative (page) | Narrative | `narrative:` |
| True North (page) | Targets | `target_roles:`, `compensation:`, `location:` |
| Contact details | Candidate | `candidate:` |
| Headline | Headline | `narrative.headline` |
| Bridge story | Exit narrative | `narrative.exit_story`, `## Your Exit Narrative` |
| Core competencies | Superpowers | `narrative.superpowers` |
| Proof points | Proof points | `narrative.proof_points` |
| Target roles · Role archetypes | Target roles · Archetypes | `target_roles.primary/archetypes` |
| Adaptive framing | Adaptive framing | `## Your Adaptive Framing` |
| Seniority · Natural level by company stage | Natural level & company-stage calibration | `## Your Natural Level & Company-Stage Calibration` |
| Salary range · Target range · Walk-away floor | Compensation · Target range · Minimum | `compensation.target_range/minimum` |
| Negotiation script | Negotiation scripts | `## Your Negotiation Scripts` |
| Location · Remote/hybrid/relocation policy | Location · Location policy | `location:`, `## Your Location Policy` |
| Work rights · Authorised to work in · Need sponsorship | Visa status · Authorized in · Needs sponsorship | `location.visa_status/authorized_in/needs_sponsorship` |
| Boundaries · Dealbreakers | Dealbreakers | `_shared.md` gates |
| Do-not-apply companies | Blacklist | `templates/blacklist.example.md` |
| Target industry, Company type | removed: career-ops' profile has neither (company stage is `seniority.calibration`) | — |
| Culture signals | Targets › Culture screen (`culture_screen.require`) | — |

## 4. Portals (was Target companies)

| Now | career-ops |
|---|---|
| Tracked companies | Tracked companies (`tracked_companies`) — same |
| Job boards | Job boards (`job_boards`) — same |
| Watchlist | fold into Tracked companies (upstream has no separate list) |
| Scan filters | Title filter + Posting age (`title_filter`, `max_posting_age_days`); `location_filter` comes from Targets › Location |
| Extra title keywords / Always exclude | Title filter — positive / negative (`title_filter.positive/negative`) |
| Priority companies | Priority companies (`_brief.md` override list) — same |

## 5. Copy & flow words

| Now | career-ops |
|---|---|
| first pass | triage |
| To decide | MARGINAL / below the triage gate |
| Not scored yet | Unscored |
| Discover's inbox tab | Pipeline › inbox (upstream: "{n} in inbox · {n} tracked") |
| Kit | Application kit (upstream word — keep) |
| Interview stage tools | Preparation (`interview-prep`, web `/output`) |
| member (UI copy) | you (internal code comments may keep "member") |
| Skip (status) | SKIP — done 2026-12-08 |

**Flow change**: upstream's scan writes to the **Pipeline inbox**, triage runs there, and the inbox and tracker are two tabs of one page. Now the inbox lives in Discover. Moving it is phase 3.

## 6. Remediation order

1. **Shell & routes** — nav labels, groups, route moves + redirects, page headers. **Done 2026-12-07.** Mobile tabs: Today · Explore · Pipeline · Profile. Settings labelled Config (route kept `/settings`).
2. **Profile** — section/field labels (§3), Intake labels, UI copy (Compass → profile, Master CV → CV / cv.md, Story Bank → Story bank, True North statement → "Your target"). **Done 2026-12-07.** "Tracker" kept where it means the applications list — upstream says it too (`data/applications.md`, "Tracked applications"). Prompt text that still says Compass / Master CV is left for phase 6.
3. **Explore → Pipeline flow** — **Done 2026-12-07.** Pipeline has two tabs, **Inbox** (Passed triage · Needs review, with Keep / Skip) and **Tracked applications**; header reads "{n} in inbox · {n} tracked" (upstream). Explore is the scan: **Unscored** (keyword matches not yet triaged) and **Portals** (each tracked company's and job board's read). "first pass" → triage, "To decide" → Needs review, "Not scored yet" → Unscored, "Dismiss" → Skip, Today's "Best-fit, not yet applied" → "Awaiting your decision". Kept on purpose: triage runs automatically after a scan, as the CLI's `pipeline` mode does — upstream's web UI instead has you shortlist and press "Score {n}". `?tab=inbox|tracked` opens a tab.
4. **Portals** — **Done 2026-12-07.** Sections: Tracked companies · Job boards · **Title filter** (Positive / Negative — `title_filter`, moved here from Targets › Target roles; still stored in `roles.keywords` / `roles.exclude` through the registry's `storedIn`, so no data moved and intake no longer proposes it) · **Location filter & posting age** (was Scan filters; field labels name `always_allow` / `allow` / `block`) · Priority companies. **Watchlist removed**: on the first Portals visit its URLs fold into Tracked companies as `host — URL` lines (after the starter list if Tracked was never saved) and the field is deleted; Explore, `/api/extension/me` and the extension keep reading a not-yet-folded watchlist.
5. **Follow-ups / Analytics / Today / Config** — **Done 2026-12-07.** Copy from upstream's web views: Follow-ups tabs Overdue · Waiting · Replied · Contacts, "Nothing to chase", "Not due yet"; Analytics "Rates that matter" (Applied as denominator), "Funnel — cumulative", the small-sample line; Today gains upstream's **Fresh matches this week** (inbox rows from the last 7 days, "See all {n} →") and its "action queue" intro, "Due today" → "Follow-ups due", "Awaiting your decision" rows open the application; Config's cadence labels are `cadence-settings.tsx`'s (First follow-up · Between follow-ups · Max follow-ups · Reply window · Responded / assessment cadence · Thank-you note); sheet eyebrows Messaging/Tracker → Follow-ups/Pipeline. CV and Story bank intros were set in phase 1.
   **Follow-ups per application — done 2026-12-07.** `lib/pipeline/followups.ts` ports `followup-cadence.mjs`' `computeUrgency`, `computeNextFollowupDate`, `resolveNextOverride` and the analyze loop: one entry per Applied / Responded / Assessment / Interview application, URGENT / OVERDUE / waiting / COLD, next date, sorted by pressure. A logged follow-up (career-ops' `data/follow-ups.md` row: date, channel, contact, notes) is an outbound touch with the application's id, so a draft sent to a linked contact counts too; a pin (`- next #N date (set …)`) is `application.followupPin`. Follow-ups page: the per-application list (ALL / OVERDUE / COLD, search, Log, pin next date, history with remove, Draft to a linked contact), then Replies (`reply-watch`) and Contacts (`contacto`). Today's "Follow-ups due" reads the same entries. Config gains `interview_followups`. One deliberate difference: Responded / Assessment / Interview are timed from the day the state was reached (`stateAt`), not the application date — upstream's tracker has no per-state date, and its own labels describe that day. Not ported: retire directives (`- cleared #N`), `follow_ups.enabled`, duplicate redirects.
6. **Prompts** — **Done 2026-12-07.** Every mode prompt, the intake prompt, the triage brief and code comments say profile / cv.md / story bank / exit narrative / superpowers / blacklist / triage. `contextText` now prefixes the JSON with `PROFILE_KEY_LEGEND` (stored key = career-ops name, e.g. `story.story = narrative.exit_story`), so every mode reads the data in career-ops' terms while the stored keys stay as they are; it is constant, so the prompt cache holds. `ENGINE_RULES`' sources-of-truth list names `profile.yml` / `_profile.md` fields. Triage brief: "Work authorization", "Superpowers", as `_brief.template.md`. Kept: "the member" in prompt prose (a hosted-app word; the report itself already writes "the candidate"), component names `CompassPage` / `TrueNorthStatement`.
7. **Extension** — **Done 2026-12-07.** "My boards" → "My portals", "Boards" → "Portals", the inbox buttons → "Add to inbox" / "Add all {n} matching to inbox" (Capture too), hints point at Portals › Tracked companies / Title filter, the popup opens rows at `/pipeline/{id}`; store listing, manifest description, extension README and the privacy page say Pipeline inbox / Portals / Explore. Shipping it needs a version bump and a store upload — not done.
8. **Pipeline wording audit** — **Done 2026-12-08.** Checked against web `/pipeline` (pipeline-view.tsx, inbox-triage.tsx, shortlist-tray.tsx) and `templates/states.yml`. Fixed: the status label `Skip` → **SKIP**. The Inbox / Tracked switch, stage strip and app-made filters (All · Active · Waiting on them · Waiting on me · Left the funnel) are replaced by upstream's one tab strip — **INBOX · ALL · EVALUATED · SPECULATIVE · APPLIED · RESPONDED · ASSESSMENT · INTERVIEW · OFFER · HIRED · REJECTED · DISCARDED · SKIP**, each with its count, empty stages folded ("+ {n} empty stages" / "Hide empty stages"); ALL leaves out DISCARDED, SKIP and closed postings until "Show {n} closed, skipped, or discarded postings" (pipeline-navigation.mjs, pipeline-freshness.mjs, vendored). The key is upstream's: "{TAB}: meaning" with "What do these mean?" / "Hide key", the score sentence and "No score" (pipeline-legend.mjs, vendored). Saved views keep the tab, as upstream's do (older views open on their stage, else ALL); "This view stays on this page only." Inbox: the passing list is headed "Best fits" / "Fresh — worth a look" / "{n} matches"; "Keep" → **Save to shortlist** (the role also goes on the shortlist); "Evaluate {n}" → **Score {n}**; the batch reads "Score · {company}"; the undo notice loses "Dismiss"; upstream's footer "Save roles worth a look, then score them together — one token spend." Kept on purpose: the **Needs review** section (the app triages every scanned role itself; upstream has no such step), and `?tab=tracked` still opens ALL.
8. **Docs** — **Done 2026-12-07.** README's page table and file map follow the new IA (and its credit line now says what is vendored); CAREEROPS_MAPPING's field table gives portal label · career-ops name · stored key; GAP_ANALYSIS A7 marked reversed, its §B–C status text renamed (§A rows keep the names they were decided under, with a note); DESIGN_SYSTEM's examples renamed.
