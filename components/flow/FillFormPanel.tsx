"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, PenLine } from "lucide-react";
import { APPLY_SINCE, versionAtLeast } from "@/lib/extension/contract";
import { startApply, useExtensionBridge } from "@/lib/extension/bridge";
import { handoffVendor } from "@/lib/apply/form";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";

// 02 Find & Apply › Apply › Application kit › Fill & submit › "Fill the form for me": career-ops' apply, run by the browser extension
// in the member's own tab. This panel only names the role and opens the posting; the reading, the drafted answers and
// the fill happen in the extension's popup, on the form. One primary action per state, and the limit is said up front:
// nothing is submitted for them.
// Without `onClose` it is the step's own body (Fill & submit), so there is nothing to close back to.
export default function FillFormPanel({ app, onClose }: { app: Application; onClose?: () => void }) {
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
  const blocker = !/^https?:\/\//i.test(url) ? { text: "This role has no posting link, so there is no form to open.", action: <Link href={appHref(app.id)} className="fl-btn">Add the link on the role</Link> }
    : vendor ? { text: `${vendor} forms run over several signed-in pages and are filled by hand.`, action: <Link href={checklist} className="fl-btn-primary">Open the Apply checklist</Link> }
    : !ext ? { text: "This needs the JobHackers browser extension, in this browser.", action: <Link href="/settings#s-ext" className="fl-btn-primary">Get the extension</Link> }
    : !versionAtLeast(ext.version, APPLY_SINCE) ? { text: `Your extension is v${ext.version}. Filling forms needs v${APPLY_SINCE} or newer.`, action: <Link href="/settings#s-ext" className="fl-btn-primary">Update the extension</Link> }
    : !ext.signedIn ? { text: "The extension isn't connected to your account. Click its icon in the toolbar, then Connect.", action: null }
    : null;

  return (
    <section className="card p-6" aria-labelledby="fill-form-title">
      <p className="fl-eyebrow">{app.company} · {app.role}</p>
      <h2 id="fill-form-title" className="mt-1 flex items-center gap-2 text-base font-semibold leading-tight md:text-base"><PenLine className="h-4 w-4 text-jh-mute" strokeWidth={1.5} aria-hidden /> Fill the form for me</h2>
      <p className="mt-2 max-w-prose text-sm text-jh-body">The extension reads the application form in your own browser tab, drafts an answer for each field from {app.tailoredCv ? "your tailored CV" : "your CV"} and your profile, and types in the ones you approve. {app.cvPayload ? "It attaches this role's CV PDF to the résumé field." : "Build the CV PDF first (Tailor CV) and it attaches that to the résumé field too."}</p>

      <ol className="mt-4 max-w-prose space-y-2 text-sm text-jh-body">
        {["The posting opens in a new tab. Get to the application form (press the site's Apply button if it has one).", "Click the JobHackers icon in the toolbar, then Read this form.", "Check the drafted answers, fill them in, then submit the form yourself."].map((step, i) => (
          <li key={step} className="flex gap-3"><span className="fl-num mt-0.5 shrink-0">{String(i + 1).padStart(2, "0")}</span><span>{step}</span></li>
        ))}
      </ol>

      <p className="mt-4 max-w-prose text-xs text-jh-mute">It never presses Submit, never ticks a consent box and never types a password. Visa, sponsorship, salary and demographic questions stay blank unless your profile states the answer or you typed it on an earlier form.{app.tailoredCv ? "" : " No tailored CV on this role yet: answers come from your main CV."}</p>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {blocker ? blocker.action : opened
          ? <Link href={checklist} className="fl-btn-primary">I submitted it →</Link>
          : <button type="button" onClick={() => void open()} disabled={busy} className="fl-btn-primary">{busy ? "Opening…" : "Open the form"}</button>}
        {opened && !blocker && <button type="button" onClick={() => void open()} disabled={busy} className="fl-btn">Open it again</button>}
        {onClose && <button type="button" onClick={onClose} className="fl-link ml-auto">Close</button>}
      </div>
      {blocker && <p className="mt-3 max-w-prose text-sm text-jh-body">{blocker.text}</p>}
      {opened && !blocker && <p role="status" className="mt-3 flex max-w-prose items-start gap-2 text-sm text-rb-green-dark"><Check className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden /> Opened in a new tab. On the form, click the JobHackers icon. Come back here once you have submitted it.</p>}
      {error && <p role="alert" className="mt-3 text-sm text-jh-red">{error}</p>}
    </section>
  );
}
