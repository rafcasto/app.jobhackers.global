# JobHackers

The JobHackers portal: [career-ops](https://github.com/career-ops-hq/career-ops) — the open-source AI job search agent — as a hosted web app for members. Everything is managed in the app; nothing is exported to or imported from files.

> Apply better to fewer. Signal over volume. Evidence over keywords. A human decides.

## What a member does here

Pages and their names follow career-ops' own web UI (`web/src/lib/nav-items.ts`); the profile fields follow `config/profile.yml` and `modes/_profile.md`. The renames and why: [docs/TERMINOLOGY_REALIGNMENT.md](docs/TERMINOLOGY_REALIGNMENT.md).

| Page | What it is | career-ops counterpart |
|---|---|---|
| **Today** | Your action queue: follow-ups due, replies to answer, fresh matches this week, evaluated roles awaiting your decision | web `/`, `followup`, `reply-watch` |
| **Explore** | The scan of your portals' careers feeds and job boards (career-ops' providers, vendored), filtered by your archetypes, title filter, location filter and posting age; the latest scan is kept so the page reopens on it. New roles go through triage and land in the Pipeline inbox | web `/explore`, `scan.mjs` + `providers/` |
| **Pipeline** | **Inbox** — roles that passed triage (≥ 3.5 or a priority company) and those that need review, with Keep / Skip. **Tracked applications** — paste a URL or a posting → liveness → the gates (blacklist, dealbreakers, agency — a hit stops and asks) → career-ops' A–H evaluation → a row. The row holds the application kit (research, tailored CV, cover letter, form answers, email) and the interview stage (prep, practice, debrief, red flags, offer walk-through, salary gap), and records the outcome. **Compare** ranks up to 3 rows (ofertas); **Evaluate {n}** batch-evaluates the inbox; a new evaluation can run on into the CV PDF (auto-pipeline) | web `/pipeline`, `data/pipeline.md`, `data/applications.md`, `triage`, `oferta`, `deep`, `cover`, `apply`, `email`, the interview suite, `offer-prep`, `salary-gap` |
| **New application** | Paste a posting and its questions → career-ops' web kit in one run: form answers, cover letter, tailored CV, outreach messages. Edited in place; saved when you mark it applied | web `/workspace` |
| **Follow-ups** | One row per active application with career-ops' cadence — URGENT / OVERDUE / waiting / COLD, the next date, logged follow-ups, a pinned date; then Replies (reply classification) and Contacts (outreach drafts ≤300 characters) | web `/followups`, `followup-cadence.mjs`, `contacto`, `reply-watch` |
| **Portals** | Tracked companies, job boards, title filter, location filter & posting age, priority companies | web `/portals`, `portals.yml`, `_brief.md` priority list |
| **Analytics** | The cumulative funnel, response / interview / offer rates over Applied, lead times, discard reasons, calibration (do your scores predict your outcomes?) | web `/analytics`, `stats.mjs`, `funnel-velocity.mjs`, `analyze-patterns.mjs` |
| **Profile** — Narrative · Targets | Who you are (candidate, headline, exit narrative, superpowers, proof points) and what you aim at (target roles and archetypes, natural level, compensation, location, visa status, dealbreakers, blacklist) | `config/profile.yml`, `modes/_profile.md` |
| **CV** · **Story bank** | The one CV every tailored CV starts from; the STAR+R stories | `cv.md`, `interview-prep/story-bank.md` |
| **LinkedIn** | The LinkedIn profile (a JobHackers extra) | — |
| **Intake** | Documents in (CV, LinkedIn export, diplomas, references, an AI assistant's export) → proposals for every profile, CV and story bank field, confirmed one by one | `intake` |
| **Config** | You, the follow-up cadence, the extension | web `/config`, `follow_ups` |
| **Admin** (admins) | Members; the engine's usage and cost per member, mode, model and day; which model runs which mode | `spend_tier` |
| **Editor** (editors, admins) | Reword the menu, the public pages, the app's main pages (Today, Find jobs, the kits, Follow-ups, True North, Artefacts, Settings, Board, role pages, Evaluate, the kit's drafting forms, CV studio, Career tools, Analytics, Documents, Mail) and the emails, with drafts, a preview, history and the original one click away ([docs/TEXT_EDITOR.md](docs/TEXT_EDITOR.md)) | — |

