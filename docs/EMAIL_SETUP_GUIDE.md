# Email setup — step by step

Three ways a member can link a mailbox. You (the operator) set up **A** and **B** once, for everyone. **C** needs nothing
from you beyond step 0: each member fills in their own IMAP/SMTP settings.

| Mailbox | How the member connects | Operator work |
|---|---|---|
| Gmail / Google Workspace | "Connect" → Google sign-in | Step 0 + A |
| Outlook.com / Hotmail / Microsoft 365 | "Connect" → Microsoft sign-in | Step 0 + B |
| Yahoo, iCloud, Zoho, Fastmail, AOL, GMX, custom domain (and Gmail as a fallback) | IMAP/SMTP form + app password | Step 0 only |

---

## Step 0 — Server basics (required for all three)

1. Make the encryption key (tokens and app passwords are stored encrypted with it):
   ```bash
   openssl rand -base64 32
   ```
   **Keep it safe and never change it** — changing it makes every linked mailbox unreadable (members would reconnect).
2. In Vercel → Project → Settings → Environment Variables (Production + Preview), and in `.env.local` for dev:
   ```
   MAIL_TOKEN_KEY=<the value from step 1>
   APP_URL=https://app.jobhackers.global        # dev: http://localhost:3000
   CRON_SECRET=<already set for the scan cron — reused>
   ```
3. Deploy. `vercel.json` already has the hourly reply-check cron (`/api/cron/mail-sync`, at :30).
4. Check Firestore rules are deployed (`firebase deploy --only firestore:rules`). The `mailTokens` collection must stay
   closed to clients — the catch-all `allow read, write: if false` already does that.

---

## A — Gmail (Google OAuth)

1. Go to **console.cloud.google.com** → pick (or create) the project. Using the Firebase project
   `app-jobhackers-global` is fine.
2. **APIs & Services → Library** → search **Gmail API** → **Enable**.
3. **APIs & Services → OAuth consent screen** (now "Google Auth Platform"):
   - User type: **External**.
   - App name `JobHackers`, support email, logo, app domain `app.jobhackers.global`.
   - Privacy policy: `https://app.jobhackers.global/privacy` · Terms: `https://app.jobhackers.global/terms`
     (set the operator name, contact email and governing law in `lib/legal.ts` or the `NEXT_PUBLIC_LEGAL_*` env vars first).
   - Authorized domain: `jobhackers.global`.
   - **Data access / Scopes → Add**: `openid`, `.../auth/userinfo.email`, `.../auth/gmail.send`, `.../auth/gmail.readonly`.
   - **Audience → Test users**: add your own Gmail and any testers (max 100 while unverified).
4. **Clients (Credentials) → Create OAuth client ID** → Application type **Web application**:
   - Authorized JavaScript origins: `https://app.jobhackers.global`, `http://localhost:3000`
   - Authorized redirect URIs: `https://app.jobhackers.global/api/mail/callback`, `http://localhost:3000/api/mail/callback`
   - Create → copy **Client ID** and **Client secret**.
5. Env vars:
   ```
   GOOGLE_CLIENT_ID=...apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=...
   ```
6. Redeploy → Config › Email → **Connect** on Gmail → sign in as a test user → you land back on Config with "Gmail connected".
7. **Going public (anyone can connect):** `gmail.readonly` is a *restricted* scope. Submit the app for verification
   (OAuth consent screen → **Publish app** → **Prepare for verification**). Google requires a demo video of the flow,
   a privacy policy that covers Gmail data (the Limited Use wording), and an annual **CASA security assessment** by an
   approved assessor (paid; weeks). Until then: test users only, and unverified tokens expire every 7 days in
   "Testing" mode — members would see "needs reconnecting".
   *Interim option:* Workspace domains can mark the app as **Internal** (members in that org only, no verification),
   and anyone can use **Gmail via IMAP** (section C, "Gmail (app password)") with no verification at all.

## B — Outlook / Microsoft 365 (Microsoft Graph OAuth)

1. Go to **entra.microsoft.com** → **Identity → Applications → App registrations → New registration**.
   - Name `JobHackers`. Later, under **Branding & properties**: privacy statement `https://app.jobhackers.global/privacy`,
     terms of service `https://app.jobhackers.global/terms`.
   - Supported account types: **Accounts in any organizational directory and personal Microsoft accounts**.
   - Redirect URI: platform **Web**, `https://app.jobhackers.global/api/mail/callback`. Register.
   - Then **Authentication → Add URI**: `http://localhost:3000/api/mail/callback`. Save.
2. **Certificates & secrets → New client secret** → 24 months → copy the **Value** right away (shown once).
   Put a calendar reminder before it expires.
