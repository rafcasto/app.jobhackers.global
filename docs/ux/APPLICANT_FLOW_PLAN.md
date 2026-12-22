# Plan: Applicant-flow navigation (from `ux-mockup/flow.html` v3)

**For:** Claude Code (implementation)
**Source of truth for look and flow:** `ux-mockup/flow.html` (open it, click through every sidebar row). Where this plan and the mockup differ, this plan wins: it accounts for the real code.
**Kind of change:** reorganization only. New pages are thin compositions of components that already exist.

---

## 0. Hard rules (read before any code)

1. **No status changes.** `lib/pipeline/stages.ts` is not edited: same 12 states, same labels ("Assessment" stays "Assessment"), same ranks, same `stageOf` / `funnelRank`.
2. **No feature added or removed.** Every tool, sheet, panel and page reachable today stays reachable (a sidebar row, a section page, the command palette, or its old URL). New pages only *compose* existing components and link into existing routes.
3. **No new automation.** A step writes a status only where the code already does it today:
   - Inbox Skip → `skip` (`InboxView`)
   - Evaluate sheet → `evaluated` / `skip` / `discarded` (`EvaluateSheet`)
   - "Mark as Skip" → `skip` (`ApplicationPage` ~L123–128)
   - Apply checklist "I applied" → `applied` (`ApplyChecklistView`)
   - Outcome panel → `hired` / `rejected` / `discarded` (`OutcomePanel`)
   - Reply suggestions → `responded` / `interview` / `offer` / `rejected`, only after the user confirms (`MailSuggestions`)
   - Assessment is set only by the status select or a board drag (as today). Logging a test in `AssessmentsPanel` does **not** change status.
4. **The board stays editable.** Drag-and-drop in `PipelineBoard` keeps working unchanged.
5. **No new AI calls, no new Firestore fields, no rules or index changes.**

   **The one approved exception is D6, Pitch a role (Phase 8).** It changes how a pitch enters the flow and when it becomes Speculative, to match career-ops. It is the only place rules 2, 3 and 5 are relaxed, and only as far as Phase 8 says.
6. **Old URLs keep working.** Anything moved gets a redirect in `next.config.ts` or keeps its route.
7. **Next.js is not the version you know.** Per `AGENTS.md`, read the relevant guide in `node_modules/next/dist/docs/` before adding routes, `redirects()` or `useSearchParams` usage.
8. **Minimalism (from the mockup):** one primary (red) button per screen, the rest secondary or text links. Show one step at a time, with "Next: … →" at the end of each step. No sidebar counts (D4). No new icons beyond the existing lucide set. Use existing design-system classes (`btn-primary`, `btn-secondary`, `card`, `section-label`, `link`, `quiet`, `EmptyState`, `PageHeader`, `SectionTabs`, `Segmented`); do not port the mockup's CSS.

**Gates after every phase (all must pass):**

```bash
npm run typecheck
```
```bash
npm run lint
```
```bash
npm test
```
```bash
npm run build
```

Then check it in the browser preview: every changed page loads, the console is clean, and the phase's acceptance checks pass.

---

## 1. Target information architecture

Sidebar, top to bottom. Default is **variant A, "pages only"**: no sub-steps in the sidebar; steps live on the page.

**Find & Apply is one group with two rows (decided, supersedes the split below in Phase 6):** `Find jobs` and `Apply`. Each row's pages switch with section tabs above the page (Find jobs = Triage · Evaluate; Apply = Application kit · Follow-ups). Today is the menu's entry 1 and carries no heading, so the numbered headings run 02 to 05.

