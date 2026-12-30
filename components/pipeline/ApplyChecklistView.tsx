"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Copy, ExternalLink } from "lucide-react";
import { createDoc, paths, patchDoc, useLiveDoc } from "@/lib/firestore/db";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { appHref } from "@/lib/pipeline/routes";
import type { Workbook } from "@/lib/pipeline/types";
import { renderCvHtml, type CvPayload } from "@/lib/pdf/cvHtml";
import { applyEdits, buildStudioDoc, editsFor, parseBaseCv, sourceHash, type StudioEdits } from "@/lib/pipeline/cvStudio";
import { PORTAL_TIPS, pasteCopyFields } from "@/lib/pipeline/careerops/web/apply-checklist.mjs";
import { STATE_LABEL } from "@/lib/pipeline/stages";
import { EmptyState } from "./shared";
import { useText } from "@/components/text/TextProvider";
import { RECORDS_TEXT } from "@/lib/text/records";

type CopyItem = { label: string; text: string };

// career-ops' web apply checklist (components/apply-checklist.tsx, lib/apply-checklist.mjs — PORTAL_TIPS, cvCopyFields
// and pasteCopyFields vendored verbatim): the posting, the CV PDF and cover letter, the form answers, the work history
// and education as plain blocks to paste (from the tailored CV as it will print, else cv.md), the portal tips, and
// Mark applied once you submit. Nothing is submitted for you.
export default function ApplyChecklistView({ id }: { id: string }) {
  const tx = useText(RECORDS_TEXT);
  const p = usePipeline();
  const app = p.applications.find((a) => a.id === id) ?? null;
  const { data: workbook } = useLiveDoc<Workbook>(p.uid ? paths.workbook(p.uid) : null);
  const [marking, setMarking] = useState(false);

  if (p.loading) return <p className="text-jh-mute animate-pulse">{tx("records.checklist.loading-the-checklist")}</p>;
  if (!app) return <div className="card p-6"><EmptyState title={tx("records.checklist.this-application-isnt-on-your-tracker")} body={tx("records.checklist.it-may-have-been-deleted-or")} action={<Link href="/pipeline" className="btn-secondary btn-sm">{tx("records.checklist.back-to-pipeline")}</Link>} /></div>;

  const master = workbook?.["master-cv"]?.cv?.trim() || null;
  const tailoredHtml = tailoredHtmlOf(app.cvPayload, app.cvStudioEdits ?? null, master ?? "", app.cvPdfFormat ?? "a4");
  const fields = pasteCopyFields(tailoredHtml, master) as { work: CopyItem[]; education: string; workEmpty: string; educationEmpty: string };
  const applied = app.state === "applied" || !!app.appliedAt;

  async function markApplied() {
    if (!p.uid || !app || app.state === "applied") return;
    setMarking(true);
    try {
      await createDoc(paths.statusEvents(p.uid), { applicationId: app.id, from: app.state, to: "applied", at: p.today, source: "web", note: "Marked applied from the apply checklist" });
      await patchDoc(paths.application(p.uid, app.id), { state: "applied", stateAt: p.today, appliedAt: app.appliedAt ?? p.today });
    } finally { setMarking(false); }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <Link href={appHref(app.id)} className="quiet inline-flex items-center gap-1.5 text-sm"><ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}{tx("records.checklist.back-to-the-application")}</Link>
      <header>
        <p className="section-label">{tx("records.checklist.apply-checklist")}</p>
        <h1 className="mt-2 text-3xl">{app.company}</h1>
        {app.role && <p className="mt-1 text-jh-mute">{app.role}</p>}
      </header>

      <Section title={tx("records.checklist.after-you-submit")}>
        <div className="flex flex-wrap items-center gap-3">
          {app.state === "applied"
            ? <span className="flex items-center gap-1 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> Applied {app.appliedAt ?? ""}</span>
            : <button type="button" onClick={markApplied} disabled={marking} className="btn-primary btn-sm">{marking ? tx("records.checklist.marking") : tx("records.checklist.mark-applied")}</button>}
          {!applied && <span className="text-sm text-jh-mute">{tx("records.checklist.now", { state: STATE_LABEL[app.state] })}</span>}
        </div>
        <p className="mt-2 text-xs text-jh-mute">{tx("records.checklist.marking-an-application-applied-starts-its")}</p>
      </Section>

      <Section title={tx("records.checklist.posting")}>
        {app.url ? (
          <div className="flex flex-wrap items-center gap-2">
            <a href={app.url} target="_blank" rel="noreferrer" className="btn-secondary btn-sm">{tx("records.checklist.open")}{" "}<ExternalLink className="h-3.5 w-3.5" aria-hidden /></a>
            <CopyButton text={app.url} label={tx("records.checklist.copy-url")} />
            <span className="min-w-0 break-all font-mono text-xs text-jh-mute">{app.url}</span>
          </div>
        ) : <Empty>{tx("records.checklist.no-posting-url-on-this-application")}</Empty>}
      </Section>

      <Section title={tx("records.checklist.resume-and-cover-letter")}>
        <div className="space-y-2 text-sm">
          <p>{app.cvPayload ? <><span className="font-semibold text-jh-ink">{tx("records.checklist.resume")}</span> <Link href={appHref(app.id, "kit", "cv-pdf")} className="link">{tx("records.checklist.download-the-cv-pdf")}</Link>{app.cvPdfAt ? <span className="text-jh-mute">{" "}{tx("records.checklist.last-downloaded", { date: app.cvPdfAt })}</span> : null}</> : <span className="text-jh-mute">{tx("records.checklist.no-tailored-cv-pdf-yet")}{" "}<Link href={appHref(app.id, "kit", "cv-pdf")} className="link">{tx("records.checklist.build-it")}</Link>.</span>}</p>
          {app.coverLetter?.trim() ? <CopyField item={{ label: tx("records.checklist.cover-letter"), text: app.coverLetter.trim() }} /> : <p className="text-jh-mute">{tx("records.checklist.no-cover-letter-yet")}{" "}<Link href={appHref(app.id, "kit", "cover-letter")} className="link">{tx("records.checklist.draft-one")}</Link>.</p>}
        </div>
      </Section>

      <Section title={tx("records.checklist.application-answers")}>
        {app.answers?.trim() ? <CopyField item={{ label: tx("records.checklist.form-answers"), text: app.answers.trim() }} /> : <Empty>{tx("records.checklist.no-saved-application-answers")}{" "}<Link href={appHref(app.id, "kit", "answers")} className="link">{tx("records.checklist.draft-them")}</Link>.</Empty>}
      </Section>

      <Section title={tx("records.checklist.work-history")}>
        {fields.work.length ? <div className="grid gap-3">{fields.work.map((w) => <CopyField key={`${w.label}:${w.text}`} item={w} />)}</div> : <Empty>{master === null ? tx("records.checklist.no-cv-in-your-profile-yet") : fields.workEmpty}</Empty>}
      </Section>

      <Section title={tx("records.checklist.education")}>
        {fields.education ? <CopyField item={{ label: tx("records.checklist.education"), text: fields.education }} /> : <Empty>{master === null ? tx("records.checklist.no-cv-in-your-profile-yet") : fields.educationEmpty}</Empty>}
      </Section>

      <Section title={tx("records.checklist.portal-tips")}>
        <table className="w-full text-sm">
          <caption className="sr-only">{tx("records.checklist.portal-tips")}</caption>
          <thead><tr className="text-left text-xs uppercase tracking-wide text-jh-mute"><th className="py-2 pr-4 font-medium">{tx("records.checklist.portal")}</th><th className="py-2 font-medium">{tx("records.checklist.tip")}</th></tr></thead>
          <tbody>{(PORTAL_TIPS as { portal: string; tip: string }[]).map((t) => <tr key={t.portal} className="border-t border-jh-line"><td className="py-2 pr-4 align-top font-semibold">{t.portal}</td><td className="py-2 text-jh-mute">{t.tip}</td></tr>)}</tbody>
        </table>
      </Section>
    </div>
  );
}