Every AI step is a named **mode** run against the member's own documents (`app/api/modes/route.ts`; triage in `lib/server/triage.ts`). Each mode runs career-ops' own mode file, synced verbatim at a pinned commit (`npm run sync:careerops` → `lib/modes/careerops/`), behind a short preface that says what stands in for each file and what output the portal reads (`lib/modes/vendored.ts`) — the evaluation (`oferta`), `pdf`, `cover`, `email`, `contacto`, `deep`, `reply-watch`, `text`, `apply`'s answer steps, `interview-prep`, `interview/practice`, `interview/debrief`, `interview-redflag`, `offer-prep`, `triage` and `intake`. There is no chat assistant. No mode sends a message, submits an application or changes a status — the member does. Every model call lands in the usage ledger (`usage` collection) with its cost; the admin picks the model per mode (`config/models`) — by default career-ops' tiers: the evaluation on Sonnet, everything else on Haiku.

Which profile field feeds which part of the evaluation: [docs/CAREEROPS_MAPPING.md](docs/CAREEROPS_MAPPING.md). What is and isn't career-ops in here: [docs/GAP_ANALYSIS.md](docs/GAP_ANALYSIS.md).

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · Tailwind 3 · Firebase Auth + Firestore (one document tree per member under `users/{uid}`) · Firebase Admin on the server routes · Anthropic Claude (Haiku 5.5) for the modes · Vercel.

## Run it

```bash
npm install
cp .env.example .env.local   # then fill it in — see below
npm run dev
```

Open http://localhost:3000. The first run shows the sign-in page; sign in with the admin account below. Everyone else needs an invitation (Admin › Invites).

### Environment

