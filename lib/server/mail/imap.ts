import "server-only";
import { lookup } from "node:dns/promises";
import { randomUUID } from "node:crypto";
import { ImapFlow, type SearchObject } from "imapflow";
import nodemailer from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer";
import { simpleParser, type AddressObject } from "mailparser";
import { ALLOWED_PORTS, type ServerSettings } from "@/lib/mail/presets";
import { htmlToText, replySubject, stripQuoted } from "@/lib/mail/mime";
import { isPrivateAddress } from "@/lib/server/safeFetch";
import { MailAuthError, type InboundMessage, type ProviderApi, type ScannedMessage } from "./base";

// Any mailbox, over IMAP (read) and SMTP (send) with an app password — Yahoo, iCloud, Zoho, Fastmail, a custom domain.
// The "access token" the store hands these functions is the decrypted credentials, as JSON, held in memory only.
// The member types the hosts, so every connection resolves the name first and refuses private addresses, then dials the
// checked IP with the hostname for TLS — the same guard safeFetch applies, and no DNS rebinding between check and use.
// Threads: there's no provider thread id, so the thread is the first message's Message-ID; replies are found by their
// References / In-Reply-To headers, and a message's id is its Message-ID (the same in every folder).

export interface ImapCreds { kind: "imap"; email: string; user: string; pass: string; imap: ServerSettings; smtp: ServerSettings }

export const isImapCreds = (v: unknown): v is ImapCreds => !!v && typeof v === "object" && (v as ImapCreds).kind === "imap";
const creds = (auth: string): ImapCreds => { const c = JSON.parse(auth); if (!isImapCreds(c)) throw new Error("Not an IMAP mailbox."); return c; };

export class HostRefused extends Error {}

async function resolvePublic(host: string): Promise<string> {
  const h = host.trim().toLowerCase();
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h) || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".localhost")) throw new HostRefused(`“${host}” isn't a mail server name.`);
  const addrs = await lookup(h, { all: true }).catch(() => []);
  if (!addrs.length) throw new HostRefused(`Couldn't find ${host}.`);
  if (addrs.some((a) => isPrivateAddress(a.address))) throw new HostRefused(`${host} points at a private address.`);
  return addrs[0].address;
}

export function checkPorts(c: Pick<ImapCreds, "imap" | "smtp">) {
  if (!(ALLOWED_PORTS.imap as readonly number[]).includes(c.imap.port)) throw new HostRefused(`IMAP port ${c.imap.port} isn't allowed — use 993 (or 143).`);
  if (!(ALLOWED_PORTS.smtp as readonly number[]).includes(c.smtp.port)) throw new HostRefused(`SMTP port ${c.smtp.port} isn't allowed — use 465 or 587.`);
}

const isAuthFail = (e: unknown) => {
  const x = e as { authenticationFailed?: boolean; responseCode?: number; code?: string; message?: string };
  return x?.authenticationFailed === true || x?.code === "EAUTH" || x?.responseCode === 535 || /AUTHENTICATIONFAILED|invalid credentials|authentication failed/i.test(x?.message ?? "");
};

async function withImap<T>(c: ImapCreds, fn: (client: ImapFlow) => Promise<T>): Promise<T> {
  checkPorts(c);
  const ip = await resolvePublic(c.imap.host);
  const client = new ImapFlow({
    host: ip, port: c.imap.port, secure: c.imap.secure, doSTARTTLS: !c.imap.secure, servername: c.imap.host, tls: { servername: c.imap.host },
    auth: { user: c.user, pass: c.pass }, logger: false, connectionTimeout: 15_000, greetingTimeout: 10_000, socketTimeout: 45_000,
  });
  client.on("error", () => { /* surfaced through the awaited call */ });
  try { await client.connect(); }
  catch (e) { if (isAuthFail(e)) throw new MailAuthError("The mailbox refused the username or app password."); throw new Error(`Couldn't reach ${c.imap.host}:${c.imap.port} — ${e instanceof Error ? e.message : "connection failed"}.`); }
  try { return await fn(client); }
  finally { await client.logout().catch(() => client.close()); }
}