| Group | Row › Page | Route | Built from (existing) |
|---|---|---|---|
| — | Today | `/today` | `TodayView`, **unchanged** |
| 02 Find & Apply | Find jobs › Triage | `/explore` | `DiscoverView` header (**Scan now** button) + `InboxView` list |
| 02 Find & Apply | Find jobs › Evaluate | `/evaluate` **(new, thin)** | `evaluated` rows with no kit draft; Start application → / Skip reuse existing paths |
| 02 Find & Apply | Apply › Application kit | `/apply` **(new, thin)** | picker + step strip; each tool deep-links to `/pipeline/[id]/kit/<slug>` or `/pipeline/[id]/apply` |
| 02 Find & Apply | Apply › Follow-ups | `/followups` | unchanged page, moved group |
| 03 Meet & convince | Interview kit | `/interview` **(new, thin)** | picker + step strip → `/pipeline/[id]/interview/<slug>`, `/story-bank`, `AssessmentsPanel` |
| 03 Meet & convince | Close the deal | `/close` **(new, thin)** | picker + step strip → `/pipeline/[id]/interview/salary-gap`, `/offer`, Outcome panel on `/pipeline/[id]` |
| 04 Funnel | Board | `/pipeline` | `TrackerView`, board layout by default; list layout kept as a toggle |
| 04 Funnel | Analytics | `/analytics` | unchanged |
| 05 You | True North · Artefacts · Career tools | unchanged | **unchanged rows, tabs and URLs** (Schedule stays in True North › Target companies) |

Kept outside the sidebar, unchanged, still reachable by URL and the palette:
- **Add a job:** the sidebar's **Add a job** button (`AppShell`, opens `AddJobChooser`) **stays**. It is also the secondary button in the Triage header and the phone's Add tab.
- **Find jobs:** `/pipeline/new`, `/pipeline/compare`, `/workspace`, `/capture`
- **Application page:** `/pipeline/[id]/*` (status, evaluation, kit, interview, edit, `apply`, `cv-studio`, `latex`)
- **Interview:** `/story-bank`
- **You:** `/scheduled-scans`, `/portals`, `/profile/*`, `/intake`, `/cv`, `/article-digest`, `/artefacts/import`, `/linkedin`, `/documents`, `/preparation`, `/tools`
- **Other:** `/extension/connect`, `/settings`, `/admin` (admins), `/print`

### Journey map (every page, every status)

Each status's "Set by" uses only status changes that exist today. Pages without steps (Triage, Evaluate, Follow-ups, Board) have no step strip.

| # | Page | Steps (tools → existing routes) | Statuses listed here | How each status is set (existing) |
|---|---|---|---|---|
| 01 | **Triage** `/explore` | Header: **Scan now** (primary), **Add a job** (secondary). List: `InboxView`, including its "Needs review" group (MARGINAL/FAIL) and shortlist save. Per row: **Evaluate** (opens `EvaluateSheet`) · **Skip** | Inbox (`discovered`) | Scan now / Add a job / extension capture → Inbox · **Add a job › Pitch a role** → Inbox (pitch row, no URL, no quick score; Phase 8) · Skip → SKIP (`InboxView`) · Evaluate → Evaluated / SKIP / Discarded (`EvaluateSheet`); on a pitch row Evaluate runs **gambit**: `recommend` send/hold → Evaluated, skip → SKIP |
| 01 | **Evaluate** `/evaluate` | Per card: score (conviction for a pitch), band, apply line, For / Against, "Full report →". **Start application →** · **Skip** | Evaluated (no kit draft), postings and pitches | Start application → no status change (role moves to Apply when its first draft saves) · Skip → SKIP (`markSkip`, as ApplicationPage "Mark as Skip") |
| 02 | **Application kit** `/apply` | 1 Tailor outreach: kit `research`, kit `email`, People section · 2 Tailor CV: kit `tailored-cv`, `cv-studio` (+ `latex`), kit `cv-pdf` · 3 Tailor cover letter: kit `cover-letter` · 4 Fill & submit: kit `answers`, `/pipeline/[id]/apply`; **for a pitch:** the pitch package (cold email, LinkedIn message, memo) and the decision-maker | Evaluated (kit started) | "I applied" in the apply checklist → Applied (`ApplyChecklistView`) · **for a pitch: "I sent the pitch" → Speculative** (Phase 8) · Skip link → SKIP (`markSkip`) |
| 02 | **Follow-ups** `/followups` | Unchanged `MessagingView`: nudges, replies, people writing to you | Applied · Responded · Interview (thank-you), cross-stage by design, as today | Reply suggestion, confirmed by the user → Responded / Interview / Offer / Rejected (`MailSuggestions`) |
| 03 | **Interview kit** `/interview` | 1 Preparation: interview `prep`, `plan`, `practice`; `AssessmentsPanel` (anchor on `/pipeline/[id]`) · 2 STAR stories: `/story-bank` · 3 Interview debrief: interview `debrief` · 4 Red flags: interview `red-flags` | Responded · Assessment · Interview | Status select on `/pipeline/[id]` or board drag → Assessment / Interview / Offer / Rejected · Reply suggestion → Interview / Offer / Rejected. Logging a test in `AssessmentsPanel` does **not** change status. |
| 03 | **Close the deal** `/close` | 1 Negotiate: interview `salary-gap` · 2 Review contract: interview `offer` · 3 Go / No-go: `OutcomePanel` (anchor on `/pipeline/[id]`) | Offer | `OutcomePanel` → Hired / Rejected / Discarded ("I withdrew") |
| 04 | **Board** `/pipeline` | Columns: Evaluated (incl. Speculative, as today: see Known gaps) · Applied · Responded · Assessment · Interview · Offer · Hired · Rejected / Discarded | All in-funnel states + exits | Drag between columns (`PipelineBoard`) · status select · bulk status (List layout) |
| 04 | **Analytics** `/analytics` | Unchanged | (reads all) | none |
| 05 | **You** | Unchanged | — | none |

