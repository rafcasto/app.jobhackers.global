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
export const syncMailReplies = (user: User, contactIds?: string[]) => call<{ found: number; logged: number; suggested: number; checked: number; errors: string[] }>(user, "/api/mail/sync", contactIds?.length ? { contactIds } : {});
export interface SendMailInput {
  provider: MailProvider; to: string; subject: string; body: string; contactId: string; applicationId: string | null; kind: string; at: string;
  /** Printed on the server from the application (Gmail only). */
  attach?: { cv?: boolean; coverLetter?: boolean };
  /** One file the member picked, base64 (Gmail only). */
  file?: { name: string; data: string } | null;
}
export const sendMail = (user: User, m: SendMailInput) =>
  call<{ touchId: string; threaded: boolean; attachments?: string[] }>(user, "/api/mail/send", m);

/** A picked file as base64, for `sendMail`'s `file`. */
export async function fileToBase64(f: File): Promise<string> {
  const bytes = new Uint8Array(await f.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
export const connectImap = (user: User, c: { email: string; user?: string; pass: string; imap: { host: string; port: number; secure: boolean }; smtp: { host: string; port: number; secure: boolean } }) =>
  call<{ ok: true; email: string }>(user, "/api/mail/connect-imap", c);
