# Store listing — JobHackers

Everything the Chrome Web Store and Firefox Add-ons forms ask for, so a release is a copy-paste. Keep it true of the
code: the stores read the manifest and check the claims.

## Identity

- **Name:** JobHackers
- **Short description (≤132 chars):** Capture the careers page you're on — one posting or a whole list — into your JobHackers Pipeline inbox.
- **Category:** Productivity (Chrome) · Other / Productivity (Firefox)
- **Language:** English
- **Homepage:** https://app.jobhackers.global
- **Privacy policy URL:** https://app.jobhackers.global/extension/privacy
- **Support URL:** the JobHackers Global community

## Detailed description

For JobHackers members. Apply better to fewer.

You're on a careers page, or looking at a posting. Click the JobHackers icon:

- **One posting** → its title, company, location, dates and whether it's still open. *Add to inbox* puts it in your Pipeline inbox; *Evaluate* does that and opens the row so you can score it against your Compass.
- **A list of roles** → every posting on the page, the ones matching your archetypes or title filter highlighted, the ones already on your tracker marked. Add one, or all the matches, in one click. *Track this company* adds the careers page to your Portals so Explore scans it for you from then on.

It reads the page as your browser shows it — so it works on the pages a server can't read: careers lists drawn by script, sites behind verification walls, LinkedIn. It reads a page only when you click, sends it only to your JobHackers account, and keeps nothing itself.

Requires a JobHackers account.

## Permission justifications (Chrome's "Privacy practices" tab)

| Permission | Why |
|---|---|
| `activeTab` | To read the careers page the member is on, only when they click the icon. No background access, no other tabs. |
| `scripting` | To run the one-shot snapshot (`document.documentElement.outerHTML`) in that tab under `activeTab`. No persistent content scripts on third-party sites. |
| `storage` | To hold the member's session, the last scan's results, the schedule, and, for ten minutes while connecting, a one-time code. |
| `alarms` | The optional daily scan of the member's own tracked careers pages while the browser is open, at an hour they choose; off by default. |
| Optional host permissions `https://*/*` | *My portals* reads the member's own tracked careers pages in hidden tabs. Nothing is granted at install; the member allows each site in a prompt listing every host, from a click in the popup, and can revoke in the browser's extension settings. |
| Host permission `https://app.jobhackers.global/*` | To call the member's own account (the API), relay the sign-in message on the connect page, and let the app's Explore page start a scan through the extension. The only host the extension talks to. |

- **Single purpose:** capture job postings and careers pages into the member's JobHackers Pipeline inbox.
- **Remote code:** none. All code ships in the package; the API returns data (JSON), never code.
- **Data use:** website content (the captured page) and authentication information (the member's session) are sent to the developer's own service to provide the feature. Not sold, not used for anything else, not shared with third parties. Certified under the Developer Program Policies.

## Firefox (AMO) notes

- Add-on ID `extension@jobhackers.global` is set in the manifest (`browser_specific_settings.gecko`).
- Source code: the extension is built from TypeScript with esbuild. If the reviewer asks for sources, send the `extension/` directory with `package.json`, `package-lock.json` and build instructions: `npm ci && npm run ext:build`.
- Minimum Firefox 121 (MV3 event-page background with `type: module`).

## Assets checklist

- [x] Icons 16 · 32 · 48 · 128 (`extension/icons/`, from `public/logo-hand.png`)
- [ ] Screenshots 1280×800 (Chrome) / 1280×800 or similar (Firefox): the popup on a posting; the popup on a careers list; the connect page; the Settings card. Take them from a real run with a demo account.
- [ ] Small promo tile 440×280 (Chrome, optional but shown in search)
- [ ] Marquee 1400×560 (Chrome, optional)

## Release

```bash
npm run ext:pack        # → extension/dist/jobhackers-chrome-<v>.zip and jobhackers-firefox-<v>.zip
```

Bump `version` in `extension/manifest.base.json` first. If a change breaks an older build, raise `EXTENSION_MIN_VERSION`
in `lib/extension/contract.ts` and deploy the app — old builds get a 426 and show "update me".

Once the listings are live, set `NEXT_PUBLIC_EXT_CHROME_URL` and `NEXT_PUBLIC_EXT_FIREFOX_URL` on the app so Settings links to them.