async function smtpTransport(c: ImapCreds) {
  checkPorts(c);
  const ip = await resolvePublic(c.smtp.host);
  return nodemailer.createTransport({
    host: ip, port: c.smtp.port, secure: c.smtp.secure, requireTLS: !c.smtp.secure, tls: { servername: c.smtp.host },
    auth: { user: c.user, pass: c.pass }, connectionTimeout: 15_000, greetingTimeout: 10_000, socketTimeout: 30_000,
  });
}

/** Log in to both servers — the check Connect runs before saving anything. */
export async function verifyImap(c: ImapCreds): Promise<void> {
  await withImap(c, async () => undefined);
  const t = await smtpTransport(c);
  try { await t.verify(); }
  catch (e) { if (isAuthFail(e)) throw new MailAuthError("The outgoing (SMTP) server refused the username or app password."); throw new Error(`Couldn't reach ${c.smtp.host}:${c.smtp.port} — ${e instanceof Error ? e.message : "connection failed"}.`); }
  finally { t.close(); }
}

async function sentFolder(client: ImapFlow): Promise<string | null> {
  const list = await client.list();
  return list.find((f) => f.specialUse === "\\Sent")?.path
    ?? list.find((f) => /^(inbox[./])?(sent|sent items|sent messages|sent mail|\[gmail\]\/sent mail)$/i.test(f.path))?.path ?? null;
}

const addrs = (a: AddressObject | AddressObject[] | undefined) => (Array.isArray(a) ? a : a ? [a] : []).flatMap((x) => x.value).map((v) => (v.address ?? "").toLowerCase()).filter(Boolean);
const firstRef = (refs: string | string[] | undefined) => (Array.isArray(refs) ? refs[0] : refs?.split(/\s+/)[0]) || null;
const since = (ms: number) => new Date(ms - 86_400_000); // IMAP SINCE is by day; the time filter runs after parsing
/** IMAP's OR is binary in the protocol; imapflow takes 2+ terms in `or`. One term alone goes in as itself. */
const anyOf = (terms: SearchObject[]): SearchObject => (terms.length === 1 ? terms[0] : { or: terms });

async function fetchParsed(client: ImapFlow, uids: number[], cap: number) {
  const out: { parsed: Awaited<ReturnType<typeof simpleParser>>; internalDate: number }[] = [];
  if (!uids.length) return out;
  const pick = uids.sort((a, b) => b - a).slice(0, cap);
  for await (const m of client.fetch(pick, { uid: true, internalDate: true, source: { maxLength: 400_000 } }, { uid: true })) {
    if (!m.source) continue;
    const parsed = await simpleParser(m.source).catch(() => null);
    if (parsed) out.push({ parsed, internalDate: m.internalDate ? new Date(m.internalDate).getTime() : parsed.date?.getTime() ?? 0 });
  }
  return out;
}

function toMessage(p: Awaited<ReturnType<typeof simpleParser>>, receivedAt: number): InboundMessage | null {
  const id = p.messageId;
  if (!id) return null;
  const fromV = p.from?.value[0];
  const from = fromV ? (fromV.name ? `${fromV.name} <${(fromV.address ?? "").toLowerCase()}>` : (fromV.address ?? "").toLowerCase()) : "";
  return { messageId: id, threadId: firstRef(p.references) || p.inReplyTo || id, from, subject: p.subject ?? "", receivedAt, body: stripQuoted(p.text || (p.html ? htmlToText(p.html) : "")), rfcId: id };
}

