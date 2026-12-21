# JobHackers browser extension

Capture the careers page you're on — one posting or a whole list — into your JobHackers Pipeline inbox. Manifest V3; one
source tree builds for Chrome (and Edge, Brave, Arc, Opera) and Firefox.

## How it works

- **No parsing in the extension.** The popup asks the background to snapshot the page you're on (`activeTab` — only
  when you click), and the background sends `{ url, html, title }` to `POST /api/capture`. The app classifies it with
  the same code Explore and *Evaluate a posting* use. Parser fixes ship with the app; the extension never needs a
  store re-review for them.
- **One contract.** Everything the extension sends or receives is typed in [`lib/extension/contract.ts`](../lib/extension/contract.ts);
  that is the only app file it imports. An outdated build gets `426` and tells you to update.
- **Connecting.** *Connect* opens `/extension/connect?state=<nonce>` in a normal tab. Once you're signed in and say yes,
  the app mints a Firebase custom token for you (claim `ext: true`) and posts it to its own window; `app.js`, the content script on the
  app's own pages, relays it to the background, which checks the nonce and signs in. From then on Firebase Auth
  (its `web-extension` build) holds and refreshes the session in the extension's own storage. Tokens never travel in URLs.
- **Reads and writes.** `GET /api/extension/me` (keywords, tracker URLs, tracked companies) once per popup open;
  `POST /api/extension/inbox` (idempotent on the normalised URL — a double-click never makes two rows) and
  `POST /api/extension/track-company` (one line per host in Portals › Tracked companies). *Evaluate* puts the
  posting in the inbox with its text and verdict, then opens the row at `/pipeline/<id>`.
- **My portals — the scan in your browser.** The popup's second view reads every tracked careers page (Tracked
  companies, plus any Watchlist URL not yet folded into them) the way a person would: a hidden tab per board, wait until the list stops changing
  (`src/content/settle.ts`), snapshot, `/api/capture`, follow "next" up to five pages, close. This is career-ops'
  Playwright read without Playwright: the member's own session renders the page, so script-drawn lists and signed-in
  sites read like any other. The orchestrator (`src/background/scan.ts`) is a state machine over a driver interface
  and is unit-tested in node; `scanDriver.ts` is the browser. Sites are read only after the member allows them — one
  prompt listing every host, asked from the popup click — via `optional_host_permissions`; nothing is granted at
  install. Results stay in the popup until the member puts roles in the inbox.
- **Every day, if they want.** *My portals* has a switch: scan daily at an hour of their choosing while the browser is open
  (`alarms`; a stale last scan also runs on browser start). The icon shows a count of what's new — matched roles not on
  the tracker — and clears when they look. Off by default; no permission prompts from a scheduled run (there's no click).
- **Fill form — career-ops' apply, in your own tab (v0.3.0).** The Application kit's *Fill the form for me* names the
  role over the bridge (`apply-start`) and opens the posting. On the application form, the popup opens on *Fill form*:
  *Read this form* injects `applyPage.js` (career-ops' own field extractor, vendored) into the tab, keeps the frame with
  the most fields, and sends the fields to `POST /api/extension/apply/prefill`, which drafts one answer per field and
  gates them — a visa, sponsorship, salary or demographic question comes back blank unless the profile states the
  answer. The member edits the answers in the popup (kept in the background: a popup closes on any click outside it),
  `POST /api/extension/apply/gate` gates what is about to be typed, and `applyPage.js` types it. It never presses
  Submit or Enter, never ticks a consent box, never types into a password field, and leaves any value the member typed
  themselves. One file only: the role's CV PDF (`POST /api/extension/apply/cv`, the same PDF the kit downloads) goes on
  a field labelled résumé / CV when the member leaves that on in the review — never on a cover-letter, portfolio or
  unlabelled upload, and never over a file they already chose. `src/background/apply.ts` is the orchestrator; the rules are in the header of
  `src/content/applyPage.ts`. A form inside a frame from another site needs that origin allowed once (asked from the click).
- **Permissions:** `activeTab`, `scripting`, `storage`, `alarms`, host access to the app origin; optional host access per careers site, granted by the member when they first scan it.

## Build

```bash
npm run ext:build            # → extension/dist/chrome and extension/dist/firefox
npm run ext:watch            # rebuild on change (with inline source maps)
EXT_APP_ORIGIN=http://localhost:3000 npm run ext:build   # a build that talks to your dev server
```

The Firebase web config (`NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_APP_ID`) is read from the
environment or `.env.local` and baked in. It is public by design; nothing secret goes into the bundle.

## Load it unpacked

- **Chrome / Edge / Brave / Arc:** `chrome://extensions` → Developer mode → *Load unpacked* → `extension/dist/chrome`.
- **Firefox:** `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on…* → `extension/dist/firefox/manifest.json`.

Click the icon → *Connect* → finish in the tab → click the icon again on any careers page.

## Layout

```
extension/
  manifest.base.json     shared manifest; build.mjs adds the per-browser background block
  build.mjs              esbuild: background (ESM), app.js + popup.js (IIFE), statics, two manifests
  src/background/        auth.ts (session) · api.ts (the API) · apply.ts (fill form) · scan.ts (orchestrator) · scanDriver.ts (tabs) · schedule.ts (daily) · index.ts (messages)
  src/content/           app.ts (on the app's pages: connect relay + Explore bridge) · settle.ts (injected: snapshot once the DOM is quiet) · applyPage.ts (injected on click: read and fill an application form)
  src/content/connect.ts relays the connect page's message to the background
  src/popup/             popup.html · popup.css · popup.ts (this page) · scanView.ts (my boards) · applyView.ts (fill form) · shared.ts
  src/shared/            browser.ts (chrome/browser shim, baked constants) · messages.ts (typed runtime messages)
```

`npm run typecheck` covers the extension (`extension/tsconfig.json`: Chrome types, worker lib); `npm run lint` covers its sources.
