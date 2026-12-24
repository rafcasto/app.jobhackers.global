// Linked mailboxes: the member connects Gmail or Outlook (OAuth) — or any other mailbox over IMAP/SMTP — once, then Follow-ups can send from it and pick up replies.
// What the browser sees lives at users/{uid}/settings/mailbox (no secrets). The OAuth tokens live server-side only,
// encrypted, in the top-level `mailTokens` collection that the Firestore rules close to every client.

// The extension's typecheck reaches this file through lib/pipeline/types.ts and has no Node types (extension/tsconfig.json:
// "types": ["chrome"]). Declared here so `process.env` reads the same under both configs; Next still inlines the value.
declare const process: { env: Record<string, string | undefined> };

export const MAIL_PROVIDERS = ["gmail", "outlook", "imap"] as const;
export type MailProvider = (typeof MAIL_PROVIDERS)[number];
export const isMailProvider = (v: unknown): v is MailProvider => (MAIL_PROVIDERS as readonly unknown[]).includes(v);

export const PROVIDER_LABEL: Record<MailProvider, string> = { gmail: "Gmail", outlook: "Outlook", imap: "IMAP/SMTP" };
export const OAUTH_PROVIDERS = ["gmail", "outlook"] as const satisfies readonly MailProvider[];
/** Providers offered in Settings › Email. Gmail only for now; the others stay in the code and turn back on with
 *  NEXT_PUBLIC_MAIL_PROVIDERS (e.g. "gmail,outlook,imap"). A provider a member already linked always shows, so they can manage it. */
export const OFFERED_PROVIDERS: readonly MailProvider[] = (() => {
  const raw = (process.env.NEXT_PUBLIC_MAIL_PROVIDERS ?? "gmail").split(",").map((x) => x.trim()).filter(Boolean);
  const ok = raw.filter((x): x is MailProvider => (MAIL_PROVIDERS as readonly string[]).includes(x));
  return ok.length ? ok : ["gmail"];
})();
/** Whether a mailbox of this kind may be linked. The connect routes check it, so a hidden provider can't be linked by calling them directly. */
export const providerOffered = (p: MailProvider) => OFFERED_PROVIDERS.includes(p);
export const providerShown = (p: MailProvider, data: MailboxSettings | null | undefined) => providerOffered(p) || !!data?.accounts?.[p]?.email;
/** "Send from Gmail" — or the address itself for an IMAP mailbox. */
export const senderLabel = (provider: MailProvider, email: string) => (provider === "imap" ? email : PROVIDER_LABEL[provider]);

export interface MailAccount {
  email: string;
  connectedAt: number;
  /** Written by the reply sync. */
  lastSyncAt?: number | null;
  lastSyncResult?: string | null;
  /** Set when a refresh failed (revoked access, password change) — the member must connect again. */
  needsReconnect?: boolean;
  /** IMAP/SMTP only: the hosts, shown in Config (the password stays on the server). */
  imapHost?: string;
  smtpHost?: string;
}

/** users/{uid}/mailSuggestions/{id}: someone at a pipeline company wrote in who isn't a saved contact yet. */
export interface MailSuggestion {
  id: string;
  email: string;
  name: string;
  domain: string;
  company: string;
  applicationId: string | null;
  status: "pending" | "saved" | "dismissed";
  /** person — someone new at a pipeline company; lead — hiring mail from a company not on the pipeline (hidden market). */
  kind?: "person" | "lead";
  /** Set once saved: the contact (and, for a tracked lead, the application) it became. */
  contactId?: string | null;
  count: number;
  firstSeenAt: number;
  lastSeenAt: number;
  /** The latest message — recorded on the new contact's thread when the member saves them. */
  last: { provider: MailProvider; messageId: string; threadId: string; rfcId: string | null; subject: string; body: string; receivedAt: number; at: string };
  createdAt: number;
}

/** users/{uid}/settings/mailbox */
export interface MailboxSettings {
  accounts?: Partial<Record<MailProvider, MailAccount | null>>;
  /** Which account Send uses when more than one is linked. */
  defaultProvider?: MailProvider | null;
}

/** Stamped on a touch that went out through, or came in from, a linked mailbox. */
export interface TouchMail {
  provider: MailProvider;
  /** The provider's message id (Gmail id / Graph immutable id). */
  messageId: string;
  /** Gmail threadId / Graph conversationId — how replies are found. */
  threadId: string;
  /** RFC 5322 Message-ID, for In-Reply-To on the next follow-up. */
  rfcId?: string | null;
  subject?: string | null;
  from?: string | null;
  to?: string | null;
}

export function connectedAccounts(s: MailboxSettings | null | undefined): { provider: MailProvider; account: MailAccount }[] {
  const out: { provider: MailProvider; account: MailAccount }[] = [];
  for (const p of MAIL_PROVIDERS) { const a = s?.accounts?.[p]; if (a?.email) out.push({ provider: p, account: a }); }
  return out;
}

/** The account Send uses: the default if it is linked, else the first linked one. */
export function sendingAccount(s: MailboxSettings | null | undefined): { provider: MailProvider; account: MailAccount } | null {
  const all = connectedAccounts(s).filter((a) => !a.account.needsReconnect);
  return all.find((a) => a.provider === s?.defaultProvider) ?? all[0] ?? null;
}