export const imap: ProviderApi = {
  configured: () => true,
  authorizeUrl() { throw new Error("IMAP mailboxes connect with a form, not a redirect."); },
  exchangeCode() { throw new Error("IMAP mailboxes connect with a form, not a redirect."); },
  refresh() { throw new MailAuthError("IMAP mailboxes don't refresh."); },
  async profileEmail(auth) { return creds(auth).email; },

  async send(auth, m) {
    const c = creds(auth);
    const domain = c.email.split("@")[1] || "localhost";
    const rfcId = `<${randomUUID()}@${domain}>`;
    const subject = m.thread ? replySubject(m.thread.subject || m.subject) : m.subject;
    const root = m.thread?.threadId ?? null;
    const parent = m.thread?.rfcId || m.thread?.messageId || null;
    const raw = await new MailComposer({
      from: c.email, to: m.to, subject, text: m.body, messageId: rfcId, date: new Date(),
      ...(parent ? { inReplyTo: parent, references: [...new Set([root, parent].filter(Boolean) as string[])] } : {}),
    }).compile().build();
    const t = await smtpTransport(c);
    try { await t.sendMail({ envelope: { from: c.email, to: [m.to] }, raw }); }
    catch (e) { if (isAuthFail(e)) throw new MailAuthError("The outgoing (SMTP) server refused the app password."); throw e; }
    finally { t.close(); }
    // Most servers don't keep a copy of SMTP mail; put one in Sent so the member sees it in their own mail app.
    // Gmail does keep one — appending would duplicate it.
    if (!/(^|\.)(gmail|googlemail)\.com$/i.test(c.smtp.host)) {
      await withImap(c, async (client) => { const f = await sentFolder(client); if (f) await client.append(f, raw, ["\\Seen"]); }).catch(() => { /* a copy, not the send */ });
    }
    return { messageId: rfcId, threadId: root ?? rfcId, rfcId, subject };
  },

  async replies(auth, threadId, me, sinceMs) {
    const c = creds(auth);
    return withImap(c, async (client) => {
      const lock = await client.getMailboxLock("INBOX");
      try {
        const uids = (await client.search({ since: since(sinceMs), or: [{ header: { references: threadId } }, { header: { "in-reply-to": threadId } }] }, { uid: true })) || [];
        const out: InboundMessage[] = [];
        for (const { parsed, internalDate } of await fetchParsed(client, uids, 50)) {
          const msg = toMessage(parsed, internalDate);
          if (!msg || internalDate <= sinceMs || addrs(parsed.from)[0] === me) continue;
          out.push({ ...msg, threadId });
        }
        return out;
      } finally { lock.release(); }
    });
  },

  async scan(auth, me, query, { sinceMs, cap, match }) {
    const c = creds(auth);
    return withImap(c, async (client) => {
      const out: ScannedMessage[] = [];
      const run = async (folder: string, direction: "in" | "out", terms: SearchObject[]) => {
        if (!terms.length || out.length >= cap) return;
        const lock = await client.getMailboxLock(folder);
        try {
          const uids = new Set<number>();
          for (let i = 0; i < terms.length; i += 20) {
            for (const u of (await client.search({ since: since(sinceMs), ...anyOf(terms.slice(i, i + 20)) }, { uid: true })) || []) uids.add(u);
          }
          // IMAP has no cheap header-only pass here worth the round trips; the source is capped and parsed once.
          for (const { parsed, internalDate } of await fetchParsed(client, [...uids], cap * 3)) {
            if (out.length >= cap) break;
            if (internalDate <= sinceMs) continue;
            const fromV = parsed.from?.value[0];
            const hit = match({ direction, from: (fromV?.address ?? "").toLowerCase(), fromName: fromV?.name ?? "", recipients: [...addrs(parsed.to), ...addrs(parsed.cc)], subject: parsed.subject ?? "", snippet: (parsed.text ?? "").slice(0, 300), receivedAt: internalDate });
            const msg = hit && toMessage(parsed, internalDate);
            if (msg && hit) out.push({ ...msg, direction, hit });
          }
        } finally { lock.release(); }
      };
      // IMAP FROM/SUBJECT are substring searches over the header, display names included.
      await run("INBOX", "in", [
        ...query.addresses.map((a) => ({ from: a })),
        ...query.domains.map((d) => ({ from: `@${d}` })),
        ...query.phrases.flatMap((p) => [{ from: p }, { subject: p }]),
      ]);
      const sent = await sentFolder(client);
      if (sent) await run(sent, "out", query.addresses.flatMap((a) => [{ to: a }, { cc: a }]));
      return out;
    });
  },
};
