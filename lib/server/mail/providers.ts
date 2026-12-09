import "server-only";
import type { MailProvider } from "@/lib/mail/types";
import { imap } from "./imap";
import { MailAuthError, matchTargets, type InboundMessage, type ProviderApi, type ScannedMessage, type SentMessage, type TokenSet } from "./base";
export * from "./base";
import { addressOf, addressesIn, buildRawMessage, decodeB64Url, htmlToText, replySubject, stripQuoted } from "@/lib/mail/mime";

// The two mailbox APIs behind one shape: OAuth (authorize URL, code exchange, refresh), who the mailbox belongs to,
// send a message (optionally inside an existing thread), and list the messages in a thread that someone else wrote.
// Plain fetch — no SDKs.

async function json<T>(res: Response, what: string): Promise<T> {
  if (res.status === 401) throw new MailAuthError(`${what}: access was revoked or expired.`);
  if (!res.ok) throw new Error(`${what} failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  return (res.status === 202 || res.status === 204 ? {} : await res.json()) as T;
}

async function tokenRequest(url: string, form: Record<string, string>, what: string): Promise<TokenSet> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(form) });
  if (res.status === 400 || res.status === 401) {
    const t = await res.text();
    if (/invalid_grant|interaction_required|consent_required/i.test(t)) throw new MailAuthError(`${what}: the mailbox needs to be connected again.`);
    throw new Error(`${what} failed (${res.status}): ${t.slice(0, 300)}`);
  }
  const d = await json<{ access_token: string; refresh_token?: string; expires_in: number }>(res, what);
  return { accessToken: d.access_token, refreshToken: d.refresh_token ?? null, expiresAt: Date.now() + (d.expires_in - 60) * 1000 };
}

// ---- Gmail -------------------------------------------------------------------------------------------------------
const G_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/gmail.readonly"];
const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";

interface GPart { mimeType?: string; body?: { data?: string }; parts?: GPart[]; headers?: { name: string; value: string }[] }
interface GMessage { id: string; threadId: string; internalDate: string; labelIds?: string[]; snippet?: string; payload?: GPart }
const gHeader = (m: GMessage, name: string) => m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
function gText(p: GPart | undefined): { plain: string; html: string } {
  if (!p) return { plain: "", html: "" };
  if (p.mimeType === "text/plain" && p.body?.data) return { plain: decodeB64Url(p.body.data), html: "" };
  if (p.mimeType === "text/html" && p.body?.data) return { plain: "", html: decodeB64Url(p.body.data) };
  let plain = "", html = "";
  for (const c of p.parts ?? []) { const t = gText(c); plain ||= t.plain; html ||= t.html; }
  return { plain, html };
}

const gmail: ProviderApi = {
  configured: () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  authorizeUrl(redirectUri, state, loginHint) {
    const q = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri, response_type: "code", scope: G_SCOPES.join(" "), access_type: "offline", prompt: "consent", include_granted_scopes: "true", state });
    if (loginHint) q.set("login_hint", loginHint);
    return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
  },
  exchangeCode: (code, redirectUri) => tokenRequest("https://oauth2.googleapis.com/token", { code, redirect_uri: redirectUri, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, grant_type: "authorization_code" }, "Google sign-in"),
  refresh: (rt) => tokenRequest("https://oauth2.googleapis.com/token", { refresh_token: rt, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, grant_type: "refresh_token" }, "Google refresh"),
  async profileEmail(at) {
    const d = await json<{ emailAddress: string }>(await fetch(`${GMAIL}/profile`, { headers: { authorization: `Bearer ${at}` } }), "Gmail profile");
    return d.emailAddress.toLowerCase();
  },
  async send(at, m) {
    const subject = m.thread ? replySubject(m.thread.subject || m.subject) : m.subject;
    const raw = buildRawMessage({ from: m.from, to: m.to, subject, body: m.body, inReplyTo: m.thread?.rfcId ?? null });
    const sent = await json<{ id: string; threadId: string }>(await fetch(`${GMAIL}/messages/send`, {
      method: "POST", headers: { authorization: `Bearer ${at}`, "content-type": "application/json" },
      body: JSON.stringify(m.thread ? { raw, threadId: m.thread.threadId } : { raw }),
    }), "Gmail send");
    // The Message-ID Gmail stamped, so the next follow-up threads under it in the recipient's mailbox too.
    let rfcId: string | null = null;
    try {
      const meta = await json<GMessage>(await fetch(`${GMAIL}/messages/${sent.id}?format=metadata&metadataHeaders=Message-ID`, { headers: { authorization: `Bearer ${at}` } }), "Gmail read");
      rfcId = gHeader(meta, "Message-ID") || null;
    } catch { /* threading still works by threadId */ }
    return { messageId: sent.id, threadId: sent.threadId, rfcId, subject };
  },
  async replies(at, threadId, me, sinceMs) {
    const t = await json<{ messages?: GMessage[] }>(await fetch(`${GMAIL}/threads/${encodeURIComponent(threadId)}?format=full`, { headers: { authorization: `Bearer ${at}` } }), "Gmail thread");
    const out: InboundMessage[] = [];
    for (const m of t.messages ?? []) {
      const receivedAt = Number(m.internalDate);
      const from = gHeader(m, "From");
      if (receivedAt <= sinceMs || m.labelIds?.includes("SENT") || addressOf(from) === me) continue;
      const { plain, html } = gText(m.payload);
      out.push({ messageId: m.id, threadId: m.threadId, from, subject: gHeader(m, "Subject"), receivedAt, body: stripQuoted(plain || htmlToText(html) || m.snippet || ""), rfcId: gHeader(m, "Message-ID") || null });
    }
    return out;
  },
  async scan(at, me, targets, sinceMs, cap) {
    const ids = new Set<string>();
    const after = Math.floor(sinceMs / 1000);
    // Gmail search, a few terms per query to keep it short: contacts from or to, company domains from.
    const queries: string[] = [];
    for (let i = 0; i < targets.addresses.length; i += 15) { const g = targets.addresses.slice(i, i + 15).join(" OR "); queries.push(`{from:(${g}) to:(${g}) cc:(${g})}`); }
    for (let i = 0; i < targets.domains.length; i += 15) queries.push(`from:(${targets.domains.slice(i, i + 15).join(" OR ")})`);
    for (const term of queries) {
      if (ids.size >= cap) break;
      const q = `after:${after} ${term} -in:drafts -in:chats`;
      let pageToken: string | undefined;
      do {
        const u = new URLSearchParams({ q, maxResults: "100" });
        if (pageToken) u.set("pageToken", pageToken);
        const d = await json<{ messages?: { id: string }[]; nextPageToken?: string }>(await fetch(`${GMAIL}/messages?${u}`, { headers: { authorization: `Bearer ${at}` } }), "Gmail search");
        for (const m of d.messages ?? []) { if (ids.size >= cap) break; ids.add(m.id); }
        pageToken = ids.size < cap ? d.nextPageToken : undefined;
      } while (pageToken);
    }
    const t = { addresses: new Set(targets.addresses), domains: new Set(targets.domains) };
    const out: ScannedMessage[] = [];
    for (const id of ids) {
      const m = await json<GMessage>(await fetch(`${GMAIL}/messages/${id}?format=full`, { headers: { authorization: `Bearer ${at}` } }), "Gmail read");
      const receivedAt = Number(m.internalDate);
      if (receivedAt <= sinceMs) continue;
      const from = gHeader(m, "From");
      const outbound = m.labelIds?.includes("SENT") || addressOf(from) === me;
      const hit = matchTargets(outbound ? "out" : "in", addressOf(from), addressesIn(`${gHeader(m, "To")},${gHeader(m, "Cc")}`), t, me);
      if (!hit) continue;
      const { plain, html } = gText(m.payload);
      out.push({ direction: outbound ? "out" : "in", ...hit, messageId: m.id, threadId: m.threadId, from, subject: gHeader(m, "Subject"), receivedAt, body: stripQuoted(plain || htmlToText(html) || m.snippet || ""), rfcId: gHeader(m, "Message-ID") || null });
    }
    return out.sort((a, b) => b.receivedAt - a.receivedAt);
  },
  async revoke(token) { await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: "POST" }).catch(() => {}); },
};

// ---- Outlook (Microsoft Graph) -----------------------------------------------------------------------------------
const M_SCOPES = ["offline_access", "openid", "email", "User.Read", "Mail.Send", "Mail.ReadWrite"];
const GRAPH = "https://graph.microsoft.com/v1.0/me";
const msTenant = () => process.env.MICROSOFT_TENANT_ID || "common";
const msToken = () => `https://login.microsoftonline.com/${msTenant()}/oauth2/v2.0/token`;
// Immutable ids: a draft keeps its id after it is sent and moved to Sent Items, so the follow-up can reply to it.
const msHeaders = (at: string, extra: Record<string, string> = {}) => ({ authorization: `Bearer ${at}`, prefer: 'IdType="ImmutableId", outlook.body-content-type="text"', ...extra });

type MAddr = { emailAddress?: { address?: string; name?: string } };
interface MMessage { id: string; conversationId: string; internetMessageId?: string; subject?: string; receivedDateTime: string; from?: MAddr; toRecipients?: MAddr[]; ccRecipients?: MAddr[]; body?: { content?: string; contentType?: string }; bodyPreview?: string; isDraft?: boolean }

const outlook: ProviderApi = {
  configured: () => !!(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET),
  authorizeUrl(redirectUri, state, loginHint) {
    const q = new URLSearchParams({ client_id: process.env.MICROSOFT_CLIENT_ID!, redirect_uri: redirectUri, response_type: "code", response_mode: "query", scope: M_SCOPES.join(" "), prompt: "select_account", state });
    if (loginHint) q.set("login_hint", loginHint);
    return `https://login.microsoftonline.com/${msTenant()}/oauth2/v2.0/authorize?${q}`;
  },
  exchangeCode: (code, redirectUri) => tokenRequest(msToken(), { code, redirect_uri: redirectUri, client_id: process.env.MICROSOFT_CLIENT_ID!, client_secret: process.env.MICROSOFT_CLIENT_SECRET!, grant_type: "authorization_code", scope: M_SCOPES.join(" ") }, "Microsoft sign-in"),
  refresh: (rt) => tokenRequest(msToken(), { refresh_token: rt, client_id: process.env.MICROSOFT_CLIENT_ID!, client_secret: process.env.MICROSOFT_CLIENT_SECRET!, grant_type: "refresh_token", scope: M_SCOPES.join(" ") }, "Microsoft refresh"),
  async profileEmail(at) {
    const d = await json<{ mail?: string; userPrincipalName?: string }>(await fetch(`${GRAPH}?$select=mail,userPrincipalName`, { headers: msHeaders(at) }), "Outlook profile");
    return (d.mail || d.userPrincipalName || "").toLowerCase();
  },
  async send(at, m) {
    let draft: MMessage;
    if (m.thread) {
      // A reply draft on the last message keeps the conversation (and its quoted history) together.
      draft = await json<MMessage>(await fetch(`${GRAPH}/messages/${encodeURIComponent(m.thread.messageId)}/createReply`, { method: "POST", headers: msHeaders(at, { "content-type": "application/json" }), body: "{}" }), "Outlook reply");
      draft = await json<MMessage>(await fetch(`${GRAPH}/messages/${encodeURIComponent(draft.id)}`, {
        method: "PATCH", headers: msHeaders(at, { "content-type": "application/json" }),
        body: JSON.stringify({ body: { contentType: "Text", content: `${m.body}\n\n${draft.body?.content ?? ""}` }, toRecipients: [{ emailAddress: { address: m.to } }] }),
      }), "Outlook reply");
    } else {
      draft = await json<MMessage>(await fetch(`${GRAPH}/messages`, {
        method: "POST", headers: msHeaders(at, { "content-type": "application/json" }),
        body: JSON.stringify({ subject: m.subject, body: { contentType: "Text", content: m.body }, toRecipients: [{ emailAddress: { address: m.to } }] }),
      }), "Outlook draft");
    }
    await json(await fetch(`${GRAPH}/messages/${encodeURIComponent(draft.id)}/send`, { method: "POST", headers: msHeaders(at) }), "Outlook send");
    return { messageId: draft.id, threadId: draft.conversationId, rfcId: draft.internetMessageId ?? null, subject: draft.subject ?? m.subject };
  },
  async replies(at, threadId, me, sinceMs) {
    const q = new URLSearchParams({ $filter: `conversationId eq '${threadId.replace(/'/g, "''")}'`, $select: "id,conversationId,internetMessageId,subject,receivedDateTime,from,body,bodyPreview,isDraft", $top: "50" });
    const d = await json<{ value: MMessage[] }>(await fetch(`${GRAPH}/messages?${q}`, { headers: msHeaders(at) }), "Outlook conversation");
    const out: InboundMessage[] = [];
    for (const m of d.value ?? []) {
      const receivedAt = Date.parse(m.receivedDateTime);
      const addr = (m.from?.emailAddress?.address ?? "").toLowerCase();
      if (m.isDraft || receivedAt <= sinceMs || !addr || addr === me) continue;
      const text = m.body?.contentType?.toLowerCase() === "html" ? htmlToText(m.body.content ?? "") : m.body?.content ?? m.bodyPreview ?? "";
      out.push({ messageId: m.id, threadId: m.conversationId, from: m.from?.emailAddress?.name ? `${m.from.emailAddress.name} <${addr}>` : addr, subject: m.subject ?? "", receivedAt, body: stripQuoted(text), rfcId: m.internetMessageId ?? null });
    }
    return out;
  },
  async scan(at, me, targets, sinceMs, cap) {
    // Every message since the time, all folders (inbox, sent, rules-filed), newest first; matched against the addresses
    // here — Graph's OR-chains on from/to are refused as inefficient on large mailboxes.
    const t = { addresses: new Set(targets.addresses), domains: new Set(targets.domains) };
    const out: ScannedMessage[] = [];
    const since = new Date(sinceMs).toISOString();
    let url: string | undefined = `${GRAPH}/messages?${new URLSearchParams({ $filter: `receivedDateTime ge ${since}`, $orderby: "receivedDateTime desc", $select: "id,conversationId,internetMessageId,subject,receivedDateTime,from,toRecipients,ccRecipients,body,bodyPreview,isDraft", $top: "100" })}`;
    let pages = 0;
    while (url && pages < 20 && out.length < cap) {
      pages++;
      const d: { value?: MMessage[]; "@odata.nextLink"?: string } = await json(await fetch(url, { headers: msHeaders(at) }), "Outlook messages");
      for (const m of d.value ?? []) {
        if (m.isDraft) continue;
        const from = (m.from?.emailAddress?.address ?? "").toLowerCase();
        const outbound = from === me;
        const hit = matchTargets(outbound ? "out" : "in", from, [...(m.toRecipients ?? []), ...(m.ccRecipients ?? [])].map((r) => (r.emailAddress?.address ?? "").toLowerCase()), t, me);
        if (!hit) continue;
        const text = m.body?.contentType?.toLowerCase() === "html" ? htmlToText(m.body.content ?? "") : m.body?.content ?? m.bodyPreview ?? "";
        out.push({ direction: outbound ? "out" : "in", ...hit, messageId: m.id, threadId: m.conversationId, from: m.from?.emailAddress?.name ? `${m.from.emailAddress.name} <${from}>` : from, subject: m.subject ?? "", receivedAt: Date.parse(m.receivedDateTime), body: stripQuoted(text), rfcId: m.internetMessageId ?? null });
        if (out.length >= cap) break;
      }
      url = d["@odata.nextLink"];
    }
    return out;
  },
};

export const PROVIDERS: Record<MailProvider, ProviderApi> = { gmail, outlook, imap };