/** The tailored CV as it will print (the payload with the CV Studio's edits), rendered — what pasteCopyFields reads first. */
function tailoredHtmlOf(payloadText: string | undefined, saved: StudioEdits | null, masterCv: string, format: "a4" | "letter"): string | null {
  if (!payloadText) return null;
  try {
    const payload = JSON.parse(payloadText) as CvPayload;
    const hash = sourceHash(payloadText);
    const doc = buildStudioDoc(payload, parseBaseCv(masterCv), hash);
    return renderCvHtml(applyEdits(payload, doc, editsFor(saved, hash)), { format }).html;
  } catch { return null; }
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="space-y-3"><h2 className="section-label">{title}</h2>{children}</section>;
}
function Empty({ children }: { children: ReactNode }) { return <p className="text-sm text-jh-mute">{children}</p>; }

function CopyButton({ text, label }: { text: string; label: string }) {
  const tx = useText(RECORDS_TEXT);
  const [done, setDone] = useState(false);
  return <button type="button" className="btn-secondary btn-sm" onClick={() => { void navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}>{done ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />} {done ? tx("records.checklist.copied") : label}</button>;
}
function CopyField({ item }: { item: CopyItem }) {
  const tx = useText(RECORDS_TEXT);
  return (
    <div className="card p-3">
      <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-jh-ink">{item.label}</p><CopyButton text={item.text} label={tx("records.checklist.copy")} /></div>
      <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-words font-body text-sm text-jh-body">{item.text}</pre>
    </div>
  );
}
