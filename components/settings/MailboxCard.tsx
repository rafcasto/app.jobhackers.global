"use client";

import { useEffect, useState } from "react";
import { Check, Mail } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import { OAUTH_PROVIDERS, PROVIDER_LABEL, connectedAccounts, providerShown, type MailProvider, type MailboxSettings } from "@/lib/mail/types";
import { connectImap, connectMailbox, disconnectMailbox, setDefaultMailbox } from "@/lib/mail/client";
import { IMAP_PRESETS, presetFor, type ServerSettings } from "@/lib/mail/presets";
import { useText } from "@/components/text/TextProvider";
import { SETTINGS_TEXT } from "@/lib/text/settings";

const fmt = (ms: number | null | undefined) => (ms ? new Date(ms).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

// Settings › Email: link Gmail (Outlook and IMAP behind NEXT_PUBLIC_MAIL_PROVIDERS) so Follow-ups can send from your own address and pick up replies on its own.
// Nothing is ever sent without a click in the composer; replies arrive unclassified and wait for you.
export default function MailboxCard() {
  const tx = useText(SETTINGS_TEXT);
  const { user } = useAuth();
  const uid = user?.uid;
  const { data } = useLiveDoc<MailboxSettings>(uid ? paths.mailbox(uid) : null);
  const [busy, setBusy] = useState<MailProvider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const linked = connectedAccounts(data);

  // Back from the provider: ?mail=connected|error — say so once, then clean the URL.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const m = q.get("mail");
    if (!m) return;
    const provider = q.get("provider") as MailProvider | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (m === "connected") setNotice(`${provider ? PROVIDER_LABEL[provider] : "Mailbox"} connected.`); else setError(q.get("reason") || "Couldn't connect.");
    for (const k of ["mail", "provider", "reason"]) q.delete(k);
    window.history.replaceState(null, "", `${window.location.pathname}${q.size ? `?${q}` : ""}`);
  }, []);

  async function run(p: MailProvider, fn: () => Promise<unknown>) {
    setBusy(p); setError(null); setNotice(null);
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(null); }
  }

  return (
    <section className="space-y-3" aria-labelledby="s-mail">
      <h2 id="s-mail" className="text-lg">{tx("settings.email.email")}</h2>
      <p className="max-w-prose text-sm text-jh-mute">{tx("settings.email.send-follow-ups-from-your-own")}</p>
      <div className="card divide-y divide-jh-line px-5">
        {OAUTH_PROVIDERS.filter((p) => providerShown(p, data)).map((p) => {
          const a = data?.accounts?.[p];
          const isDefault = linked.length > 1 && data?.defaultProvider === p;
          return (
            <div key={p} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-display text-ui font-semibold text-jh-ink">
                  <Mail className={`h-4 w-4 ${a?.email && !a.needsReconnect ? "text-rb-green-dark" : "text-jh-mute"}`} strokeWidth={1.5} aria-hidden />
                  {PROVIDER_LABEL[p]}{isDefault && <span className="pill-neutral">{tx("settings.email.sends")}</span>}
                </p>
                <p className="truncate text-sm text-jh-mute">
                  {a?.email ? <>{a.email}{a.needsReconnect ? <span className="text-jh-red">{" "}{tx("settings.email.needs-reconnecting")}</span> : a.lastSyncAt ? <>{" "}{tx("settings.email.replies-checked", { date: fmt(a.lastSyncAt) })}{a.lastSyncResult ? ` — ${a.lastSyncResult}` : ""}</> : ` ${tx("settings.email.connected")}`}</> : p === "gmail" ? tx("settings.email.google-workspace-or-gmail-com") : tx("settings.email.outlook-com-hotmail-microsoft-365")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {a?.email && linked.length > 1 && !isDefault && <button type="button" className="quiet text-sm" disabled={!!busy} onClick={() => user && run(p, () => setDefaultMailbox(user, p))}>{tx("settings.email.send-from-this")}</button>}
                {a?.email && !a.needsReconnect
                  ? <button type="button" className="btn-secondary btn-sm" disabled={!!busy} onClick={() => user && run(p, () => disconnectMailbox(user, p))}>{busy === p ? tx("settings.email.disconnecting") : tx("settings.email.disconnect")}</button>
                  : <button type="button" className="btn-primary btn-sm" disabled={!!busy} onClick={() => user && run(p, () => connectMailbox(user, p))}>{busy === p ? tx("settings.email.opening") : a?.email ? tx("settings.email.reconnect") : tx("settings.email.connect")}</button>}
              </div>
            </div>
          );
        })}
        {providerShown("imap", data) && <ImapRow data={data} linkedCount={linked.length} busy={busy} run={run} />}
      </div>
      {notice && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> {notice}</p>}
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      <ul className="space-y-1 text-sm text-jh-body" aria-label="How we handle your email">
        {["Nothing is sent until you press Send.", "About once an hour we check only threads with your contacts and hiring mail from companies you applied to. The first check goes back 3 months; nothing else is stored.", "Disconnect any time and access is revoked."].map((t) => (
          <li key={t} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-rb-green-dark" strokeWidth={2} aria-hidden />{t}</li>
        ))}
      </ul>
      <p className="text-xs text-jh-mute">Mail you send to a contact from your own mailbox counts as a follow-up. {providerShown("imap", data) && "Other mailboxes use an app password (never your normal password), stored encrypted. "}<a href="/privacy#email" className="link text-xs">How we handle your email</a></p>
    </section>
  );
}

