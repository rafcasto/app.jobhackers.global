import "server-only";
import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { MAIL_PROVIDERS, type MailProvider, type MailSuggestion, type MailboxSettings, type TouchMail } from "@/lib/mail/types";
import { companyDomains, domainOf } from "@/lib/mail/domains";
import { buildMatcher, companySearchTerms, isAtsSender, type MatchApp, type MatchContact } from "@/lib/mail/match";
import { attributeApplication } from "@/lib/mail/attribute";
import { addressOf, dayIn, displayName, type MailAttachment } from "@/lib/mail/mime";
import { contactAppIds } from "@/lib/pipeline/contacts";
import type { Application, Contact, Profile, Touch } from "@/lib/pipeline/types";
import { decrypt, encrypt } from "./crypto";
import { MailAuthError, PROVIDERS, type InboundMessage, type ScanQuery, type ScannedMessage, type TokenSet } from "./providers";
import { isImapCreds, type ImapCreds } from "./imap";

// Where the tokens live and the two jobs that use them: send a message from the member's mailbox and record it as an
// outbound touch, and sync — find mail with the member's contacts (threads started here, and threads started anywhere
// else) and record it: inbound as an unclassified reply (Follow-ups › Replies asks the member to classify it; nothing
// moves on its own), outbound sent outside the app as a logged follow-up.

interface StoredTokens { uid: string; provider: MailProvider; email: string; sealed: string; updatedAt: number }

const tokenDoc = (uid: string, provider: MailProvider) => adminDb().doc(`mailTokens/${uid}__${provider}`);
const mailboxDoc = (uid: string) => adminDb().doc(`users/${uid}/settings/mailbox`);

export async function saveConnection(uid: string, provider: MailProvider, email: string, t: TokenSet) {
  const prev = (await tokenDoc(uid, provider).get()).data() as StoredTokens | undefined;
  // Google sends a refresh token only on first consent unless prompt=consent; keep the old one if this answer has none.
  const refreshToken = t.refreshToken || (prev ? (JSON.parse(decrypt(prev.sealed)) as TokenSet).refreshToken : null);
  await tokenDoc(uid, provider).set({ uid, provider, email, sealed: encrypt(JSON.stringify({ ...t, refreshToken })), updatedAt: Date.now() } satisfies StoredTokens);
  const settings = ((await mailboxDoc(uid).get()).data() ?? {}) as MailboxSettings;
  await mailboxDoc(uid).set({
    accounts: { [provider]: { email, connectedAt: Date.now(), lastSyncAt: null, lastSyncResult: null, needsReconnect: false } },
    ...(settings.defaultProvider && settings.accounts?.[settings.defaultProvider]?.email ? {} : { defaultProvider: provider }),
  }, { merge: true });
}

/** An IMAP/SMTP mailbox: the credentials, sealed like the OAuth tokens. Verified by the caller first. */
export async function saveImapConnection(uid: string, c: ImapCreds) {
  await tokenDoc(uid, "imap").set({ uid, provider: "imap", email: c.email, sealed: encrypt(JSON.stringify(c)), updatedAt: Date.now() } satisfies StoredTokens);
  const settings = ((await mailboxDoc(uid).get()).data() ?? {}) as MailboxSettings;
  await mailboxDoc(uid).set({
    accounts: { imap: { email: c.email, connectedAt: Date.now(), lastSyncAt: null, lastSyncResult: null, needsReconnect: false, imapHost: c.imap.host, smtpHost: c.smtp.host } },
    ...(settings.defaultProvider && settings.accounts?.[settings.defaultProvider]?.email ? {} : { defaultProvider: "imap" }),
  }, { merge: true });
}

export async function removeConnection(uid: string, provider: MailProvider) {
  const snap = await tokenDoc(uid, provider).get();
  const stored = snap.data() as StoredTokens | undefined;
  if (stored) {
    try { const t = JSON.parse(decrypt(stored.sealed)) as TokenSet | ImapCreds; if (!isImapCreds(t)) await PROVIDERS[provider].revoke?.(t.refreshToken || t.accessToken); } catch { /* revoke is best-effort */ }
    await snap.ref.delete();
  }
  const settings = ((await mailboxDoc(uid).get()).data() ?? {}) as MailboxSettings;
  const other = MAIL_PROVIDERS.find((p) => p !== provider && settings.accounts?.[p]?.email) ?? null;
  await mailboxDoc(uid).set({ accounts: { [provider]: FieldValue.delete() }, ...(settings.defaultProvider === provider ? { defaultProvider: other } : {}) }, { merge: true });
}

