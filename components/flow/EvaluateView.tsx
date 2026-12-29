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
import { flowCrumb, flowPage, pickRows } from "@/lib/flow/steps";
import { evaluateCard } from "@/lib/flow/evaluate";
import { useText } from "@/components/text/TextProvider";
import { JOBS_TEXT } from "@/lib/text/jobs";

const BAND_TONE: Record<ScoreBand, string> = { strong_apply: "fl-tone-green", apply: "fl-tone-green", maybe: "fl-tone-amber", skip: "fl-tone-red" };

// Find & Apply › Find jobs › Evaluate: roles with a full report and no kit draft yet (lib/flow/steps.ts), highest score first.
// Decide each: Start application → (opens kit step 1, Company research; the role moves to Apply once that draft is
// saved — no status write) or Skip (the application page's "Mark as Skip"). Nothing here runs a model. The page is
// only the decisions: scanning and Add a job live on Triage and in the sidebar.
export default function EvaluateView() {
  const tx = useText(JOBS_TEXT);
  const p = usePipeline();
  const rows = pickRows(p.applications, flowPage("evaluate").picker!);
  return (
    <div className="max-w-[960px]">
      <PageHeader eyebrow={flowCrumb("evaluate")} title={tx("jobs.evaluate.evaluate")} intro={tx("jobs.evaluate.full-reports-decide-for-each-role")} />
      {p.loading ? <p className="mt-6 animate-pulse text-sm text-jh-mute">{tx("jobs.evaluate.loading")}</p> : rows.length === 0 ? (
        <div className="fl-empty mt-6">
          <p className="font-display text-sm font-semibold text-jh-ink">{tx("jobs.evaluate.nothing-to-decide")}</p>
          <p className="mt-1 text-xs">{tx("jobs.evaluate.evaluate-a-role-from")}{" "}<Link href="/explore" className="underline underline-offset-2 hover:text-jh-ink">{tx("jobs.evaluate.triage")}</Link>{" "}{tx("jobs.evaluate.and-it-lands-here")}</p>
        </div>
      ) : (
        <ol className="mt-6 space-y-3" aria-label="Evaluated roles">
          {rows.map((a) => <li key={a.id}><Card app={a} uid={p.uid} today={p.today} /></li>)}
        </ol>
      )}
      <p className="fl-foot">{tx("jobs.evaluate.skip-here-skip-after-the-full")}</p>
    </div>
  );
}

function Card({ app, uid, today }: { app: Application; uid: string | null | undefined; today: string }) {
  const tx = useText(JOBS_TEXT);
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
            {c.pitch && <span className="fl-ptag">{tx("jobs.evaluate.pitch")}</span>}
            {c.pitch && <span>{tx("jobs.evaluate.conviction")}</span>}
            <span><span className="font-mono text-sm font-semibold tabular-nums text-jh-ink">{c.score !== null ? c.score.toFixed(1) : "—"}</span>/5</span>
            {c.band && <span className={`fl-band ${BAND_TONE[c.band]}`}>{BAND_LABEL[c.band]}</span>}
            <Link href={appHref(app.id, "evaluation")} className="fl-link py-0">{tx("jobs.evaluate.full-report")}</Link>
          </p>
          {c.score !== null && (
            <div className="relative mt-2 h-1.5 max-w-[260px] rounded-pill bg-jh-mist" role="img" title={tx("jobs.evaluate.apply-line", { score: APPLY_MIN.toFixed(1) })} aria-label={`Score ${c.score.toFixed(1)} of 5; apply line ${APPLY_MIN.toFixed(1)}`}>
              <span className="absolute inset-y-0 left-0 rounded-pill bg-jh-ink" style={{ width: `${(c.score / 5) * 100}%` }} />
              <span className="absolute -bottom-1 -top-1 w-0.5 bg-jh-red" style={{ left: `${(APPLY_MIN / 5) * 100}%` }} aria-hidden />
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setSkipping(true)} disabled={busy || !uid} className="fl-link">{tx("jobs.evaluate.skip")}</button>
            <Link href={start} className={c.aboveLine ? "fl-btn-primary" : "fl-btn"}>{tx("jobs.evaluate.start-application")}</Link>
          </div>
          <span className="text-xs text-jh-mute">{c.aboveLine ? "Above" : "Under"}{" "}{tx("jobs.evaluate.your-apply-line", { score: APPLY_MIN.toFixed(1) })}</span>
        </div>
      </div>

      {skipping && <div className="mt-3"><ConfirmBand text={tx("jobs.evaluate.mark-as-skip-you-can-change", { company: app.company })} confirmLabel={tx("jobs.evaluate.mark-as-skip")} cancelLabel={tx("jobs.evaluate.keep-it")} onConfirm={skip} onCancel={() => setSkipping(false)} busy={busy} /></div>}

      {c.pros.length + c.cons.length > 0 ? (
        <div className="mt-3 grid gap-4 text-xs sm:grid-cols-2">
          <div>
            <p className="fl-eyebrow mb-0.5 !text-rb-green-dark">{tx("jobs.evaluate.for-strengths")}</p>
            {c.pros.length ? <ul className="list-disc pl-4 text-jh-body">{c.pros.map((t) => <li key={t}>{t}</li>)}</ul> : <p className="text-jh-mute">{tx("jobs.evaluate.none-listed-in-the-report")}</p>}
          </div>
          <div>
            <p className="fl-eyebrow mb-0.5 !text-jh-red-deep">{tx("jobs.evaluate.against-blockers-gaps")}</p>
            {c.cons.length ? <ul className="list-disc pl-4 text-jh-body">{c.cons.map((t) => <li key={t.text}>{t.blocker && <span className="text-jh-red-deep">{tx("jobs.evaluate.blocker")}{" "}</span>}{t.text}</li>)}</ul> : <p className="text-jh-mute">{tx("jobs.evaluate.none-listed-in-the-report")}</p>}
          </div>
        </div>
      ) : null}
    </article>
  );
}
