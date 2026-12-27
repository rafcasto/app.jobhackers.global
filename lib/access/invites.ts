// Invitations: the rules, with no I/O so they can be tested. The server half is lib/server/invites.ts.

export const INVITE_DAYS = 14;
export const MEMBERS_ONLY = "JobHackers is for JobHackers Global members, by invitation. Open the invitation link you were sent to create your account.";
export const WRONG_EMAIL = "This invitation was sent to a different email address. Use the address you were invited with.";

export type InviteState = "pending" | "used" | "expired" | "cancelled";

export interface Invite {
  email: string;
  createdAt: number;
  expiresAt: number;
  createdBy: string;
  usedAt?: number | null;
  usedBy?: string | null;
  cancelledAt?: number | null;
  firstName?: string;
  /** The link's token, encrypted, so reminders can carry the link. Removed once the invitation is used or cancelled. */
  sealed?: string | null;
  /** The site address the link was made for. */
  origin?: string;
  /** Index of the last email sent (lib/access/inviteEmails.ts), -1 before the welcome. */
  emailStep?: number;
  /** When the next email is due; null when none is. The cron reads this. */
  nextEmailAt?: number | null;
  lastEmailAt?: number | null;
  emailError?: string | null;
  emailFails?: number;
  remindersStoppedAt?: number | null;
}

/** What the admin list shows. Never carries the link. */
export interface InviteRow { id: string; email: string; createdAt: number; expiresAt: number; usedAt: number | null; state: InviteState; firstName: string; emailsSent: number; nextEmailAt: number | null; emailError: string | null; remindersStopped: boolean }

export const normalizeEmail = (v: unknown): string => (typeof v === "string" ? v.trim().toLowerCase() : "");
export const isEmail = (v: string): boolean => v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export function inviteState(i: Pick<Invite, "expiresAt" | "usedAt" | "cancelledAt">, now = Date.now()): InviteState {
  if (i.usedAt) return "used";
  if (i.cancelledAt) return "cancelled";
  return now >= i.expiresAt ? "expired" : "pending";
}

export const INVITE_PROBLEM: Record<Exclude<InviteState, "pending"> | "unknown", string> = {
  used: "This invitation has already been used. If the account is yours, sign in.",
  expired: "This invitation has expired. Ask JobHackers Global for a new one.",
  cancelled: "This invitation is no longer valid. Ask JobHackers Global for a new one.",
  unknown: "This invitation link isn't valid. Check that you copied all of it, or ask JobHackers Global for a new one.",
};

/** The one gate on registration: null when this email may use this invitation, else why not. */
export function inviteRefusal(invite: Invite | null, email: string, now = Date.now()): string | null {
  if (!invite) return INVITE_PROBLEM.unknown;
  const state = inviteState(invite, now);
  if (state !== "pending") return INVITE_PROBLEM[state];
  return normalizeEmail(email) === invite.email ? null : WRONG_EMAIL;
}

/** Accounts created before registration closed keep their access without an invitation. */
export const DEFAULT_INVITE_ONLY_SINCE = "2026-12-29T00:00:00Z";
export function isExistingMember(creationTime: string, since?: string): boolean {
  const cutoff = Date.parse(since || DEFAULT_INVITE_ONLY_SINCE), created = Date.parse(creationTime);
  return Number.isFinite(created) && Number.isFinite(cutoff) && created < cutoff;
}
