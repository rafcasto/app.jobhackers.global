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