/** A live access token, refreshed when it is about to expire. A refused refresh marks the account for reconnecting. */
export async function accessFor(uid: string, provider: MailProvider): Promise<{ accessToken: string; email: string }> {
  const snap = await tokenDoc(uid, provider).get();
  const stored = snap.data() as StoredTokens | undefined;
  if (!stored) throw new MailAuthError(`${provider} isn't connected.`);
  const plain = decrypt(stored.sealed);
  const t = JSON.parse(plain) as TokenSet | ImapCreds;
  // IMAP: the credentials themselves are what the provider functions take.
  if (isImapCreds(t)) return { accessToken: plain, email: stored.email };
  if (t.expiresAt > Date.now() + 30_000) return { accessToken: t.accessToken, email: stored.email };
  if (!t.refreshToken) throw await markReconnect(uid, provider, new MailAuthError("The mailbox needs to be connected again."));
  try {
    const next = await PROVIDERS[provider].refresh(t.refreshToken);
    const merged: TokenSet = { ...next, refreshToken: next.refreshToken || t.refreshToken };
    await snap.ref.set({ sealed: encrypt(JSON.stringify(merged)), updatedAt: Date.now() }, { merge: true });
    return { accessToken: merged.accessToken, email: stored.email };
  } catch (e) {
    if (e instanceof MailAuthError) throw await markReconnect(uid, provider, e);
    throw e;
  }
}

async function markReconnect(uid: string, provider: MailProvider, e: Error) {
  await mailboxDoc(uid).set({ accounts: { [provider]: { needsReconnect: true } } }, { merge: true }).catch(() => {});
  return e;
}

/** One touch per provider message, whoever records it first. */
const idFor = (provider: MailProvider, messageId: string) => `mail-${provider}-${createHash("sha1").update(messageId).digest("hex").slice(0, 24)}`;

export interface SendRequest {
  provider: MailProvider; to: string; subject: string; body: string;
  contactId: string; applicationId: string | null; kind: Touch["kind"]; at: string;
  attachments?: MailAttachment[];
}

/** Send from the member's mailbox. When the contact already has a mail thread on this provider, the message goes into it. */
export async function sendAndRecord(uid: string, r: SendRequest): Promise<{ touchId: string; threaded: boolean }> {
  const db = adminDb();
  const { accessToken, email } = await accessFor(uid, r.provider);
  const prior = r.contactId ? await db.collection(`users/${uid}/touches`).where("contactId", "==", r.contactId).get() : null;
  // The thread for this application: one recruiter on two roles keeps two threads.
  const last = prior?.docs.map((d) => d.data() as Touch).filter((t) => t.mail?.provider === r.provider && t.mail.threadId && (!r.applicationId || !t.applicationId || t.applicationId === r.applicationId))
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))[0];
  const thread = last?.mail ? { threadId: last.mail.threadId, messageId: last.mail.messageId, rfcId: last.mail.rfcId, subject: last.mail.subject } : null;
  const sent = await PROVIDERS[r.provider].send(accessToken, { from: email, to: r.to, subject: r.subject, body: r.body, thread, attachments: r.attachments });
  const mail: TouchMail = { provider: r.provider, messageId: sent.messageId, threadId: sent.threadId, rfcId: sent.rfcId, subject: sent.subject, from: email, to: r.to };
  // The same id sync would give it, so a sync running alongside can never log this message a second time.
  const ref = db.doc(`users/${uid}/touches/${idFor(r.provider, sent.messageId)}`);
  await ref.set({
    contactId: r.contactId, applicationId: r.applicationId, direction: "out", kind: r.kind, at: r.at, body: r.body, replyType: null,
    channel: "Email", mail, domain: domainOf(r.to) || null, matchReason: "sent", needsApplication: false,
    ...(r.attachments?.length ? { attachments: r.attachments.map((a) => a.filename) } : {}), createdAt: Date.now(),
  });
  return { touchId: ref.id, threaded: !!thread };
}

/** How far back sync looks: threads started here, and — the first time it sees a contact or an application — any mail
 *  with them. After that each run starts a little before the last one, to catch mail that arrived late. */
