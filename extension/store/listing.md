# Store listing — JobHackers

Everything the Chrome Web Store and Firefox Add-ons forms ask for, so a release is a copy-paste. Keep it true of the
code: the stores read the manifest and check the claims.

## Identity

- **Name:** JobHackers
- **Short description (≤132 chars):** Capture job postings into your JobHackers inbox, and fill application forms from your CV. You review and submit. (The same text is `description` in `manifest.base.json`: Chrome shows that one.)
- **Category:** Productivity (Chrome) · Other / Productivity (Firefox)
- **Language:** English
- **Homepage:** https://app.jobhackers.global
- **Privacy policy URL:** https://app.jobhackers.global/extension/privacy
- **Support URL:** the JobHackers Global community

## Detailed description

Plain text: the Chrome store does not render Markdown. Paste as is.

```
For JobHackers members. Apply better to fewer.

You're on a careers page, a job posting, or an application form. Click the JobHackers icon:

ONE POSTING
Its title, company, location, dates and whether it's still open. "Add to inbox" puts it in your Pipeline inbox. "Evaluate" does that and opens the row so you can score it against your Compass.

A LIST OF ROLES
Every posting on the page, with the ones matching your archetypes or title filter highlighted and the ones already on your tracker marked. Add one, or all the matches, in one click. "Track this company" adds the careers page to your Portals, so Explore scans it for you from then on.

AN APPLICATION FORM
Start from a role's Application kit in JobHackers, then click the icon on the form. It reads the fields, drafts an answer for each from your tailored CV and profile, and shows them to you. Edit anything, press Fill, and it types them in and attaches your CV PDF.

What it will not do on a form:
- Press Submit. You check the form and submit it yourself.
- Tick a consent or agreement box.
- Type into a password field.
- Answer visa, sponsorship, salary or demographic questions, unless your profile states the answer.
- Replace anything you typed or attached yourself.

MY PORTALS
Scan the careers pages you track, on request or once a day at an hour you choose. Off by default. Each site is read only after you allow it.

It reads the page as your browser shows it, so it works on pages a server can't read: careers lists drawn by script, sites behind verification walls, LinkedIn. It reads a page only when you click, sends it only to your JobHackers account, and keeps no copy of any page.

Requires a JobHackers account.
```

## Privacy tab (Chrome's "Privacy practices")

One block per field, in the order the dashboard shows them.

**Single purpose description**

```
Help a JobHackers member act on job postings from their own browser. On a page the member clicks, it reads the posting or the list of roles and lets them add roles to their JobHackers tracker; on request or on a daily schedule, it reads the careers pages the member has chosen to track in their JobHackers account. For a role already on their tracker, it fills the application form the member has open: it reads the form's fields, shows the member a drafted answer for each to review and edit, and types in the ones they approve. It never submits a form.
```

**activeTab justification**

```
To read the careers page, job posting or job application form the member is looking at when they click the extension icon — that one tab, that one click. On an application form, it also types the answers the member approved into that same tab. The extension does not read other tabs, browsing history, or pages the member hasn't clicked on.
```

**scripting justification**

```
To run a one-shot script in the clicked tab (under activeTab) or in a hidden tab of a careers page the member tracks, to read the page once it has drawn. When the member asks to fill a job application form, to inject the bundled form reader and filler into that tab: it reads the form's field labels and choices, then types in the answers the member approved and attaches their CV to the résumé field. It never presses a submit button. All scripts ship in the package; none are fetched remotely, and there are no persistent content scripts on third-party sites.
```

**storage justification**

```
To keep the member's JobHackers session so they don't sign in each time, the titles and links from the last scan of their own tracked careers pages, their daily-scan setting, and, for ten minutes while connecting, a one-time code. While the member is filling an application form: the role they named and that form's fields with the drafted answers and their edits, removed when they finish or stop. No copy of any page is kept.
```

**alarms justification**

```
For the optional daily scan of the member's own tracked careers pages while the browser is open, at an hour they choose. Off by default.
```

**Host permission justification**

```
https://app.jobhackers.global/* — to call the member's own account (the API), relay the one-time sign-in message on the connect page, let the app start a scan of the member's tracked careers pages, and let the app name the role whose application form the member is about to fill. It is the only host the extension sends data to.

Optional https://*/* — nothing is granted at install. The member allows individual sites in a browser prompt, from a click: the careers pages they chose to track, so those can be read in a hidden tab; and, when a job application form is embedded in a frame from another site, that one site, so the form can be read and filled. Each can be revoked in the browser's extension settings.
```

**Remote code:** No. If a justification is asked for:

```
All code ships in the package. The JobHackers API returns data only: JSON, and the member's own CV as a PDF file. Nothing returned is executed.
```

**Data usage:** tick **Personally identifiable information** (the member's own name, contact details and CV, written into a form they asked to fill), **Authentication information** (the member's session) and **Website content** (the captured page; an application form's fields). Sent only to the developer's own service to provide the feature. Not sold, not used for anything else; all three certification boxes ticked.

## Firefox (AMO) notes

- Add-on ID `extension@jobhackers.global` is set in the manifest (`browser_specific_settings.gecko`).
- Source code: the extension is built from TypeScript with esbuild. If the reviewer asks for sources, send the `extension/` directory with `package.json`, `package-lock.json` and build instructions: `npm ci && npm run ext:build`.
- Minimum Firefox 121 (MV3 event-page background with `type: module`).

## Assets checklist

- [x] Icons 16 · 32 · 48 · 128 (`extension/icons/`, from `public/logo-hand.png`)
- [ ] Screenshots 1280×800 (Chrome) / 1280×800 or similar (Firefox): the popup on a posting; the popup on a careers list; the *Fill form* review on an application form; the connect page; the Settings card. Take them from a real run with a demo account.
- [ ] Small promo tile 440×280 (Chrome, optional but shown in search)
- [ ] Marquee 1400×560 (Chrome, optional)

## Release

```bash
npm run ext:pack        # → extension/dist/jobhackers-chrome-<v>.zip and jobhackers-firefox-<v>.zip
```

Bump `version` in `extension/manifest.base.json` first. If a change breaks an older build, raise `EXTENSION_MIN_VERSION`
in `lib/extension/contract.ts` and deploy the app — old builds get a 426 and show "update me".

Once the listings are live, set `NEXT_PUBLIC_EXT_CHROME_URL` and `NEXT_PUBLIC_EXT_FIREFOX_URL` on the app so Settings links to them.
