"use client";

import { useEffect, useMemo, useState } from "react";
import History from "@/components/editor/History";
import Segmented from "@/components/shell/Segmented";
import type { EmailTemplate } from "@/lib/access/inviteEmails";
import { EMAILS, originalEmail, parseEmail, placeholdersOf, previewEmail, sameEmail, type EmailKey } from "@/lib/access/siteEmails";
import type { Call } from "@/lib/access/useApi";

const PATH = "/api/editor/emails";
interface Loaded { emails: Record<EmailKey, { live: EmailTemplate; edited: boolean; draft: EmailTemplate | null }>; configured: boolean }

// Every email the app sends, as Admin › Emails edits the invitations, plus drafts, history and the password reset.
export default function EmailTab({ call }: { call: Call }) {
  const [saved, setSaved] = useState<Loaded | null>(null);
  const [typed, setTyped] = useState<Partial<Record<EmailKey, EmailTemplate>>>({});
  const [email, setEmail] = useState<EmailKey>("welcome");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let live = true;
    call<Loaded>(PATH).then((r) => { if (live) setSaved(r); }).catch((e) => { if (live) setError(e instanceof Error ? e.message : "Couldn't load the emails."); });
    return () => { live = false; };
  }, [call]);

  const state = saved?.emails[email], live = state?.live ?? originalEmail(email);
  const value = typed[email] ?? state?.draft ?? live;
  const problem = useMemo(() => { const p = parseEmail(email, value, live); return typeof p === "string" ? p : null; }, [email, value, live]);
  const preview = useMemo(() => previewEmail(email, value, typeof window === "undefined" ? "" : window.location.origin, "alex@example.com"), [email, value]);
  if (!saved || !state) return error ? <p role="alert" className="text-sm text-jh-red">{error}</p> : <p className="animate-pulse text-jh-mute">Loading…</p>;

  const dirty = !!typed[email] && !sameEmail(typed[email], state.draft ?? live), ready = !busy && !problem && !sameEmail(value, live);
  const edit = (t: EmailTemplate | undefined) => { setNotice(null); setTyped((d) => ({ ...d, [email]: t })); };
  async function act(run: () => Promise<string>) {
    setBusy(true); setError(null); setNotice(null);
    try { setNotice(await run()); } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); } finally { setBusy(false); }
  }
  const save = (action: "draft" | "publish", template: EmailTemplate | null, done: string) => act(async () => {
    setSaved(await call<Loaded>(PATH, { method: "PUT", body: JSON.stringify({ email, action, template }) }));
    setTyped((d) => ({ ...d, [email]: undefined })); setRound((n) => n + 1);
    return done;
  });
  const test = () => act(async () => `Test sent to ${(await call<{ to: string }>(PATH, { method: "POST", body: JSON.stringify({ email, template: value }) })).to}.`);
  const line = (k: "subject" | "heading" | "button", label: string) => (
    <div><label className="label" htmlFor={`ee-${k}`}>{label}</label><input id={`ee-${k}`} className="field h-11 py-0" value={value[k]} onChange={(e) => edit({ ...value, [k]: e.target.value })} /></div>
  );

  return (
    <div className="space-y-6">
      {!saved.configured && <p role="alert" className="text-sm text-jh-red">Emails can&rsquo;t be sent yet: RESEND_API_KEY and RESEND_FROM are missing where this site runs.</p>}
      <div className="overflow-x-auto"><div className="w-max"><Segmented<EmailKey> items={EMAILS.map((e) => ({ key: e.key, label: e.label }))} value={email} onChange={(k) => { setEmail(k); setError(null); setNotice(null); }} label="Email" /></div></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <form className="card space-y-4 self-start p-6" onSubmit={(e) => { e.preventDefault(); if (ready) void save("publish", value, "Published. Every email sent from now on uses this."); }}>
          <p className="text-sm text-jh-mute">{EMAILS.find((e) => e.key === email)!.when}</p>
          {line("subject", "Subject")}
          {line("heading", "Heading")}
          <div><label className="label" htmlFor="ee-body">Message</label><textarea id="ee-body" rows={12} className="field" value={value.body} onChange={(e) => edit({ ...value, body: e.target.value })} aria-describedby="ee-help" /></div>
          {line("button", "Button")}
          <div id="ee-help" className="space-y-1 text-xs text-jh-mute">
            <p>Leave an empty line between paragraphs. Put **two stars** around words to make them bold. These fill themselves in:</p>
            <ul>{Object.entries(placeholdersOf(email)).map(([k, v]) => <li key={k}><code>{`{{${k}}}`}</code> {v}</li>)}</ul>
            <p>The link, how long it works and the small print can&rsquo;t be changed here.</p>
          </div>
          {(problem || error) && <p role="alert" className="text-sm text-jh-red">{problem ?? error}</p>}
          {notice && <p role="status" className="text-sm text-rb-green-dark">{notice}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="btn-primary" disabled={!ready}>Publish</button>
            <button type="button" className="btn-secondary" disabled={!ready || !dirty} onClick={() => save("draft", value, "Draft saved. Only editors see it.")}>Save draft</button>
            <button type="button" className="btn-secondary" onClick={test} disabled={busy || !!problem || !saved.configured}>Send me a test</button>
            {dirty ? <button type="button" className="quiet" disabled={busy} onClick={() => edit(undefined)}>Discard changes</button>
              : state.draft ? <button type="button" className="quiet" disabled={busy} onClick={() => save("draft", null, "Draft discarded.")}>Discard draft</button>
              : state.edited && <button type="button" className="quiet" disabled={busy} onClick={() => save("publish", null, "The original is back.")}>Restore the original</button>}
          </div>
          <Past key={`${email}:${round}`}><History<EmailTemplate> call={call} id={`email.${email}`} show={(t) => (t ? t.subject : `${originalEmail(email).subject} (original)`)} onUse={(t) => edit(t ?? originalEmail(email))} /></Past>
        </form>
        <section aria-label="Preview" className="min-w-0 space-y-2">
          <p className="truncate text-sm text-jh-mute">Subject: <span className="text-jh-ink">{preview.subject}</span></p>
          <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="h-[760px] w-full rounded-lg border border-jh-line bg-white" />
        </section>
      </div>
    </div>
  );
}

/** Earlier versions, read only when opened. */
function Past({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="border-t border-jh-line pt-3">
      <button type="button" className="quiet" aria-expanded={shown} onClick={() => setShown(!shown)}>{shown ? "Hide history" : "History"}</button>
      {shown && <div className="mt-3">{children}</div>}
    </div>
  );
}