const LOOKBACK_DAYS = 90;
const SCAN_OVERLAP_MS = 2 * 86_400_000;
const SCAN_CAP = 300;
const NO_REPLY = /no-?reply|donotreply|notifications?@|mailer-daemon/i;
/** Applications whose company's mail counts as a reply: applied and later, while the process is alive. */
const MATCH_STATES = new Set(["applied", "responded", "assessment", "interview", "offer"]);
const DAY = 86_400_000;
/** Hidden-market leads (lib/mail/match.ts `lead`): subject words the Gmail search looks for, the first look back, a cap per run. */
const LEAD_TERMS = ["opportunity", "role", "position", "opening", "hiring", "recruiter", "recruiting", "your profile", "your background", "interview", "vacancy"];
const LEADS_KEY = "l:v1";
const LEAD_LOOKBACK_DAYS = 30;
const LEADS_CAP = 40;

/** acme-robotics.co.uk → "Acme Robotics"; the sender's display name after " at " / " | " wins when it has one. */
function companyFromDomain(domain: string, fromHeader: string): string {
  const named = displayName(fromHeader).match(/(?:\bat\b|@|\||·|-)\s*([A-Z][\w&.' ]{1,40})$/);
  if (named) return named[1].trim();
  return (domain.split(".")[0] ?? domain).split(/[-_]/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
}

export interface SyncResult { found: number; logged: number; suggested: number; checked: number; errors: string[] }

/** Pick up mail that belongs to the member's job search:
 *  1. replies in threads the member started from here (from anyone — a recruiter looping in a colleague counts);
 *  2. any mail to or from a saved contact's address, wherever the thread started — the member's own Gmail/Outlook too;
 *  3. mail from anyone at a company the member applied to — an interview invite from a stranger or an ATS — recorded as
 *     a reply on that application, its sender saved as a contact (lib/mail/match.ts decides what counts);
 *  4. mail from a stranger at a contact's company that no application claims — kept as a suggestion to add them.
 *  Inbound becomes an unclassified reply; outbound the member sent outside the app is logged as a follow-up. The first
 *  time a contact, application or domain is seen, its last 90 days are searched. Ids are deterministic per message,
 *  so running it twice records nothing twice. */
export async function syncReplies(uid: string, opts: { refetchContactIds?: string[] } = {}): Promise<SyncResult> {
  const db = adminDb();
  const [settingsSnap, profileSnap, contactsSnap, appsSnap] = await Promise.all([
    mailboxDoc(uid).get(), db.doc(`users/${uid}`).get(), db.collection(`users/${uid}/contacts`).get(),
    db.collection(`users/${uid}/applications`).select("company", "role", "url", "state", "stateAt", "appliedAt").get(),
  ]);
  const settings = (settingsSnap.data() ?? {}) as MailboxSettings;
  const tz = (profileSnap.data() as Profile | undefined)?.scanSchedule?.tz ?? null;
  const since = dayIn(Date.now() - LOOKBACK_DAYS * DAY, tz);
  const recent = await db.collection(`users/${uid}/touches`).where("at", ">=", since).get();
  const touches = recent.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Touch, "id">) }));
  const contacts = contactsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Contact, "id">) }));
  const apps = appsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Application, "id">) }));
  const appById = new Map(apps.map((a) => [a.id, a]));

  // Saved contacts by address (the first one wins when two share it), and by address + application for ATS senders.
  const byAddress = new Map<string, MatchContact>();
  const byAddressApp = new Map<string, string>();
  for (const c of contacts) {
    const a = c.email?.trim().toLowerCase();
    if (!a) continue;
    const ids = contactAppIds(c);
    for (const id of ids.length ? ids : [""]) byAddressApp.set(`${a}|${id}`, c.id);
    if (!NO_REPLY.test(a) && !byAddress.has(a)) byAddress.set(a, { id: c.id, applicationId: ids[0] ?? null, applicationIds: ids });
  }
  // Which application each thread belongs to: the first touch in it that names one.
  const threadApp = new Map<string, string>();
  for (const t of [...touches].sort((x, y) => (x.createdAt ?? 0) - (y.createdAt ?? 0))) if (t.mail?.threadId && t.applicationId && !threadApp.has(t.mail.threadId)) threadApp.set(t.mail.threadId, t.applicationId);
  const contactById = new Map(contacts.map((c) => [c.id, c]));
  // Company domains (contacts' addresses, company-hosted postings): per application, or — with none — for suggestions.
  const domains = companyDomains(contacts, apps);
  const appDomains = new Map<string, string[]>();
  const suggestDomains = new Map<string, { company: string }>();
  for (const d of domains) {
    if (d.applicationId) appDomains.set(d.applicationId, [...(appDomains.get(d.applicationId) ?? []), d.domain]);
    else suggestDomains.set(d.domain, { company: d.company });
  }
  const matchApps: MatchApp[] = apps.filter((a) => MATCH_STATES.has(a.state)).map((a) => ({
    id: a.id, company: a.company, role: a.role, domains: appDomains.get(a.id) ?? [],
    since: Date.parse(`${a.appliedAt || a.stateAt || since}T00:00:00Z`) - DAY,
  }));

  let suggested = 0;
  const hasOut = new Set(touches.filter((t) => t.direction === "out").map((t) => t.contactId));
  // "Mark sent" by hand (no mail stamp) for this contact on this day: the scanned copy of that message is the same message.
  const markedByHand = new Set(touches.filter((t) => t.direction === "out" && !t.mail).map((t) => `${t.contactId}|${t.at}`));
  const errors: string[] = [];
  let found = 0, logged = 0, checked = 0;

  /** The contact a company email belongs to: the saved one for this sender on this application, else a new one. */
  async function contactFor(m: InboundMessage, from: string, appId: string): Promise<string> {
    const key = `${from}|${appId}`;
    const onApp = byAddressApp.get(key);
    if (onApp) return onApp;
    const known = isAtsSender(from.split("@")[1] ?? "") ? undefined : byAddress.get(from);
    if (known) {
      // The same person on one more role: link them to it too.
      const ids = [...new Set([...(known.applicationIds ?? []), appId])];
      await db.doc(`users/${uid}/contacts/${known.id}`).set({ applicationIds: ids, applicationId: known.applicationId ?? appId }, { merge: true });
      known.applicationIds = ids;
      byAddressApp.set(key, known.id);
      return known.id;
    }
    const app = appById.get(appId);
    const name = displayName(m.from) || from.split("@")[0];
    const ref = await db.collection(`users/${uid}/contacts`).add({
      name, company: app?.company ?? "", type: "recruiter", title: "", linkedin: "", email: from, applicationId: appId, applicationIds: [appId],
      notes: "Added from your mailbox — they emailed about this application.", source: "mail", createdAt: Date.now(),
    });
    byAddressApp.set(key, ref.id);
    if (!isAtsSender(from.split("@")[1] ?? "") && !byAddress.has(from)) byAddress.set(from, { id: ref.id, applicationId: appId, applicationIds: [appId] });
    return ref.id;
  }

  for (const provider of MAIL_PROVIDERS) {
    const account = settings.accounts?.[provider];
    if (!account?.email) continue;
    let access: { accessToken: string; email: string };
    try { access = await accessFor(uid, provider); }
    catch (e) { errors.push(`${provider}: ${e instanceof Error ? e.message : "couldn't sign in"}`); continue; }
    const seen = new Set(touches.filter((t) => t.mail?.provider === provider).map((t) => t.mail!.messageId));
    let mineIn = 0, mineOut = 0, leadsThisRun = 0;

    const record = async (m: InboundMessage, direction: "in" | "out", contactId: string, applicationId: string | null, to: string, matchReason: Touch["matchReason"], needsApplication = false) => {
      if (seen.has(m.messageId)) return;
      seen.add(m.messageId);
      if (direction === "out" && markedByHand.has(`${contactId}|${dayIn(m.receivedAt, tz)}`)) return;
      const mail: TouchMail = { provider, messageId: m.messageId, threadId: m.threadId, rfcId: m.rfcId, subject: m.subject, from: m.from, to };
      const kind: Touch["kind"] = direction === "in" ? "reply" : hasOut.has(contactId) ? "followup" : "outreach";
      try {
        // The other side's domain: the sender for inbound, the first recipient that isn't the member for outbound.
        const other = direction === "in" ? addressOf(m.from) : to.split(",").map((x) => addressOf(x)).find((x) => x && x !== access.email) ?? "";
        await db.doc(`users/${uid}/touches/${idFor(provider, m.messageId)}`).create({
          contactId, applicationId, direction, kind, at: dayIn(m.receivedAt, tz), body: m.body.slice(0, 20_000), replyType: null, channel: "Email", mail,
          domain: other ? domainOf(other) || null : null, matchReason, needsApplication, createdAt: m.receivedAt,
        });
        if (direction === "in") { found++; mineIn++; } else { logged++; mineOut++; hasOut.add(contactId); }
      } catch { /* already recorded */ }
    };

    // 1. Threads started here.
    const threads = new Map<string, { contactId: string; applicationId: string | null; firstOutMs: number }>();
    for (const t of touches) {
      if (t.mail?.provider !== provider || !t.mail.threadId || t.direction !== "out") continue;
      const cur = threads.get(t.mail.threadId);
      const ms = t.createdAt ?? 0;
      if (!cur) threads.set(t.mail.threadId, { contactId: t.contactId, applicationId: t.applicationId ?? null, firstOutMs: ms });
      else cur.firstOutMs = Math.min(cur.firstOutMs, ms);
    }
    let authFailed = false;
    for (const [threadId, info] of threads) {
      checked++;
      try {
        for (const m of await PROVIDERS[provider].replies(access.accessToken, threadId, access.email, info.firstOutMs - 60_000)) await record(m, "in", info.contactId, info.applicationId, access.email, "thread");
      } catch (e) {
        errors.push(`${provider}: ${e instanceof Error ? e.message : "a thread couldn't be read"}`);
        if (e instanceof MailAuthError) { authFailed = true; break; }
      }
    }

    // 2–4. Mail with contacts and applied-to companies, wherever it started.
    const match = buildMatcher({ me: access.email, contacts: byAddress, apps: matchApps, suggestDomains, leads: provider === "gmail" });
    const names = companySearchTerms(matchApps);
    const all = { addresses: [...byAddress.keys()], domains: [...new Set([...names.domains, ...suggestDomains.keys()])], phrases: names.phrases, subjects: provider === "gmail" ? LEAD_TERMS : [] };
    const keysNow = [...all.addresses.map((a) => `a:${a}`), ...matchApps.map((a) => `c:${a.id}`), ...all.domains.map((d) => `d:${d}`), ...(all.subjects.length ? [LEADS_KEY] : [])];
    const stored = new Set((((await tokenDoc(uid, provider).get()).data() as { scannedKeys?: string[] } | undefined)?.scannedKeys) ?? []);
    // "Fetch mail" for chosen contacts: forget their addresses were scanned, so this run searches them over the full look-back.
    for (const id of opts.refetchContactIds ?? []) { const e = contactById.get(id)?.email?.trim().toLowerCase(); if (e) stored.delete(`a:${e}`); }
    const fresh = keysNow.filter((k) => !stored.has(k));
    let scanOk = !authFailed;
    const runScan = async (query: ScanQuery, sinceMs: number) => {
      const scanned = await PROVIDERS[provider].scan(access.accessToken, access.email, query, { sinceMs, cap: SCAN_CAP, match, known: seen });
      checked += scanned.length;
      // Oldest first, so a contact's first outbound is "outreach" and the ones after "followup".
      for (const m of [...scanned].sort((a, b) => a.receivedAt - b.receivedAt)) {
        const h = m.hit;
        if (h.kind === "suggest") { const info = suggestDomains.get(h.domain); if (info && await suggest(uid, provider, m, { company: info.company, applicationId: null, kind: "person" }, tz)) suggested++; continue; }
        if (h.kind === "lead") { if (leadsThisRun < LEADS_CAP && await suggest(uid, provider, m, { company: companyFromDomain(h.domain, m.from), applicationId: null, kind: "lead" }, tz)) { suggested++; leadsThisRun++; } continue; }
        if (h.kind === "company") {
          if (seen.has(m.messageId)) continue;
          const contactId = await contactFor(m, h.counterpart[0], h.applicationId);
          await record(m, "in", contactId, h.applicationId, access.email, h.reason);
          continue;
        }
        const c = byAddress.get(h.contactAddress);
        if (c) {
          // A contact on several roles: the thread, then the one role the email names — else the member picks.
          const ids = c.applicationIds?.length ? c.applicationIds : contactAppIds(contactById.get(c.id) ?? {});
          const at = attributeApplication({ threadAppId: threadApp.get(m.threadId) ?? null, appIds: ids, apps, subject: m.subject, body: m.body });
          if (at.applicationId) threadApp.set(m.threadId, at.applicationId);
          await record(m, m.direction, c.id, at.applicationId, m.direction === "in" ? access.email : h.counterpart.join(", "), at.reason === "none" ? null : at.reason, at.reason === "none");
        }
      }
    };
    if (scanOk && keysNow.length) {
      try {
        // A contact, application or domain seen for the first time: search its last 90 days.
        if (fresh.length) {
          const isFresh = (prefix: string, v: string) => !stored.size || !stored.has(`${prefix}${v}`);
          const freshApps = matchApps.filter((a) => isFresh("c:", a.id));
          const freshNames = companySearchTerms(freshApps);
          await runScan({
            addresses: all.addresses.filter((a) => isFresh("a:", a)),
            domains: [...new Set([...freshNames.domains, ...all.domains.filter((d) => isFresh("d:", d))])],
            phrases: freshNames.phrases,
          }, Date.now() - LOOKBACK_DAYS * DAY);
          // Leads, the first time: a shorter look back — cold notes older than a month have usually gone stale.
          if (all.subjects.length && isFresh("", LEADS_KEY)) await runScan({ addresses: [], domains: [], phrases: [], subjects: all.subjects }, Date.now() - LEAD_LOOKBACK_DAYS * DAY);
        }
        // Everything, since the last run.
        if (account.lastSyncAt && stored.size) await runScan(all, account.lastSyncAt - SCAN_OVERLAP_MS);
      } catch (e) { scanOk = false; errors.push(`${provider}: ${e instanceof Error ? e.message : "couldn't search the mailbox"}`); }
    }
    if (scanOk) await tokenDoc(uid, provider).set({ scannedKeys: keysNow.slice(0, 5000) }, { merge: true }).catch(() => {});

    const parts = [mineIn && `${mineIn} new repl${mineIn === 1 ? "y" : "ies"}`, mineOut && `${mineOut} sent elsewhere logged`, suggested && `${suggested} new ${suggested === 1 ? "person" : "people"} to add`].filter(Boolean);
    await stamp(uid, provider, parts.length ? `${parts.join(", ")}.` : keysNow.length ? "Nothing new." : "Apply to a role or add a contact's email to track mail about it.");
  }
  return { found, logged, suggested, checked, errors };
}

