# Linked mailboxes — Gmail, Outlook and IMAP/SMTP

Setup, step by step: [EMAIL_SETUP_GUIDE.md](EMAIL_SETUP_GUIDE.md).

Follow-ups can send from the member's own mailbox and pick up replies by itself.

## What the member sees

- **Config › Email**: Connect / Disconnect Gmail and Outlook. With both linked, pick which one sends.
- **Follow-ups › composer**: with a mailbox linked, the sheet gains To / From / Subject and a **Send from Gmail|Outlook**
  button. Nothing is sent without that click. A later follow-up to the same contact goes into the same thread
  (Gmail `threadId` + `In-Reply-To`; Outlook `createReply`). "Mark sent" stays for messages sent elsewhere.
- **Follow-ups › Check replies** (and an hourly cron) picks up mail two ways:
  1. threads the member started from here (last 90 days) — a reply from anyone in them counts;
  2. any mail to or from a saved contact's email address, wherever the thread started (the member's own Gmail/Outlook,
     phone, another client). First scan reaches back 30 days; later ones start 2 days before the last.
  Inbound becomes a touch with `replyType: null`, shown under **Replies** as *to classify*. Outbound the member sent
  outside the app is logged as a follow-up (outreach if it is the first to that contact), so the cadence resets —
  unless they already pressed "Mark sent" for that contact that day. Classify opens the reply sheet prefilled; saving classifies that touch (no duplicate) and offers the
  tracker move as before. Nothing changes status on its own.

- **Kit › Email** drafts, then sends. The recipient is a contact on the application (link one, or add one, from the sheet).
  The member edits subject and body, ticks what to attach — the CV PDF and cover letter PDF (printed on the server
  from the row, like `/api/pdf`) and one file of their own (an assessment, ≤ 3 MB, passed through, never stored) —
  and presses **Send from Gmail**. Attachments are Gmail-only for now (upload endpoint, multipart). The send is logged
  on the application's **Comms** with the file names.
- **Contacts ↔ applications are many-to-many** (`contact.applicationIds`, `applicationId` kept as the first for older
  readers — lib/pipeline/contacts.ts). Each email belongs to one application (lib/mail/attribute.ts): the thread it's
  in, else the contact's only role, else the one role or company the subject/body names; otherwise it's kept with
  `needsApplication` and **Follow-ups › Mail** asks which role.
- **Every email carries `domain`** (the other side's registrable domain) and `matchReason`. **Follow-ups › Mail**
  groups all of it by domain; any email can be moved to another role (its contact gets linked too).
- **Hidden-market leads** (Gmail): hiring words in the subject, from a person (not a shared inbox, not freemail, not
  bulk mail) at a company not on the pipeline. Kept as `mailSuggestions` with `kind: "lead"` (30 days back the first
  time, ≤ 40 a run). **Track as opportunity** turns contact email + subject + company into a Hidden-market row with
  that contact on it, or adds them to an existing role.
- **Application › Fetch mail** re-searches that role's contacts' addresses over the full 90-day look-back.

## Data

| Where | What | Who can read |
|---|---|---|
| `users/{uid}/settings/mailbox` | linked addresses, default sender, last sync result, `needsReconnect` | member |
| `mailTokens/{uid}__{provider}` | OAuth tokens, AES-256-GCM under `MAIL_TOKEN_KEY` | server only (rules deny all clients) |
| `users/{uid}/touches/*` `.mail` | provider, message id, thread id, RFC Message-ID, subject, from/to | member |

Picked-up replies use deterministic ids (`mail-{provider}-{sha1(messageId)}`), so sync is idempotent.

## Routes

`POST /api/mail/connect` → consent URL (signed, 10-minute `state`) · `GET /api/mail/callback` · `POST /api/mail/disconnect`
(revokes at Google) · `POST /api/mail/default` · `POST /api/mail/send` · `POST /api/mail/sync` · `GET /api/cron/mail-sync`
(hourly at :30, `CRON_SECRET`).

## Provider setup

Redirect URI for both: `{APP_URL}/api/mail/callback` (add `http://localhost:3000/api/mail/callback` for dev).

**Google** — Google Cloud console → enable the Gmail API → OAuth consent screen → OAuth client (Web).
Scopes: `openid email gmail.send gmail.readonly`. `gmail.readonly` is a *restricted* scope: until the app passes
Google's verification (incl. the security assessment), only test users you add can connect (max 100).

**Microsoft** — Entra admin center → App registrations → new (accounts in any org + personal) → Web redirect URI →
Certificates & secrets → client secret. Delegated Graph permissions: `offline_access openid email User.Read Mail.Send
Mail.ReadWrite` (ReadWrite is needed for reply drafts). Some work tenants require admin consent.

## Not covered yet

- Proton Mail (needs Bridge) and Outlook over IMAP (Microsoft disabled password sign-in).
- **New people:** mail from someone who isn't a contact, at a company domain on the pipeline (taken from contacts'
  addresses and from postings hosted on the company's own site — never freemail or ATS domains), is kept in
  `users/{uid}/mailSuggestions` and shown on Follow-ups as *New people writing to you*: Add contact (their latest
  message lands on the new thread to classify) or Not a contact (never suggested again).
- **IMAP/SMTP** (`provider: "imap"`, lib/server/mail/imap.ts): any other mailbox with an app password. Credentials are
  sealed like OAuth tokens. Hosts are resolved and private IPs refused on every connection; ports are allow-listed;
  STARTTLS is required on 143/587. Threads use the root Message-ID; replies are found by References/In-Reply-To.
- Gmail scan reads each matched message (capped at 200 a run); Outlook pages through all mail since the last scan
  (20 pages × 100) and matches locally.
- Push notifications (Gmail watch / Graph subscriptions) instead of hourly polling.
