"use client";

import { useState } from "react";
import Link from "next/link";
import PageHeader from "@/components/shell/PageHeader";
import CompanyLogo from "@/components/shell/CompanyLogo";
import { ConfirmBand } from "@/components/tracker/Sheet";
import { EmptyState } from "@/components/pipeline/shared";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { APPLY_MIN, BAND_LABEL } from "@/lib/pipeline/stages";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { evaluateSkipNote, markSkip } from "@/lib/pipeline/skip";
import { flowPage, pickRows } from "@/lib/flow/steps";
import { evaluateCard } from "@/lib/flow/evaluate";

// 01 Find jobs › Evaluate: roles with a full report and no kit draft yet (lib/flow/steps.ts), highest score first.
// Decide each: Start application → (opens kit step 1, Company research; the role moves to Apply once that draft is
// saved — no status write) or Skip (the application page's "Mark as Skip"). Nothing here runs a model.
export default function EvaluateView() {
  const p = usePipeline();
  const rows = pickRows(p.applications, flowPage("evaluate").picker!);
  // One red button per screen: the top-scoring role at or above the apply line (rows are highest score first).
  const lead = rows.find((a) => typeof a.score === "number" && a.score >= APPLY_MIN)?.id;
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Find jobs" title="Evaluate" intro="Full reports. Decide for each role: apply or skip." />
      {p.loading ? <p className="text-jh-mute animate-pulse">Loading…</p> : rows.length === 0 ? (
        <div className="card p-6"><EmptyState title="Nothing to decide." body="Evaluate a role from Triage." action={<Link href="/explore" className="btn-secondary btn-sm">Go to Triage</Link>} /></div>
      ) : (
        <ol className="space-y-4" aria-label="Evaluated roles">
          {rows.map((a) => <li key={a.id}><Card app={a} uid={p.uid} today={p.today} primary={a.id === lead} /></li>)}
        </ol>
      )}
    </div>
  );
}

function Card({ app, uid, today, primary }: { app: Application; uid: string | null | undefined; today: string; primary: boolean }) {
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
    <article className="card space-y-4 p-5" aria-label={`${app.company}, ${app.role}`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <CompanyLogo name={app.company} size={32} />
          <div className="min-w-0">
            <h2 className="text-lg leading-tight">{app.company} · {app.role}</h2>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm text-jh-mute">
              {c.pitch && <span className="pill-neutral">Pitch</span>}
              {c.pitch && <span>conviction</span>}
              <span><span className={`font-mono tabular-nums ${c.aboveLine ? "font-semibold text-jh-ink" : ""}`}>{c.score !== null ? c.score.toFixed(1) : "—"}</span>/5</span>
              {c.band && <span>{BAND_LABEL[c.band]}</span>}
              <Link href={appHref(app.id, "evaluation")} className="quiet">Full report →</Link>
            </p>
            {c.score !== null && (
              <div className="relative mt-2 h-1.5 w-56 max-w-full rounded-pill bg-jh-mist" role="img" aria-label={`Score ${c.score.toFixed(1)} of 5; apply line ${APPLY_MIN.toFixed(1)}`}>
                <span className={`absolute inset-y-0 left-0 rounded-pill ${c.aboveLine ? "bg-jh-ink" : "bg-jh-mute-2"}`} style={{ width: `${(c.score / 5) * 100}%` }} />
                <span className="absolute -top-1 h-3.5 w-px bg-jh-red" style={{ left: `${(APPLY_MIN / 5) * 100}%` }} aria-hidden />
              </div>
            )}
            {c.facts.length > 0 && <p className="mt-2 text-sm text-jh-mute">{c.facts.join(" · ")}</p>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSkipping(true)} disabled={busy || !uid} className="quiet">Skip</button>
            <Link href={start} className={`${primary ? "btn-primary" : "btn-secondary"} btn-sm`}>Start application →</Link>
          </div>
          <span className="text-xs text-jh-mute">{c.aboveLine ? "Above" : "Under"} your {APPLY_MIN.toFixed(1)} apply line</span>
        </div>
      </div>

      {skipping && <ConfirmBand text={`Mark ${app.company} as Skip? You can change the status later.`} confirmLabel="Mark as Skip" cancelLabel="Keep it" onConfirm={skip} onCancel={() => setSkipping(false)} busy={busy} />}

      {c.pros.length + c.cons.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="section-label">For · strengths</p>
            {c.pros.length ? <ul className="mt-2 max-w-prose list-disc space-y-1 pl-5 text-sm text-jh-body">{c.pros.map((t) => <li key={t}>{t}</li>)}</ul> : <p className="mt-2 text-sm text-jh-mute">None listed in the report.</p>}
          </div>
          <div>
            <p className="section-label">Against · blockers &amp; gaps</p>
            {c.cons.length ? <ul className="mt-2 max-w-prose list-disc space-y-1 pl-5 text-sm text-jh-body">{c.cons.map((t) => <li key={t.text}>{t.blocker && <span className="text-jh-red">blocker: </span>}{t.text}</li>)}</ul> : <p className="mt-2 text-sm text-jh-mute">None listed in the report.</p>}
          </div>
        </div>
      ) : null}
    </article>
  );
}
