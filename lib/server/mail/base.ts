import "server-only";

// The shapes every mailbox provider (Gmail, Outlook, IMAP/SMTP) shares, and the matcher that decides which messages
// belong to the member's contacts or companies.

export interface TokenSet { accessToken: string; refreshToken?: string | null; expiresAt: number }
export interface SentMessage { messageId: string; threadId: string; rfcId: string | null; subject: string }
export interface InboundMessage { messageId: string; threadId: string; from: string; subject: string; receivedAt: number; body: string; rfcId: string | null }
/** Any message to or from one of the given addresses, wherever the thread started (the member's own mail client, too). */
export interface ScannedMessage extends InboundMessage {
  direction: "in" | "out";
  /** The addresses on the other side: the sender (in) or the matched recipients (out). */
  counterpart: string[];
  /** Inbound from an unknown address at a watched company domain (a contact suggestion), not from a saved contact. */
  byDomain?: string;
}
/** What to look for: saved contacts' addresses (both directions) and company domains (inbound only). */
export interface ScanTargets { addresses: string[]; domains: string[] }
export { matchTargets } from "@/lib/mail/match";
export interface SendInput { from: string; to: string; subject: string; body: string; thread?: { threadId: string; messageId: string; rfcId?: string | null; subject?: string | null } | null }

export interface ProviderApi {
  configured(): boolean;
  authorizeUrl(redirectUri: string, state: string, loginHint?: string | null): string;
  exchangeCode(code: string, redirectUri: string): Promise<TokenSet>;
  refresh(refreshToken: string): Promise<TokenSet>;
  profileEmail(accessToken: string): Promise<string>;
  send(accessToken: string, m: SendInput): Promise<SentMessage>;
  /** Messages in the thread not sent by `me`, newer than `sinceMs`. */
  replies(accessToken: string, threadId: string, me: string, sinceMs: number): Promise<InboundMessage[]>;
  /** Messages since `sinceMs`: to or from a saved contact's address, or from anyone at a watched domain; at most `cap`. */
  scan(accessToken: string, me: string, targets: ScanTargets, sinceMs: number, cap: number): Promise<ScannedMessage[]>;
  revoke?(token: string): Promise<void>;
}

export class MailAuthError extends Error {}