**Status coverage check (all 12):**

| Status | Where it shows |
|---|---|
| Inbox | Triage |
| SKIP | Hidden: the Board's List layout "show closed/skipped" (as today) |
| Evaluated | Evaluate, or the Application kit once a kit draft exists |
| Speculative | Board (Evaluated column, as today). It's a sent pitch waiting for a reply; it leaves Apply when sent. |
| Applied | Follow-ups |
| Responded | Interview kit and Follow-ups |
| Assessment | Interview kit |
| Interview | Interview kit and Follow-ups (thank-you) |
| Offer | Close the deal |
| Hired | Board |
| Rejected | Board |
| Discarded | Board |

**Pickers** (left list = a filter over `usePipeline().applications`, no new data):
- Evaluate: `evaluated` **and `!kitStarted(app)`**
- Apply: `evaluated` **and `kitStarted(app)`** (postings and pitches), plus the role in `?id=` while its first draft runs
- Interview: `responded`, `assessment`, `interview`
- Close: `offer`
- Follow-ups: unchanged

**One place at a time (decided, D1):** a role is in Evaluate *or* Apply, never both, with no new status and no new field.
`kitStarted(app)` = any kit draft exists: `research`, `tailoredCv`, `cvPayload`, `coverLetter`, `answers`, `email`, or any non-empty `outreach` value. These are the same fields `ApplicationPage` counts for `kitDone` (~L131). Put the helper in `lib/pipeline/kitTools.ts` next to the moved `KIT`/`INTERVIEW` arrays.

**Speculative follows career-ops** (`templates/states.yml`: "Create-a-role pitch in flight (no posting); pre-response"; aliases `spec`, `gambit`; `modes/gambit.md` Step 9).
- A pitch is a role the company has **not posted**. It is not a referral: a referral is a contact type (`internal-referral`), and a referred job with a posting follows the normal path.
- The gambit report sets **Evaluated** (`recommend: send` or `hold`) or **SKIP** (`skip`).
- **Speculative is written only once the candidate confirms the pitch was sent** ("never write `Speculative` for a pitch that has not been sent").
- Speculative is outside the funnel (`funnelStageRank` = 0) and outside the follow-up cadence.
- Pitch lifecycle in the new flow: **Triage** (Inbox) → **Evaluate** (gambit, Evaluated/SKIP) → **Application kit** → **"I sent the pitch"** → Speculative → a reply moves it to Responded / Interview as usual.

**Existing "next step" on the application page stays.** For roles above the apply line it still says "Tailor my CV". Drafting it also counts as `kitStarted`, so the role moves to Apply either way.

---

## 2. Phases

Build the pages first and rewire the nav last, so the sidebar never points at a missing page. Each phase ships on its own and leaves the app working.

### Phase 0: Baseline
- Branch off `main` (e.g. `feat/applicant-flow-ia`).
- Run all gates and record the results: pre-existing failures are not ours to fix.
- Read `node_modules/next/dist/docs/` for routing, redirects and search params.
- Read in full: `lib/nav.ts`, `tests/nav.test.ts`, `components/shell/DesktopChrome.tsx`, `components/shell/MobileChrome.tsx`, `components/shell/CommandPalette.tsx`, `components/pipeline/TrackerView.tsx`, `components/pipeline/DiscoverView.tsx`, `components/pipeline/InboxView.tsx`, `components/pipeline/ApplicationPage.tsx`, `components/pipeline/PipelineBoard.tsx`, `lib/pipeline/boardPref.ts`, `components/AppShell.tsx`, `components/pipeline/MessagingView.tsx`, `components/pipeline/ToolsView.tsx`, `components/pipeline/TodayView.tsx`.

