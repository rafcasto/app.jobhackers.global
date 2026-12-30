"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, PenLine } from "lucide-react";
import { APPLY_SINCE, versionAtLeast } from "@/lib/extension/contract";
import { startApply, useExtensionBridge } from "@/lib/extension/bridge";
import { handoffVendor } from "@/lib/apply/form";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { useText } from "@/components/text/TextProvider";
import { APPLY_TEXT } from "@/lib/text/apply";

// Find & Apply › Apply › Application kit › Fill & submit › "Fill the form for me": career-ops' apply, run by the browser extension
// in the member's own tab. This panel only names the role and opens the posting; the reading, the drafted answers and
// the fill happen in the extension's popup, on the form. One primary action per state, and the limit is said up front:
// nothing is submitted for them.
// Without `onClose` it is the step's own body (Fill & submit), so there is nothing to close back to.
export default function FillFormPanel({ app, onClose }: { app: Application; onClose?: () => void }) {
  const tx = useText(APPLY_TEXT);
  const ext = useExtensionBridge();
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = (app.url ?? "").trim();
  const vendor = url ? handoffVendor(url) : null;
  const checklist = appHref(app.id, "apply");

  async function open() {
    setBusy(true); setError(null);
    const r = await startApply({ applicationId: app.id, company: app.company, role: app.role, url });
    setBusy(false);
    if (r.ok) setOpened(true); else setError(r.error);
  }

  // What stands between the member and the button, most basic first. Each says the one thing to do about it.
  const blocker = !/^https?:\/\//i.test(url) ? { text: tx("apply.fill.this-role-has-no-posting-link"), action: <Link href={appHref(app.id)} className="fl-btn">{tx("apply.fill.add-the-link-on-the-role")}</Link> }
    : vendor ? { text: tx("apply.fill.forms-run-over-several-signed-in", { vendor }), action: <Link href={checklist} className="fl-btn-primary">{tx("apply.fill.open-the-apply-checklist")}</Link> }
    : !ext ? { text: tx("apply.fill.this-needs-the-jobhackers-browser-extension"), action: <Link href="/settings#s-ext" className="fl-btn-primary">{tx("apply.fill.get-the-extension")}</Link> }
    : !versionAtLeast(ext.version, APPLY_SINCE) ? { text: tx("apply.fill.your-extension-is-v-filling-forms", { version: ext.version, needed: APPLY_SINCE }), action: <Link href="/settings#s-ext" className="fl-btn-primary">{tx("apply.fill.update-the-extension")}</Link> }
    : !ext.signedIn ? { text: tx("apply.fill.the-extension-isnt-connected-to-your"), action: null }
    : null;

  return (
    <section className="card p-6" aria-labelledby="fill-form-title">
      <p className="fl-eyebrow">{app.company} · {app.role}</p>
      <h2 id="fill-form-title" className="mt-1 flex items-center gap-2 text-base font-semibold leading-tight md:text-base"><PenLine className="h-4 w-4 text-jh-mute" strokeWidth={1.5} aria-hidden />{" "}{tx("apply.fill.fill-the-form-for-me")}</h2>
      <p className="mt-2 max-w-prose text-sm text-jh-body">The extension reads the application form in your own browser tab, drafts an answer for each field from {app.tailoredCv ? tx("apply.fill.your-tailored-cv") : tx("apply.fill.your-cv")} and your profile, and types in the ones you approve. {app.cvPayload ? tx("apply.fill.it-attaches-this-roles-cv-pdf") : tx("apply.fill.build-the-cv-pdf-first-tailor")}</p>

      <ol className="mt-4 max-w-prose space-y-2 text-sm text-jh-body">
        {["The posting opens in a new tab. Get to the application form (press the site's Apply button if it has one).", "Click the JobHackers icon in the toolbar, then Read this form.", "Check the drafted answers, fill them in, then submit the form yourself."].map((step, i) => (
          <li key={step} className="flex gap-3"><span className="fl-num mt-0.5 shrink-0">{String(i + 1).padStart(2, "0")}</span><span>{step}</span></li>
        ))}
      </ol>

      <p className="mt-4 max-w-prose text-xs text-jh-mute">It never presses Submit, never ticks a consent box and never types a password. Visa, sponsorship, salary and demographic questions stay blank unless your profile states the answer or you typed it on an earlier form.{app.tailoredCv ? "" : ` ${tx("apply.fill.no-tailored-cv-on-this-role")}`}</p>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {blocker ? blocker.action : opened
          ? <Link href={checklist} className="fl-btn-primary">{tx("apply.fill.i-submitted-it")}</Link>
          : <button type="button" onClick={() => void open()} disabled={busy} className="fl-btn-primary">{busy ? tx("apply.fill.opening") : tx("apply.fill.open-the-form")}</button>}
        {opened && !blocker && <button type="button" onClick={() => void open()} disabled={busy} className="fl-btn">{tx("apply.fill.open-it-again")}</button>}
        {onClose && <button type="button" onClick={onClose} className="fl-link ml-auto">{tx("apply.fill.close")}</button>}
      </div>
      {blocker && <p className="mt-3 max-w-prose text-sm text-jh-body">{blocker.text}</p>}
      {opened && !blocker && <p role="status" className="mt-3 flex max-w-prose items-start gap-2 text-sm text-rb-green-dark"><Check className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />{" "}{tx("apply.fill.opened-in-a-new-tab-on")}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-jh-red">{error}</p>}
    </section>
  );
}