/** Keep (or refresh) a suggestion for someone at a pipeline company. Returns true when it's new or newly active.
 *  A dismissed or saved suggestion stays as it is — the member already decided. */
async function suggest(uid: string, provider: MailProvider, m: ScannedMessage, info: { company: string; applicationId: string | null; kind: "person" | "lead" }, tz: string | null): Promise<boolean> {
  const email = m.hit.counterpart[0];
  const ref = adminDb().doc(`users/${uid}/mailSuggestions/${createHash("sha1").update(email).digest("hex").slice(0, 24)}`);
  const snap = await ref.get();
  const prev = snap.data() as (MailSuggestion & { messageIds?: string[] }) | undefined;
  if (prev && prev.status !== "pending") return false;
  if (prev?.messageIds?.includes(m.messageId)) return false;
  const name = m.from.includes("<") ? m.from.slice(0, m.from.indexOf("<")).replace(/["']/g, "").trim() : "";
  const last: MailSuggestion["last"] = { provider, messageId: m.messageId, threadId: m.threadId, rfcId: m.rfcId, subject: m.subject, body: m.body.slice(0, 8_000), receivedAt: m.receivedAt, at: dayIn(m.receivedAt, tz) };
  const newer = !prev || m.receivedAt >= prev.lastSeenAt;
  await ref.set({
    email, name: prev?.name || name || email.split("@")[0], domain: domainOf(email) || (email.split("@")[1] ?? ""), company: prev?.company || info.company, applicationId: prev?.applicationId ?? info.applicationId,
    kind: prev?.kind === "person" ? "person" : info.kind,
    status: "pending", count: (prev?.count ?? 0) + 1, firstSeenAt: Math.min(prev?.firstSeenAt ?? m.receivedAt, m.receivedAt), lastSeenAt: Math.max(prev?.lastSeenAt ?? 0, m.receivedAt),
    last: newer ? last : prev!.last, messageIds: [...(prev?.messageIds ?? []), m.messageId].slice(-30), createdAt: prev?.createdAt ?? Date.now(),
  });
  return !prev;
}

const stamp = (uid: string, provider: MailProvider, result: string) =>
  mailboxDoc(uid).set({ accounts: { [provider]: { lastSyncAt: Date.now(), lastSyncResult: result } } }, { merge: true }).catch(() => {});

/** Every member with a linked mailbox — for the cron. */
export async function membersWithMailboxes(): Promise<string[]> {
  const snap = await adminDb().collection("mailTokens").select("uid").get();
  return [...new Set(snap.docs.map((d) => d.get("uid") as string).filter(Boolean))];
}

