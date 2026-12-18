import "server-only";

// The shapes every mailbox provider (Gmail, Outlook, IMAP/SMTP) shares, and the matcher that decides which messages
// belong to the member's contacts or companies.

export interface TokenSet { accessToken: string; refreshToken?: string | null; expiresAt: number }
export interface SentMessage { messageId: string; threadId: string; rfcId: string | null; subject: string }
export interface InboundMessage { messageId: string; threadId: string; from: string; subject: string; receivedAt: number; body: string; rfcId: string | null }
import type { Hit, ScanMeta } from "@/lib/mail/match";
import type { MailAttachment } from "@/lib/mail/mime";
export type { Hit, ScanMeta };

/** A message the matcher placed: with a contact, an application, or as a suggestion. */
export interface ScannedMessage extends InboundMessage { direction: "in" | "out"; hit: Hit }
/** Server-side search hints (each provider narrows with what its search supports; the matcher decides). */
export interface ScanQuery { addresses: string[]; domains: string[]; phrases: string[]; /** Hiring words to look for in subjects (hidden-market leads). Gmail only. */ subjects?: string[] }
export interface ScanOptions { sinceMs: number; cap: number; match: (m: ScanMeta) => Hit | null; /** Provider message ids already recorded — skipped before download. */ known: Set<string> }
export interface SendInput { from: string; to: string; subject: string; body: string; attachments?: MailAttachment[]; thread?: { threadId: string; messageId: string; rfcId?: string | null; subject?: string | null } | null }

export interface ProviderApi {
  configured(): boolean;
  authorizeUrl(redirectUri: string, state: string, loginHint?: string | null): string;
  exchangeCode(code: string, redirectUri: string): Promise<TokenSet>;
  refresh(refreshToken: string): Promise<TokenSet>;
  profileEmail(accessToken: string): Promise<string>;
  send(accessToken: string, m: SendInput): Promise<SentMessage>;
  /** Messages in the thread not sent by `me`, newer than `sinceMs`. */
  replies(accessToken: string, threadId: string, me: string, sinceMs: number): Promise<InboundMessage[]>;
  /** Messages since `sinceMs` that `match` places, at most `cap`. `query` narrows the provider's own search. */
  scan(accessToken: string, me: string, query: ScanQuery, opts: ScanOptions): Promise<ScannedMessage[]>;
  revoke?(token: string): Promise<void>;
}

export class MailAuthError extends Error {}

