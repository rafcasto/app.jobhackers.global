"use client";

import { useState } from "react";
import Link from "next/link";
import PageHeader from "@/components/shell/PageHeader";
import CompanyLogo from "@/components/shell/CompanyLogo";
import { ConfirmBand } from "@/components/tracker/Sheet";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { APPLY_MIN, BAND_LABEL, type ScoreBand } from "@/lib/pipeline/stages";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { evaluateSkipNote, markSkip } from "@/lib/pipeline/skip";
import { SCAN_PARAM, flowCrumb, flowPage, pickRows } from "@/lib/flow/steps";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import type { StoredScan } from "@/lib/extension/discoverMap";
import { evaluateCard } from "@/lib/flow/evaluate";
import { openAddJob } from "@/lib/shell/addJob";

const BAND_TONE: Record<ScoreBand, string> = { strong_apply: "fl-tone-green", apply: "fl-tone-green", maybe: "fl-tone-amber", skip: "fl-tone-red" };

// 01 Find jobs › Evaluate: roles with a full report and no kit draft yet (lib/flow/steps.ts), highest score first.
// Decide each: Start application → (opens kit step 1, Company research; the role moves to Apply once that draft is
// saved — no status write) or Skip (the application page's "Mark as Skip"). Nothing here runs a model.
export default function EvaluateView() {
  const p = usePipeline();
  const rows = pickRows(p.applications, flowPage("evaluate").picker!);
  // The Find jobs header, as on Triage: the kept scan's time. Scan now opens Triage, which runs its own scan.
  const { data: stored } = useLiveDoc<StoredScan>(p.uid ? paths.discoverLast(p.uid) : null);
  const scannedAt = stored?.result?.scannedAt;
  return (
    <div className="max-w-[960px]">
      <PageHeader eyebrow={flowCrumb("evaluate")} title="Evaluate" intro="Full reports. Decide for each role: apply or skip."
        actions={<>
          <button type="button" onClick={openAddJob} aria-haspopup="dialog" className="fl-btn">Add a job</button>
          <Link href={`/explore?${SCAN_PARAM}=1`} className="fl-btn-primary" title="Opens Triage and scans for new roles">{scannedAt ? "Scan again" : "Scan now"}</Link>
        </>} />
      <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-jh-mute">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${scannedAt ? "bg-rb-green-dark" : "bg-jh-mute-2"}`} aria-hidden />
        <span>{scannedAt ? `Last scan ${new Date(scannedAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : "Not scanned yet"}</span>
        <span aria-hidden>·</span>
        <Link href="/profile/target-companies?section=schedule" className="fl-link p-0">Companies &amp; schedule →</Link>
      </p>
      {p.loading ? <p className="mt-6 animate-pulse text-sm text-jh-mute">Loading…</p> : rows.length === 0 ? (
        <div className="fl-empty mt-6">
          <p className="font-display text-sm font-semibold text-jh-ink">Nothing to decide</p>
          <p className="mt-1 text-xs">Evaluate a role from <Link href="/explore" className="underline underline-offset-2 hover:text-jh-ink">Triage</Link> and it lands here.</p>
        </div>
      ) : (
        <ol className="mt-6 space-y-3" aria-label="Evaluated roles">
          {rows.map((a) => <li key={a.id}><Card app={a} uid={p.uid} today={p.today} /></li>)}
        </ol>
      )}
      <p className="fl-foot">Skip here = skip after the full read. Start application → moves the role to the Application kit (Company research runs first). Status stays Evaluated until you submit.</p>
    </div>
  );
}

function Card({ app, uid, today }: { app: Application; uid: string | null | undefined; today: string }) {
  const c = evaluateCard(app);
  const [skipping, setSkipping] = useState(false);
  const [busy, setBusy] = useState(false);
  async function skip() {
    if (!uid) return;
    setBusy(true);
    try { await markSkip(uid, app, today, evaluateSkipNote(app.score)); } finally { setBusy(false); setSkipping(false); }
  }
  const start = `/apply?id=${encodeURIComponent(app.id)}&step=outreach&run=research`;
  return (
    <article className="card p-4" aria-label={`${app.company}, ${app.role}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <CompanyLogo name={app.company} size={40} className="self-start sm:self-center" />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold leading-tight md:text-base">{app.company} · {app.role}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-jh-mute">
            {c.pitch && <span className="fl-ptag">Pitch</span>}
            {c.pitch && <span>conviction</span>}
            <span><span className="font-mono text-sm font-semibold tabular-nums text-jh-ink">{c.score !== null ? c.score.toFixed(1) : "—"}</span>/5</span>
            {c.band && <span className={`fl-band ${BAND_TONE[c.band]}`}>{BAND_LABEL[c.band]}</span>}
            <Link href={appHref(app.id, "evaluation")} className="fl-link py-0">Full report →</Link>
          </p>
          {c.score !== null && (
            <div className="relative mt-2 h-1.5 max-w-[260px] rounded-pill bg-jh-mist" role="img" title={`Apply line ${APPLY_MIN.toFixed(1)}`} aria-label={`Score ${c.score.toFixed(1)} of 5; apply line ${APPLY_MIN.toFixed(1)}`}>
              <span className="absolute inset-y-0 left-0 rounded-pill bg-jh-ink" style={{ width: `${(c.score / 5) * 100}%` }} />
              <span className="absolute -bottom-1 -top-1 w-0.5 bg-jh-red" style={{ left: `${(APPLY_MIN / 5) * 100}%` }} aria-hidden />
            </div>
          )}
          {c.facts.length > 0 && <p className="mt-2 text-xs text-jh-mute">{c.facts.join(" · ")}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setSkipping(true)} disabled={busy || !uid} className="fl-link">Skip</button>
            <Link href={start} className={c.aboveLine ? "fl-btn-primary" : "fl-btn"}>Start application →</Link>
          </div>
          <span className="text-xs text-jh-mute">{c.aboveLine ? "Above" : "Under"} your {APPLY_MIN.toFixed(1)} apply line</span>
        </div>
      </div>

      {skipping && <div className="mt-3"><ConfirmBand text={`Mark ${app.company} as Skip? You can change the status later.`} confirmLabel="Mark as Skip" cancelLabel="Keep it" onConfirm={skip} onCancel={() => setSkipping(false)} busy={busy} /></div>}

      {c.pros.length + c.cons.length > 0 ? (
        <div className="mt-3 grid gap-4 text-xs sm:grid-cols-2">
          <div>
            <p className="fl-eyebrow mb-0.5 !text-rb-green-dark">For · strengths</p>
            {c.pros.length ? <ul className="list-disc pl-4 text-jh-body">{c.pros.map((t) => <li key={t}>{t}</li>)}</ul> : <p className="text-jh-mute">None listed in the report.</p>}
          </div>
          <div>
            <p className="fl-eyebrow mb-0.5 !text-jh-red-deep">Against · blockers &amp; gaps</p>
            {c.cons.length ? <ul className="list-disc pl-4 text-jh-body">{c.cons.map((t) => <li key={t.text}>{t.blocker && <span className="text-jh-red-deep">blocker: </span>}{t.text}</li>)}</ul> : <p className="text-jh-mute">None listed in the report.</p>}
          </div>
        </div>
      ) : null}
    </article>
  );
}