3. **API permissions → Add a permission → Microsoft Graph → Delegated**: `offline_access`, `openid`, `email`,
   `User.Read`, `Mail.Send`, `Mail.ReadWrite` → Add. (No admin consent needed for personal accounts.)
4. **Overview** → copy **Application (client) ID**.
5. Env vars:
   ```
   MICROSOFT_CLIENT_ID=<application (client) id>
   MICROSOFT_CLIENT_SECRET=<secret value>
   MICROSOFT_TENANT_ID=common   # optional; "consumers" = personal only, "organizations" = work/school only
   ```
6. Redeploy → Config › Email → **Connect** on Outlook.
7. **Going public:** works for personal accounts right away. Work/school tenants may block user consent — their IT admin
   grants it once. Becoming a **verified publisher** (Branding & properties → link a Microsoft Partner Network ID)
   removes the "unverified" warning and is required by many tenants for multi-tenant apps.

## C — Any other mailbox (IMAP/SMTP) — what the member does

No operator setup beyond step 0. In **Config › Email → Other mailbox → Connect**:

1. Type the email address — the provider settings fill in for known providers.
2. Create an **app password** at the provider (the form links to it) and paste it. Never the normal password.
3. Press **Connect**. The server logs in to both IMAP and SMTP before saving anything; an error says which one failed.

| Provider | IMAP | SMTP | App password |
|---|---|---|---|
| Gmail (fallback) | imap.gmail.com 993 | smtp.gmail.com 465 | myaccount.google.com/apppasswords (2-Step Verification on) |
| Yahoo | imap.mail.yahoo.com 993 | smtp.mail.yahoo.com 465 | Account security → Generate app password |
| iCloud | imap.mail.me.com 993 | smtp.mail.me.com 587 (STARTTLS) | appleid.apple.com → App-Specific Passwords |
| Zoho | imap.zoho.com 993 (EU: .eu) | smtp.zoho.com 465 | Turn IMAP on; app password if 2FA |
| Fastmail | imap.fastmail.com 993 | smtp.fastmail.com 465 | Settings → Privacy & Security → App passwords |
| AOL | imap.aol.com 993 | smtp.aol.com 465 | Account security → Generate app password |
| GMX | imap.gmx.com 993 | mail.gmx.com 587 | Enable IMAP in settings |
| Custom domain (cPanel, Namecheap, Hostinger, IONOS, GoDaddy…) | from the host's "email client settings" | same | usually the mailbox password or an app password |

Not supported: **Outlook.com / Microsoft 365 over IMAP** (Microsoft turned off password sign-in — use B), **Proton Mail**
(needs Proton Bridge running on the member's computer).

Notes:
- Allowed ports: IMAP 993/143, SMTP 465/587/2525/25. Port 143 and 587 must upgrade to TLS (STARTTLS) or the
  connection is refused. Many clouds (Vercel included) block outbound port 25 — use 465 or 587.
- Hosts are resolved on every connection and private/internal addresses are refused.
- Sent mail is copied into the mailbox's Sent folder (except Gmail, which does that itself).

---

## Check it works (any provider)

1. Add a contact with **your own second address** as their email and link them to an application.
2. Follow-ups → **Draft** on that application → the composer shows To / From / Subject → **Send from …**.
3. From the second address, reply to it. Then from it, send a *new* email (not a reply) to the linked mailbox.
4. Follow-ups → **Check replies**: both show under **Replies** as *to classify*.
5. From the linked mailbox's own app (not JobHackers), email the contact → Check replies → it's logged as a follow-up.
6. From a third address at the same company domain as a contact (or a company-hosted posting), email the linked
   mailbox → Check replies → it appears under **New people writing to you**.
7. Config › Email shows "replies checked …" with the last result; the cron updates it hourly.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| "isn't set up on this server yet" | Client ID/secret env vars missing on that environment — set them and redeploy. |
| Google "redirect_uri_mismatch" | `APP_URL` + `/api/mail/callback` must match the registered URI exactly (scheme, no trailing slash). |
| Google "access blocked: app not verified" | The account isn't a test user, or the app needs verification (A7). |
| Account shows "needs reconnecting" | Refresh refused (password change, access revoked, Testing-mode 7-day expiry) — Reconnect. |
| Microsoft "AADSTS65001 / needs admin approval" | The member's work tenant blocks user consent — their admin grants it. |
| IMAP "refused the username or app password" | Wrong app password, IMAP disabled at the provider, or username isn't the full address. |
| IMAP "points at a private address" | The host resolves to an internal IP — not allowed. |
| Replies not showing | The sender must be a saved contact (with email), in a thread started here, or at a watched company domain. |
| `MAIL_TOKEN_KEY` changed | Every saved token is unreadable — members must reconnect. Don't rotate it casually. |