const EMPTY = { email: "", user: "", pass: "", preset: "custom", imap: { host: "", port: 993, secure: true } as ServerSettings, smtp: { host: "", port: 465, secure: true } as ServerSettings };

/** Any other mailbox — Yahoo, iCloud, Zoho, Fastmail, a custom domain — over IMAP (read) and SMTP (send). */
function ImapRow({ data, linkedCount, busy, run }: { data: MailboxSettings | null; linkedCount: number; busy: MailProvider | null; run: (p: MailProvider, fn: () => Promise<unknown>) => Promise<void> }) {
  const tx = useText(SETTINGS_TEXT);
  const { user } = useAuth();
  const a = data?.accounts?.imap;
  const isDefault = linkedCount > 1 && data?.defaultProvider === "imap";
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(EMPTY);
  const preset = IMAP_PRESETS.find((p) => p.id === f.preset) ?? IMAP_PRESETS[IMAP_PRESETS.length - 1];
  const pick = (id: string) => { const p = IMAP_PRESETS.find((x) => x.id === id)!; setF({ ...f, preset: id, imap: { ...p.imap }, smtp: { ...p.smtp } }); };
  const onEmail = (email: string) => {
    // Typing the address picks the matching provider's settings, until the member picks one themselves.
    const p = presetFor(email);
    setF((cur) => ({ ...cur, email, ...(cur.preset === "custom" && !cur.imap.host && p.id !== "custom" ? { preset: p.id, imap: { ...p.imap }, smtp: { ...p.smtp } } : {}) }));
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    await run("imap", async () => { await connectImap(user, { email: f.email, user: f.user || undefined, pass: f.pass, imap: f.imap, smtp: f.smtp }); setOpen(false); setF(EMPTY); });
  }
  const srv = (k: "imap" | "smtp", label: string) => (
    <fieldset className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2">
      <legend className="label">{label}</legend>
      <input className="field h-11 py-0 font-mono text-sm" value={f[k].host} onChange={(e) => setF({ ...f, [k]: { ...f[k], host: e.target.value.trim() } })} placeholder={k === "imap" ? "imap.example.com" : "smtp.example.com"} aria-label={`${label} host`} required />
      <select className="field h-11 py-0 font-mono text-sm" value={f[k].port} aria-label={`${label} port`} onChange={(e) => { const port = Number(e.target.value); setF({ ...f, [k]: { ...f[k], port, secure: port === 993 || port === 465 } }); }}>
        {(k === "imap" ? [993, 143] : [465, 587, 2525, 25]).map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
    </fieldset>
  );
  return (
    <div className="space-y-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-display text-ui font-semibold text-jh-ink">
            <Mail className={`h-4 w-4 ${a?.email && !a.needsReconnect ? "text-rb-green-dark" : "text-jh-mute"}`} strokeWidth={1.5} aria-hidden />
            {tx("settings.email.other-mailbox-imap-smtp")}{isDefault && <span className="pill-neutral">{tx("settings.email.sends")}</span>}
          </p>
          <p className="truncate text-sm text-jh-mute">
            {a?.email ? <>{a.email} · {a.imapHost}{a.needsReconnect ? <span className="text-jh-red">{" "}{tx("settings.email.password-refused-reconnect")}</span> : a.lastSyncAt ? <>{" "}{tx("settings.email.checked", { date: fmt(a.lastSyncAt) })}{a.lastSyncResult ? ` — ${a.lastSyncResult}` : ""}</> : ""}</> : tx("settings.email.yahoo-icloud-zoho-fastmail-aol-your")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {a?.email && linkedCount > 1 && !isDefault && <button type="button" className="quiet text-sm" disabled={!!busy} onClick={() => user && run("imap", () => setDefaultMailbox(user, "imap"))}>{tx("settings.email.send-from-this")}</button>}
          {a?.email && <button type="button" className="btn-secondary btn-sm" disabled={!!busy} onClick={() => user && run("imap", () => disconnectMailbox(user, "imap"))}>{busy === "imap" && !open ? tx("settings.email.disconnecting") : tx("settings.email.disconnect")}</button>}
          {(!a?.email || a.needsReconnect) && <button type="button" className={open ? "btn-secondary btn-sm" : "btn-primary btn-sm"} aria-expanded={open} onClick={() => { setOpen(!open); if (a?.email && !f.email) onEmail(a.email); }}>{open ? tx("settings.email.cancel") : a?.email ? tx("settings.email.reconnect") : tx("settings.email.connect")}</button>}
        </div>
      </div>
      {open && (
        <form onSubmit={submit} className="space-y-4 rounded-sm border border-jh-line p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="im-email">{tx("settings.email.email-address")}</label><input id="im-email" type="email" className="field h-11 py-0" value={f.email} onChange={(e) => onEmail(e.target.value.trim())} required autoComplete="email" /></div>
            <div>
              <label className="label" htmlFor="im-preset">{tx("settings.email.provider")}</label>
              <select id="im-preset" className="field h-11 py-0" value={f.preset} onChange={(e) => pick(e.target.value)}>{IMAP_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
            </div>
            <div><label className="label" htmlFor="im-pass">{tx("settings.email.app-password")}</label><input id="im-pass" type="password" className="field h-11 py-0 font-mono" value={f.pass} onChange={(e) => setF({ ...f, pass: e.target.value })} required autoComplete="off" /></div>
            <div><label className="label" htmlFor="im-user">{tx("settings.email.username")}{" "}<span className="font-normal text-jh-mute">{tx("settings.email.if-not-the-address")}</span></label><input id="im-user" className="field h-11 py-0" value={f.user} onChange={(e) => setF({ ...f, user: e.target.value })} placeholder={f.email} autoComplete="username" /></div>
          </div>
          <p className="text-xs text-jh-mute">{preset.help}{preset.helpUrl && <> <a href={preset.helpUrl} target="_blank" rel="noopener noreferrer" className="link text-xs">{tx("settings.email.make-one")}</a>.</>} Use an app password, not your normal password.</p>
          <div className="grid gap-4 sm:grid-cols-2">{srv("imap", "Incoming (IMAP)")}{srv("smtp", "Outgoing (SMTP)")}</div>
          <div className="flex items-center gap-3">
            <button type="submit" className="btn-primary" disabled={!!busy}>{busy === "imap" ? tx("settings.email.checking-both-servers") : tx("settings.email.connect")}</button>
            <span className="text-xs text-jh-mute">We log in to both servers before saving anything.</span>
          </div>
        </form>
      )}
    </div>
  );
}
