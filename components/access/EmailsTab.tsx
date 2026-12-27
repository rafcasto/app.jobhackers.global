"use client";

import { useEffect, useMemo, useState } from "react";
import Segmented from "@/components/shell/Segmented";
import { DEFAULT_TEMPLATES, PLACEHOLDERS, STEPS, parseTemplate, renderEmail, sampleData, type EmailTemplate, type EmailTemplates, type StepKey } from "@/lib/access/inviteEmails";

type Call = <T,>(path: string, init?: RequestInit) => Promise<T>;
interface Loaded { templates: EmailTemplates; edited: StepKey[]; configured: boolean }
const PATH = "/api/admin/invite-emails";
const same = (a: EmailTemplate, b: EmailTemplate) => a.subject === b.subject && a.heading === b.heading && a.body === b.body && a.button === b.button;

export default function EmailsTab({ call }: { call: Call }) {
  const [saved, setSaved] = useState<Loaded | null>(null);
  // Edits are kept per email, so moving between them loses nothing.
  const [drafts, setDrafts] = useState<Partial<EmailTemplates>>({});
  const [step, setStep] = useState<StepKey>("welcome");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    call<Loaded>(PATH).then((r) => { if (live) setSaved(r); }).catch((e) => { if (live) setError(e instanceof Error ? e.message : "Couldn't load the emails."); });
    return () => { live = false; };
  }, [call]);

  const stored = saved?.templates[step] ?? DEFAULT_TEMPLATES[step];
  const draft = drafts[step] ?? stored;
  const dirty = !same(draft, stored);
  const problem = useMemo(() => { const p = parseTemplate(draft); return typeof p === "string" ? p : null; }, [draft]);
  const preview = useMemo(() => renderEmail(draft, sampleData(step, typeof window === "undefined" ? "" : window.location.origin, "alex@example.com")), [draft, step]);
  if (!saved) return error ? <p role="alert" className="text-sm text-jh-red">{error}</p> : <p className="text-jh-mute animate-pulse">Loading…</p>;

  const edit = (patch: Partial<EmailTemplate>) => { setNotice(null); setDrafts((d) => ({ ...d, [step]: { ...draft, ...patch } })); };
  async function act(run: () => Promise<string>) {
    setBusy(true); setError(null); setNotice(null);
    try { setNotice(await run()); } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); } finally { setBusy(false); }
  }
  const save = (template: EmailTemplate | null) => act(async () => {
    setSaved(await call<Loaded>(PATH, { method: "PUT", body: JSON.stringify({ step, template }) }));
    setDrafts((d) => ({ ...d, [step]: undefined }));
    return template ? "Saved. Every email sent from now on uses this." : "The original is back.";
  });
  const test = () => act(async () => `Test sent to ${(await call<{ to: string }>(PATH, { method: "POST", body: JSON.stringify({ step, template: draft }) })).to}.`);
  const day = STEPS.find((s) => s.key === step)!.day;

  return (
    <div className="space-y-6">
      {!saved.configured && <p role="alert" className="text-sm text-jh-red">Emails can&rsquo;t be sent yet: RESEND_API_KEY and RESEND_FROM are missing where this site runs.</p>}
      <div className="overflow-x-auto"><Segmented<StepKey> items={STEPS.map((s) => ({ key: s.key, label: s.label }))} value={step} onChange={(k) => { setStep(k); setError(null); setNotice(null); }} label="Email" /></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <form className="card space-y-4 self-start p-6" onSubmit={(e) => { e.preventDefault(); void save(draft); }}>
          <p className="text-sm text-jh-mute">{day === 0 ? "Sent as soon as you create the invitation." : `Sent ${day} days after the invitation, unless they have joined or the link no longer works.`}</p>
          <div><label className="label" htmlFor="em-subject">Subject</label><input id="em-subject" className="field h-11 py-0" value={draft.subject} onChange={(e) => edit({ subject: e.target.value })} /></div>
          <div><label className="label" htmlFor="em-heading">Heading</label><input id="em-heading" className="field h-11 py-0" value={draft.heading} onChange={(e) => edit({ heading: e.target.value })} /></div>
          <div><label className="label" htmlFor="em-body">Message</label><textarea id="em-body" rows={12} className="field" value={draft.body} onChange={(e) => edit({ body: e.target.value })} aria-describedby="em-help" /></div>
          <div><label className="label" htmlFor="em-button">Button</label><input id="em-button" className="field h-11 py-0" value={draft.button} onChange={(e) => edit({ button: e.target.value })} /></div>
          <div id="em-help" className="space-y-1 text-xs text-jh-mute">
            <p>Leave an empty line between paragraphs. Put **two stars** around words to make them bold. These fill themselves in:</p>
            <ul>{Object.entries(PLACEHOLDERS).map(([k, v]) => <li key={k}><code>{`{{${k}}}`}</code> {v}</li>)}</ul>
          </div>
          {(problem || error) && <p role="alert" className="text-sm text-jh-red">{problem ?? error}</p>}
          {notice && <p role="status" className="text-sm text-rb-green-dark">{notice}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="btn-primary" disabled={busy || !dirty || !!problem}>Save</button>
            <button type="button" className="btn-secondary" onClick={test} disabled={busy || !!problem || !saved.configured}>Send me a test</button>
            {dirty ? <button type="button" className="quiet" disabled={busy} onClick={() => setDrafts((d) => ({ ...d, [step]: undefined }))}>Discard changes</button>
              : saved.edited.includes(step) && <button type="button" className="quiet" disabled={busy} onClick={() => save(null)}>Restore the original</button>}
          </div>
        </form>
        <section aria-label="Preview" className="min-w-0 space-y-2">
          <p className="truncate text-sm text-jh-mute">Subject: <span className="text-jh-ink">{preview.subject}</span></p>
          <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="h-[760px] w-full rounded-lg border border-jh-line bg-white" />
        </section>
      </div>
    </div>
  );
}