| Variable | What |
|---|---|
| `NEXT_PUBLIC_FIREBASE_*` | The Firebase web config (public). From Firebase console → Project settings → Your apps |
| `FIREBASE_SERVICE_ACCOUNT_BASE64` | The service-account JSON, base64-encoded, for the server routes (admin, intake, modes, posting, discover) |
| `ANTHROPIC_API_KEY` | A key for the modes. A workspace-scoped key works alone |
| `ANTHROPIC_WORKSPACE_ID` | Only with an organisation-wide key: the workspace to bill (`wrkspc_…`) |
| `CRON_SECRET` | A random secret; Vercel Cron sends it to `/api/cron/scan` (the hourly check for members' scheduled scans, `vercel.json`). Without it the route refuses every call. An hourly cron needs a Vercel plan that allows one |
| `RESEND_API_KEY`, `RESEND_FROM` | Password reset emails ([setup](docs/PASSWORD_RESET.md)) and invitation emails: the welcome and the countdown reminders (`/api/cron/invite-emails`, hourly). Invitations also need `MAIL_TOKEN_KEY` and `CRON_SECRET` |
| `INVITE_ONLY_SINCE` | Optional ISO time. Accounts created before it keep their access without an invitation; later ones need one. Defaults to `DEFAULT_INVITE_ONLY_SINCE` in `lib/access/invites.ts` |
| `RESEARCH_WEB_SEARCH` | `on` (default) lets company research and the evaluation (Blocks D and G) use the web-search tool, capped at 5 searches a run; `off` makes research write the prompt to paste into a search-enabled assistant instead, and the evaluation mark those signals not evaluated |

### Firestore

Rules and indexes live in `firestore.rules` / `firestore.indexes.json`; deploy them with the Firebase CLI:

```bash
firebase deploy --only firestore:rules
```

Every document is under its member and only the member (or an admin, read-only) can reach it. The rules also require the `member` (or `admin`) claim, so when upgrading deploy the app first and the rules after it: the app gives existing accounts the claim the next time they open it. Five top-level collections are server-only — no client rule reaches them, the Admin SDK writes them: `usage` (one line per model call) and `config` (`config/models`, the admin's model per mode; `config/inviteEmails`, the edited invitation emails), `invites` (one per invitation, keyed by the link's hash), `passwordResets` (when a member's recent reset emails went out) and `outboundClicks` (one line per click from the landing page to jobhackers.global).

### The first admin

```bash
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='…' node scripts/seed-admin.mjs
```

Sets the `admin` custom claim; the Members page appears in the sidebar after the next sign-in. Admins can make other admins and editors, disable sign-in, and remove a member with everything they stored.

## Develop

```bash
npm run typecheck   # tsc
npm run lint        # eslint (eslint-config-next)
npm test            # node:test over the pure libs — stages, funnel, cadence, evaluation, triage, keywords, role clarity, posting, the scan
npm run build
```

Where things are:

| | |
|---|---|
| `app/(app)/…` | The pages behind the sign-in gate: today, explore, pipeline (inbox · tracked · `[id]` · new), followups, portals, analytics, profile (narrative · targets), cv, story-bank, linkedin, intake, settings (Config), admin. Old `/pipeline/tracker`, `/compass/*`, `/artefacts/*` URLs redirect (`next.config.ts`) |
| `app/api/modes` | The modes — one route, one `mode` name per task, streaming; the evaluation's instructions in `lib/modes/evaluatePrompt.ts` |
| `app/api/triage` | Triage on inbox rows (`lib/server/triage.ts`); `/api/extension/inbox` runs it after every add |
| `app/api/admin/*` | Members · usage ledger sums · model per mode |
| `app/api/editor/*` | Reworded text · emails · history (editors and admins) |
| `app/api/posting` | Fetch a posting URL: ATS API → JSON-LD → page text, with the liveness verdict |
| `app/api/discover` | Explore's scan: the portals' public ATS feeds and job boards; `/score` runs triage on the new roles |
| `app/api/intake/*` | Document text extraction; proposals for the profile, CV and story bank |
| `app/print/[id]` | The tailored CV or cover letter as one clean page — Print → PDF |
| `lib/compass/sections.ts` | The Profile, Portals, CV and Story bank registry: pages → sections → fields. Stored keys never change; labels follow career-ops |
| `lib/pipeline/*` | States, funnel ranks, rates, cadence, the Machine Summary parser and report post-processing (`evaluation.ts`), the triage brief and line (`triage.ts`), `keyword-match.mjs` and `role-clarity.mjs` ported (`keywords.ts`, `roleClarity.ts`) |
| `lib/anthropic/models.ts` | The models, their prices, the cost of a call, the default model per mode |
| `lib/posting/*` | ATS detection and parsing, HTML → text, liveness classification |
| `lib/server/safeFetch.ts` | The guarded fetch (public addresses only, redirects re-checked, size and time caps) |
| `components/pipeline/kit/*` | Every draft sheet, built on `DraftSheet` |
| `DESIGN_SYSTEM_JOBHACKING.md` | The visual system — tokens, type, the one list, the one sheet |

## Deploy

Vercel, Node 24 (`engines` in `package.json`). Set the environment variables above in the project; `FIREBASE_SERVICE_ACCOUNT_BASE64` and the Anthropic variables are server-only. Deploy the Firestore rules separately with the Firebase CLI.

## Credit

The evaluation order, score bands, cadence defaults, state vocabulary, discard reasons, liveness rules and mode designs are career-ops' (MIT, © Santiago Fernández de Valderrama and contributors). This app re-implements them for a hosted, multi-member product. It vendors career-ops' scan providers, location and posting-age filters and dedup verbatim at a pinned commit (`npm run sync:careerops` → `lib/discover/careerops/`), and quotes `modes/oferta.md`, `_shared.md` and the Machine Summary schema in the evaluation prompt.
