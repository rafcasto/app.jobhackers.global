# JobHackers

The JobHackers portal: [career-ops](https://github.com/career-ops-hq/career-ops) — the open-source AI job search agent — as a hosted web app for members. Everything is managed in the app; nothing is exported to or imported from files.

> Apply better to fewer. Signal over volume. Evidence over keywords. A human decides.

## What a member does here

| Page | What it is | career-ops counterpart |
|---|---|---|
| **Today** | Follow-ups due, replies to answer, best-fit roles not yet applied to | `followup`, `reply-watch` |
| **Intake** | Documents in (CV, LinkedIn export, diplomas, references, an AI assistant's export) → proposals for every Compass field, confirmed one by one | `intake`, onboarding |
| **JobHacker Compass** — Narrative · True North · Target companies | Who you are, what you're aiming at, the companies you track | `config/profile.yml`, `modes/_profile.md`, `portals.yml` |
| **Artefacts** — Story Bank · Master CV · LinkedIn | The STAR+R stories, the one CV every tailored CV starts from | `story-bank.md`, `cv.md` |
| **Discover** | The tracked companies' careers feeds (Greenhouse, Ashby, Lever, Workable, SmartRecruiters, Workday), filtered by your archetypes and title keywords; the latest scan is kept so the page reopens on it; one click to the inbox — and the **first pass** runs on the row | `scan.mjs` + `providers/`, `triage` |
| **Tracker** | Paste a URL or a posting → liveness → the gates (do-not-apply, dealbreakers, agency — a hit stops and asks) → career-ops' A–H evaluation (role summary, requirements vs CV, level, comp, customisation, interview plan, legitimacy, verdict, risk summary, score evidence, one score, the full Machine Summary) → a row. The row holds the **Kit** (research, tailored CV, cover letter, form answers, email) and the **Interview** stage (prep, practice, debrief, red flags, offer walk-through, salary gap) | `oferta`, `deep`, `cover`, `apply`, `email`, the interview suite, `offer-prep`, `salary-gap` |
| **Messaging** | Contacts, outreach drafts ≤300 characters, follow-up cadence, reply classification | `contacto`, `followup-cadence`, `reply-watch` |
| **Dashboard** | The cumulative funnel, response / interview / offer rates with benchmarks, lead times, discard reasons | `stats.mjs`, `funnel-velocity.mjs`, `analyze-patterns.mjs` |
| **Admin** (admins) | Members; the engine's usage and cost per member, mode, model and day; which model runs which mode | `spend_tier` |

Every AI step is a named **mode** run against the member's own documents (`app/api/modes/route.ts`; the first pass in `lib/server/triage.ts`). There is no chat assistant. No mode sends a message, submits an application or changes a status — the member does. Every model call lands in the usage ledger (`usage` collection) with its cost; the admin picks the model per mode (`config/models`) — by default career-ops' tiers: the evaluation on Sonnet, everything else on Haiku.

Which Compass field feeds which part of the evaluation: [docs/CAREEROPS_MAPPING.md](docs/CAREEROPS_MAPPING.md). What is and isn't career-ops in here: [docs/GAP_ANALYSIS.md](docs/GAP_ANALYSIS.md).

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · Tailwind 3 · Firebase Auth + Firestore (one document tree per member under `users/{uid}`) · Firebase Admin on the server routes · Anthropic Claude (Haiku 5.5) for the modes · Vercel.

## Run it

```bash
npm install
cp .env.example .env.local   # then fill it in — see below
npm run dev
```

Open http://localhost:3000. The first run shows the sign-in page; create an account with email or Google.

### Environment

| Variable | What |
|---|---|
| `NEXT_PUBLIC_FIREBASE_*` | The Firebase web config (public). From Firebase console → Project settings → Your apps |
| `FIREBASE_SERVICE_ACCOUNT_BASE64` | The service-account JSON, base64-encoded, for the server routes (admin, intake, modes, posting, discover) |
| `ANTHROPIC_API_KEY` | A key for the modes. A workspace-scoped key works alone |
| `ANTHROPIC_WORKSPACE_ID` | Only with an organisation-wide key: the workspace to bill (`wrkspc_…`) |
| `RESEARCH_WEB_SEARCH` | `on` (default) lets company research and the evaluation (Blocks D and G) use the web-search tool, capped at 5 searches a run; `off` makes research write the prompt to paste into a search-enabled assistant instead, and the evaluation mark those signals not evaluated |

### Firestore

Rules and indexes live in `firestore.rules` / `firestore.indexes.json`; deploy them with the Firebase CLI:

```bash
firebase deploy --only firestore:rules
```

Every document is under its member and only the member (or an admin, read-only) can reach it. Two top-level collections are server-only — no client rule reaches them, the Admin SDK writes them: `usage` (one line per model call) and `config` (`config/models`, the admin's model per mode).

### The first admin

```bash
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='…' node scripts/seed-admin.mjs
```

Sets the `admin` custom claim; the Members page appears in the sidebar after the next sign-in. Admins can make other admins, disable sign-in, and remove a member with everything they stored.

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
| `app/(app)/…` | The pages behind the sign-in gate: today, intake, compass, artefacts, pipeline (discover · tracker · messaging · dashboard), settings, admin |
| `app/api/modes` | The modes — one route, one `mode` name per task, streaming; the evaluation's instructions in `lib/modes/evaluatePrompt.ts` |
| `app/api/triage` | The first pass on inbox rows (`lib/server/triage.ts`); `/api/extension/inbox` runs it after every add |
| `app/api/admin/*` | Members · usage ledger sums · model per mode |
| `app/api/posting` | Fetch a posting URL: ATS API → JSON-LD → page text, with the liveness verdict |
| `app/api/discover` | Scan the tracked companies' public ATS feeds |
| `app/api/intake/*` | Document text extraction; proposals for the Compass |
| `app/print/[id]` | The tailored CV or cover letter as one clean page — Print → PDF |
| `lib/compass/sections.ts` | The Compass and Artefacts registry: pages → sections → fields |
| `lib/pipeline/*` | States, funnel ranks, rates, cadence, the Machine Summary parser and report post-processing (`evaluation.ts`), the triage brief and line (`triage.ts`), `keyword-match.mjs` and `role-clarity.mjs` ported (`keywords.ts`, `roleClarity.ts`) |
| `lib/anthropic/models.ts` | The models, their prices, the cost of a call, the default model per mode |
| `lib/posting/*` | ATS detection and parsing, HTML → text, liveness classification |
| `lib/server/safeFetch.ts` | The guarded fetch (public addresses only, redirects re-checked, size and time caps) |
| `components/pipeline/kit/*` | Every draft sheet, built on `DraftSheet` |
| `DESIGN_SYSTEM_JOBHACKING.md` | The visual system — tokens, type, the one list, the one sheet |

## Deploy

Vercel, Node 24 (`engines` in `package.json`). Set the environment variables above in the project; `FIREBASE_SERVICE_ACCOUNT_BASE64` and the Anthropic variables are server-only. Deploy the Firestore rules separately with the Firebase CLI.

## Credit

The evaluation order, score bands, cadence defaults, state vocabulary, discard reasons, liveness rules and mode designs are career-ops' (MIT, © Santiago Fernández de Valderrama and contributors). This app re-implements them for a hosted, multi-member product; it shares no code with the CLI.
