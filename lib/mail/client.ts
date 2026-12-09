"use client";

import type { User } from "firebase/auth";
import type { MailProvider } from "./types";

// The browser side of linked mailboxes: every call carries the member's ID token; the server holds the mail tokens.

async function call<T>(user: User, path: string, body: unknown): Promise<T> {
  const token = await user.getIdToken();
  const res = await fetch(path, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.text()) || `The server answered ${res.status}.`);
  return (await res.json()) as T;
}

/** Off to the provider's consent screen; it comes back to `ret` with ?mail=connected|error. */
export async function connectMailbox(user: User, provider: MailProvider, ret = "/settings") {
  const { url } = await call<{ url: string }>(user, "/api/mail/connect", { provider, ret });
  window.location.assign(url);
}
export const disconnectMailbox = (user: User, provider: MailProvider) => call<{ ok: true }>(user, "/api/mail/disconnect", { provider });
export const setDefaultMailbox = (user: User, provider: MailProvider) => call<{ ok: true }>(user, "/api/mail/default", { provider });
export const syncMailReplies = (user: User) => call<{ found: number; logged: number; suggested: number; checked: number; errors: string[] }>(user, "/api/mail/sync", {});
export const sendMail = (user: User, m: { provider: MailProvider; to: string; subject: string; body: string; contactId: string; applicationId: string | null; kind: string; at: string }) =>
  call<{ touchId: string; threaded: boolean }>(user, "/api/mail/send", m);
export const connectImap = (user: User, c: { email: string; user?: string; pass: string; imap: { host: string; port: number; secure: boolean }; smtp: { host: string; port: number; secure: boolean } }) =>
  call<{ ok: true; email: string }>(user, "/api/mail/connect-imap", c);