### Phase 1: Shared building blocks (no visible change yet)
Create in `components/flow/`:
- `StepStrip.tsx`: a horizontal list of steps (`{ key, label, sets?: ApplicationState }`), current step from `?step=`, `aria-current="step"`. It shows the status chip only where the table above says so.
- `AppPicker.tsx`: a list of applications filtered by `states`, with the selection in `?id=`. It reuses `CompanyLogo` and the existing status chip, and uses `EmptyState` when there are none.
- `StepTools.tsx`: rows of `{ label, body, href }` with a quiet "Open →" link. Bodies come from the existing `KIT` / `INTERVIEW` arrays (move them unchanged to a new `lib/pipeline/kitTools.ts`, together with `kitStarted(app)`, and import them back into `ApplicationPage.tsx`; don't duplicate copy. `lib/pipeline/kit.ts` already exists for kit parsing: leave it alone).
- `NextStep.tsx`: the "Next: <label> →" button, or the final action passed in.
- `lib/flow/steps.ts`: the step table from §1 as data (page → steps → tool slugs/hrefs). One source for the pages, the tests and the palette.

Extract, with **no change in behaviour**:
- Pull the "Mark as Skip" write (ApplicationPage ~L126–127: `statusEvents` + `patchDoc`) into `lib/pipeline/skip.ts` as `markSkip(uid, app, today, note)`. Point `ApplicationPage` at it. Evaluate (Phase 2) will reuse it.

Tests: `tests/flowSteps.test.ts`:
- Every step's tool slug exists in `KIT`/`INTERVIEW` (or is a known route).
- No slug is listed twice.
- Every status a step shows is a valid `ApplicationState`.
- Every `KIT` and `INTERVIEW` tool appears in exactly one step.
- Every one of the 12 `STATES` is listed on at least one page of the journey map data (`lib/flow/steps.ts`).
- `kitStarted`: no drafts → false; any one draft field → true.
- Pitch rows: `stageOf` is unchanged; a pitch is never `speculative` before "I sent the pitch".

### Phase 2: Find jobs (Triage + Evaluate)
**Triage = `/explore`:**
- Header: `PageHeader` title "Triage", with **Scan now** (primary, the existing `scan` button and its states: "Scanning…", "Scan again", Stop, disabled reasons) and **Add a job** (secondary, opens the existing `AddJobChooser`, same as the sidebar's button today).
- Under the header: one quiet line, "Last scan … · Companies & schedule →", linking to `/profile/target-companies?section=schedule` (existing).
- **Do not** show Scheduled scans or Portals cards on this page.
- Body: render `InboxView` (the same component `TrackerView` uses for `tab === "INBOX"`). Keep DiscoverView's scan details `<details>`, filters and the permission/extension notices, folded below the list.
- Point every in-app link to the inbox at `/explore`, not only DiscoverView's (the redirect in Phase 5 is only a safety net):
  - `DiscoverView.tsx` ~L285 and ~L294
  - `AiHunt.tsx` ~L187
  - `CompareView.tsx` ~L59
  - `TodayView.tsx` ~L137 (the Today *link target* only; Today's content and layout stay unchanged)
- `InboxView`'s empty state links to `/explore`, which is now its own page. When it's embedded on `/explore`, replace that link with a hint to press Scan now (pass a prop; keep the old link when it's rendered elsewhere).
- Keep `LinkedInPaste`, search, filters, keyboard focus and the "Needs review" section of `InboxView` working as they are.
- Triage Skip = the existing Inbox skip. Label it "Skip", with a tooltip or helper text along the lines of "Skip on the quick score".

**Evaluate = `/evaluate` (new):**
- Lists `evaluated` roles **without a kit draft** (`!kitStarted`), highest score first. This includes evaluated pitches, which show a "Pitch" tag and "conviction" next to the score. Speculative roles never show here: they've been sent.
- Each card shows:
  - the score `/5`
  - the band (`bandForScore`, `BAND_LABEL`)
  - a thin bar with the `APPLY_MIN` line
  - "Above/Under your 4.0 apply line"
  - one line of facts from `app.summary`: `seniority` · `remote` · `advertised_comp`.
  - **For / Against (decided):** read from the report with the existing career-ops parser: `scoreLevers(readMachineSummary(app.report))` from `lib/pipeline/careerops/web/machine-summary.mjs` (the same call `ScoreLevers` in `ReportPanels.tsx` makes). **For** = `strengths`. **Against** = `holding` (labelled blocker) + `close` (gaps). Show at most 3 of each, with a "Full report →" link. If the parser returns nothing, show the `summary` facts instead. No new AI output.
  - Actions:
    - **Start application →** (`btn-primary` when score ≥ `APPLY_MIN`, otherwise secondary) goes to `/apply?id=<id>&step=outreach&run=research` and opens kit step 1's first tool (Company research), the same run the application page starts at `/pipeline/[id]/kit/research`. When that draft is saved, `kitStarted` becomes true: the role leaves Evaluate and appears in Apply. No status write; the status stays `evaluated` until "I applied".
    - **Skip** (text link) calls `markSkip` from Phase 1, with the same note format ApplicationPage uses.
  - If the user starts the application and then cancels before any draft is saved, the role stays in Evaluate. That's correct: nothing was started.
- No "New evaluation" card. `/pipeline/new` keeps its route and stays reachable from Add a job, Triage's Evaluate button and the palette.
- Empty state: "Nothing to decide. Evaluate a role from Triage." with a link to `/explore`.

Acceptance: Scan, Stop and Scan again behave exactly as on today's Explore. Inbox Evaluate and Skip work. Evaluate's Skip writes `skip` with a status event. Apply → writes nothing.

### Phase 3: Apply (Application kit)
- New `app/(app)/apply/page.tsx`. Wrap it in `<Suspense>` (it reads search params, as `pipeline/page.tsx` does).
- Layout: `AppPicker` (left: the Apply picker from §1) and the right column, which holds:
  - a focus card: company, role, score, "Open evaluation →"
  - the `StepStrip`
  - the current step's `StepTools`
  - `NextStep`
- **Only the current step's tools show.** The default step is `outreach`.
- The focus card has a quiet **Skip** text link (the same `markSkip`), so a role can still be dropped from the kit.
- The last step's final action is the existing `/pipeline/[id]/apply` checklist link, labelled "I applied →". The status write stays inside `ApplyChecklistView`. Don't duplicate it here.
- Tool links open the existing application page panels (`/pipeline/[id]/kit/<slug>`). The kit's done/total meta on the application page stays as it is.
- Follow-ups: no code change in this phase. It only moves group in Phase 6.

Acceptance: every KIT tool can be reached from `/apply`, and the CV Studio and LaTeX routes are reachable. A role is never listed on both `/evaluate` and `/apply`. With nothing started, the empty state links to `/evaluate`. A role that already had kit drafts before this change shows in Apply.

### Phase 4: Meet & convince (Interview kit + Close the deal)
- `app/(app)/interview/page.tsx`: picker states `responded`/`assessment`/`interview`, with the steps from §1. "Assessments" links to `/pipeline/[id]` with an anchor on `AssessmentsPanel`; add an `id` to its wrapper if it has none (markup only). STAR stories links to `/story-bank`. The last step's final action is "Got an offer? Close the deal →" (`/close`).
- `app/(app)/close/page.tsx`: picker state `offer`. Go / No-go links to `/pipeline/[id]` with an anchor on `OutcomePanel`; add an `id` if needed. The status writes stay in `OutcomePanel`.
- The focus card notes "Move it forward with the status select or a reply suggestion", linking to the status section of `/pipeline/[id]`. **No status control is added on these pages.**

Acceptance: every INTERVIEW tool (prep, plan, practice, debrief, red-flags, offer, salary-gap) can be reached from `/interview` or `/close`. Story bank and Assessments are reachable.

### Phase 5: Funnel (Board)
- `/pipeline` opens in **board** layout by default.
  - Today the board is opt-in. Change only the *defaults*, in two places:
    - `lib/pipeline/boardPref.ts`: `read()` returns `localStorage.getItem(BOARD_KEY) !== "off"` (unset counts as on), and the server snapshot returns `true`. Update the file comment. A user who explicitly turned it off keeps it off.
    - `TrackerView.tsx` ~L33: `parseLayout` returns `"list"` only when the stored value is `"list"`; otherwise `"board"`.
  - Keep the List/Board `Segmented` toggle, the Settings › Display toggle and every List feature (tabs, saved views, bulk status, sponsor sweep, compare, hidden/closed rows, market filter). The "Try the board view" menu item disappears naturally once the board is on.
  - Links to `/pipeline?tab=tracked` (`CompareView`, `MessagingView` "Open pipeline") still work. Relabel only the visible text "Open pipeline" → "Open board".
  - Board as default is **decided** (§4, D2).
- The Inbox tab inside `TrackerView` stays working (deep links `?tab=inbox`). Redirect `/pipeline?tab=inbox` to `/explore`, either client-side in TrackerView (`router.replace`) or in `redirects()` with a `has: [{ type: "query", key: "tab", value: "inbox" }]` condition (check that the Next docs support it).
- Each board column gets a small caption naming its feeding section (Find jobs / Apply / Meet & convince / Close / Exits). Columns, order and drag logic stay unchanged. Inbox and SKIP never show on the board (already the case).

Acceptance: dragging a card between columns writes the same status and event as before. The List layout gives the same result as before.

### Phase 6: Navigation rewire
`lib/nav.ts`:
- `NAV` groups and rows as in §1. Keep the `NavSection` shape, and give new rows `href` values for the new routes.
- Keep `also` on the right rows, so they stay highlighted on their sub-pages:
  - Triage `also`: `/pipeline/new`
  - Evaluate `also`: `/pipeline/compare`
  - Application kit `also`: none. The per-application page `/pipeline/[id]` lights the Board row.
  - Interview kit `also`: `/story-bank`
  - Board `also`: `/pipeline/*` (the application page)
  - You rows: **unchanged** (`also` for `/portals`, `/scheduled-scans`, artefacts hidden pages)
- ~~Rename the "Find & apply" group. The group labels become `Find jobs`, `Apply`, `Meet & convince`, `Funnel`, `You`.~~ **Reversed:** the group stays one, `Find & Apply`, with two rows (`Find jobs`, `Apply`) whose pages are section tabs (see §1). The group labels are `Find & Apply`, `Meet & convince`, `Funnel`, `You`.
- `sidebarItems`, `sectionTabs`, `allPages`: keep their signatures. `allPages` adds `/evaluate`, `/apply`, `/interview`, `/close`, keeps Story bank, Add a job and Settings, and adds `FORMERLY` aliases ("Pipeline" → Board, "Find jobs"/"Explore" → Triage).
- **No sidebar counts (decided).** Do not add badges to rows.
- `tabItems` (phone, 5 tabs): Today · Find (`/explore`, active on Triage/Evaluate) · Add (`/workspace`) · **Funnel** (`/pipeline`, active on Apply/Follow-ups/Interview/Close/Board/Analytics) · You. Keep the tab `key` as `pipeline` if tests or analytics read it; only the label changes.
- `DesktopChrome`: group headings already render from `group`. Check the visual: 16px between groups, 4px within (existing rule).
- `CommandPalette`: uses `allPages`, so no change beyond the data.

`tests/nav.test.ts`, updated so it **keeps the guarantee** that no old destination drops out:
- `BEFORE` is unchanged, plus the new routes must be in the palette.
- The row count assertion becomes **12** for members (Today, Triage, Evaluate, Application kit, Follow-ups, Interview kit, Close the deal, Board, Analytics, True North, Artefacts, Career tools) and 13 with Admin.
- Active-row assertions: `/explore` → triage, `/evaluate` → evaluate, `/apply` → kit, `/interview` and `/story-bank` → interview, `/close` → close, `/pipeline` and `/pipeline/abc` → board, `/followups` → followups. You assertions are unchanged.
- Section-tab assertions for True North and Artefacts are unchanged.

### Phase 7: Polish and verification
- Minimalism pass on the new pages. Check each one:
  - one primary button per screen
  - helper text in `text-jh-mute`, body text no wider than 65ch
  - spacing between groups larger than spacing within them
  - an empty state on every list
- Keyboard: step strip and picker reachable with Tab, `aria-current` on the current step or item, visible focus.
- Phone width: picker stacks above content, step strip scrolls horizontally.
- Run all gates. Click through in the preview:
  - Scan
  - Triage → Evaluate → Start application (role leaves Evaluate when research saves) → Apply → (checklist) Applied
  - Skip from Triage and from Evaluate (both write SKIP and a status event)
  - a create-a-role pitch from Career tools appears in Apply, not Evaluate
  - board opens by default for a new browser; a browser with the board explicitly off stays on List
  - sidebar Add a job button still opens the chooser
  - Follow-ups reply accept
  - Interview steps
  - Close → Outcome → Hired
  - board drag
  - every old URL listed in `tests/nav.test.ts` `BEFORE`, plus the redirects
- Update `docs/` only where a doc describes the old nav (search for "Find & apply").

### Phase 8: Pitch a role (gambit), D6, the approved behaviour change
Goal: a create-a-role pitch enters through **Triage**, like any job, and follows career-ops' gambit lifecycle.
Needs Phases 2 and 3 merged first. Ship it as its own PR.

**Verify first** (read before coding; if any answer is "no", stop and ask the owner):
- The vendored `gambit` mode (`lib/modes/careerops/modes.generated.ts`, wrapper in `lib/modes/vendored.ts` L193) is run today as a Career tool through `/api/modes` and only returns the pitch text ("No PDF, no tracker write").
- The server evaluation (`lib/server/evaluate.ts`, `executeEvaluation`) can run with gambit instructions instead of `EVALUATE_INSTRUCTIONS`, and save `report` + `score` the same way.
- `parseMachineSummary` (`lib/pipeline/careerops/web/...`, used by `summaryForRow`) reads the gambit Machine Summary (`score`, `recommend`, `legitimacy: "N/A (speculative)"`, `mode: gambit`). If it drops `recommend`, read it in the app layer; do **not** edit generated careerops files.

**Build:**
1. **Add a job chooser** (`components/shell/AddJobChooser.tsx`): add a 4th choice, **"Pitch a role (no posting)"**: "A role a company needs but hasn't posted. Lands in Triage; Evaluate runs the gambit." It opens a small sheet asking for Company and Role idea, then creates the row:
   - `state: "discovered"`, `source: "gambit"`, `url: ""` (career-ops: the URL stays empty, it's the dedup key), `score: null`, `market` as `marketOf` already gives for `gambit` ("Your pitch")
   - a status event `null → discovered` with note "Create-a-role pitch (gambit)"
   - it then goes to `/explore`
   - The existing three choices are unchanged.
2. **Triage:** pitch rows (`source === "gambit"`) show a "Pitch · no posting" tag, **no quick score** and no triage call (nothing posted to score). Evaluate and Skip work as on any row.
3. **Evaluate on a pitch row** runs the gambit mode as the evaluation:
   - Save `report` (the gambit report with its Machine Summary), `score` = conviction, and `summary`.
   - Status from `recommend`: `send`/`hold` → **Evaluated**, `skip` → **SKIP**, with a status event (`source: "mode"`, note "gambit: recommend {x}").
   - Reuse the existing run state and badge (`evaluationRun`), so "Evaluating…" works the same.
4. **Evaluate page:** pitch cards show a "Pitch" tag and "conviction". For / Against comes from `scoreLevers`, falling back to the summary facts if the parser returns nothing for a gambit summary.
5. **Application kit, step 4 for a pitch:**
   - Show the pitch package (the Career tool's pitch output for this row, or a link that runs it with company and role pre-filled) and the decision-maker (People section). No form answers or apply checklist.
   - The final button is **"I sent the pitch"** → `speculative`, with a status event (`source: "web"`, note "Pitch sent (gambit)"). It does **not** set `applied` or `appliedAt`.
   - The step strip shows "→ Speculative" on step 4 for pitches.
6. **Career tools › Create-a-role pitch** stays (nothing removed). Its "track it" button (`ToolsView.tsx` ~L45–49 `trackSpeculative`) now creates the row as **`discovered`** (lands in Triage) instead of `speculative`, so it matches career-ops and the new entry. Keep its drafted text (`email`) on the row.
7. **Existing `speculative` rows** are left as they are. No migration.

**Tests** (`tests/pitch.test.ts`):
- the gambit `recommend` → status mapping (send/hold → evaluated, skip → skip)
- a pitch row is never written as `speculative` before "I sent the pitch"
- a pitch row has `url: ""` and no quick score
- `kitStarted` works for pitch rows

**Acceptance:**
- Add a job › Pitch a role → the row appears in Triage.
- Evaluate → gambit report, conviction score, Evaluated (or SKIP).
- Start application → kit → "I sent the pitch" → Speculative, shown on the board.
- A reply suggestion can then move it to Responded or Interview.

### Known gaps from career-ops (not fixed here; separate change)
- `stageOf` (`lib/pipeline/stages.ts`) groups `speculative` with `evaluated`, so Speculative shows in the board's Evaluated column. career-ops shows it as its own branch ("Speculative pitch").
- `nextStepFor` (`lib/pipeline/nextStep.ts` ~L13) treats `speculative` like `evaluated` ("Next: evaluate it" / "tailor your CV"). For a sent pitch, career-ops' next step is waiting for or chasing a reply.

---

## 3. Files touched (expected)

New: `components/flow/{StepStrip,AppPicker,StepTools,NextStep}.tsx`, `lib/flow/steps.ts`, `lib/pipeline/skip.ts`, `lib/pipeline/kitTools.ts`, `app/(app)/{evaluate,apply,interview,close}/page.tsx`, `tests/flowSteps.test.ts`.

Edited:
- `lib/nav.ts`, `tests/nav.test.ts`
- `components/pipeline/DiscoverView.tsx` (header, embed InboxView, inbox links → `/explore`)
- `components/pipeline/InboxView.tsx` (empty-state link prop only)
- `components/pipeline/AiHunt.tsx`, `CompareView.tsx`, `TodayView.tsx` (inbox link targets only), `MessagingView.tsx` ("Open pipeline" → "Open board" text)
- `lib/pipeline/boardPref.ts` (default on)
- `components/pipeline/TrackerView.tsx` (layout default, inbox redirect)
- `components/pipeline/ApplicationPage.tsx` (import KIT/INTERVIEW from `lib/pipeline/kitTools.ts`, use `markSkip`, anchor ids)
- `components/pipeline/PipelineBoard.tsx` (column captions only)
- `next.config.ts` (redirects, if used)
- Phase 8: `components/shell/AddJobChooser.tsx`, `components/pipeline/ToolsView.tsx` (`trackSpeculative` → `discovered`), `components/pipeline/InboxView.tsx` (pitch tag, no quick score), the evaluate run path (`lib/server/evaluate.ts` and its caller) for gambit rows, `tests/pitch.test.ts`

Not touched: `lib/pipeline/stages.ts`, `lib/pipeline/careerops/**` (generated, do not edit), Firestore rules/indexes, API routes, extension, Today, profile/You pages.

---

## 4. Decisions (confirmed by the owner)

- **D1. One place at a time.** A role is in Evaluate or Apply, never both. The split is derived from existing kit drafts (`kitStarted`). CTA: **Start application →**, which drafts Company research (kit step 1) and moves the role to Apply. **Skip** is the alternative.
- **D2. Board is the default** on `/pipeline`. List stays as a toggle.
- **D3. Phone tab label: "Funnel".**
- **D4. No sidebar counts.**
- **D5. For / Against kept**, read from the report's Machine Summary through the existing `scoreLevers` parser (strengths vs blockers + gaps). No new AI output.
- **D6. Pitch a role (gambit) enters through Triage.** Add a job › Pitch a role → Triage (Inbox) → Evaluate (gambit) → Evaluated/SKIP → Application kit → "I sent the pitch" → Speculative. This follows career-ops: Speculative only after the pitch is sent. It is the one approved behaviour change (Phase 8).

If anything else in this plan is unclear while building, stop and ask. Don't guess.

## 5. Out of scope (from the mockup, deliberately not built)
- Sidebar variant B (all steps) and the mockup's test mode / "was" tags / review notes: these are review tools only.
- Any automatic status change not listed in §0.3 or Phase 8.
- The Known gaps from career-ops (board grouping and next-step text for Speculative).
- Renaming any status (including Assessment → Pre-screened).

## 6. Lean UX check (before Phase 6 ships)
Run the mockup's first-click test (top bar → "Start user test", 9 tasks, at least 5 participants). If a task scores below 4 out of 5, change that part of the nav before merging Phase 6. Phases 1–5 can merge first: they add pages but leave the current nav working (Phase 5's board default is visible on its own).
