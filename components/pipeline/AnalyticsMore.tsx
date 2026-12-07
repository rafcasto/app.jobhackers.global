"use client";

import { useMemo } from "react";
import type { Application, StatusEvent } from "@/lib/pipeline/types";
import { MIN_VENDOR_N, bestDecidedSegment, formatMoney, sankey, scoreThreshold, segments, statsMetrics, vendorRates, worstDecidedSegment } from "@/lib/pipeline/analytics";
import { Mono, SectionHeading } from "./shared";

// career-ops' web Analytics, the parts the app lacked: the pipeline Sankey, role mix, fit quality, seniority, work mode,
// location, compensation, and Insights (analyze-patterns.mjs). Upstream's modules compute it; this only draws it.

const NODE_TONE: Record<string, string> = { success: "fill-rb-green-dark", danger: "fill-jh-red", info: "fill-jh-ink", warn: "fill-jh-mute", muted: "fill-jh-line", neutral: "fill-jh-ink" };
const LINK_TONE: Record<string, string> = { success: "fill-rb-green-dark/25", danger: "fill-jh-red/25", info: "fill-jh-ink/20", warn: "fill-jh-mute/25", muted: "fill-jh-line/50", neutral: "fill-jh-ink/20" };
const SANKEY_LABEL: Record<string, string> = {
  tracked: "Tracked", evaluated: "Still evaluated", speculative: "Speculative pitch", other: "Other status", discardedEarly: "Discarded (no application recorded)",
  submitted: "Submitted", waiting: "Waiting", engaged: "Company engaged", rejectedApply: "Rejected (no interview)", screening: "Screening",
  rejectedInterview: "Rejected after interview", discardedInterview: "Discarded after interview",
};
type Node = { id: string; label: string; value: number; x: number; y: number; width: number; height: number; rank: number; tone: string };
type Link = { source: string; target: string; value: number; d: string };

function Bars({ rows, note }: { rows: { label: string; count: number; pct: number; extra?: string }[]; note?: string }) {
  if (rows.length === 0) return <p className="text-sm text-jh-mute">{note ?? "Not enough signal yet."}</p>;
  return (
    <ol className="rows">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-4 py-2 sm:grid-cols-[14rem_minmax(0,1fr)_7rem]">
          <span className="min-w-0 truncate text-sm text-jh-ink sm:order-1">{r.label}</span>
          <span className="col-span-2 h-2 w-full overflow-hidden rounded-pill bg-jh-mist sm:order-2 sm:col-span-1" aria-hidden><span className="block h-full rounded-pill bg-jh-ink" style={{ width: `${Math.round(r.pct)}%` }} /></span>
          <Mono className="text-right sm:order-3">{r.count} · {Math.round(r.pct)} %{r.extra ? ` · ${r.extra}` : ""}</Mono>
        </li>
      ))}
    </ol>
  );
}

export default function AnalyticsMore({ applications, events }: { applications: Application[]; events: StatusEvent[] }) {
  const { metrics, insights } = useMemo(() => statsMetrics(applications), [applications]);
  const flow = useMemo(() => sankey(applications, events), [applications, events]);
  const segs = useMemo(() => segments(applications), [applications]);
  const best = bestDecidedSegment(segs), worst = worstDecidedSegment(segs);
  const threshold = useMemo(() => scoreThreshold(applications), [applications]);
  const vendors = useMemo(() => vendorRates(applications), [applications]);
  const decided = segs.reduce((n, s) => n + s.decided, 0);
  const nodes = flow.layout.nodes as Node[], links = flow.layout.links as Link[];
  const ranks = nodes.map((n) => n.rank), firstRank = Math.min(...ranks), lastRank = Math.max(...ranks);
  const labelOf = (id: string, raw: string) => SANKEY_LABEL[id] ?? raw;

  return (
    <>
      {/* ---- Pipeline Sankey ---- */}
      <section aria-label="Pipeline Sankey" className="space-y-3">
        <SectionHeading>Pipeline — where every tracked role went</SectionHeading>
        {nodes.length === 0 ? <p className="text-sm text-jh-mute">No tracked applications yet.</p> : (
          <div className="card overflow-x-auto p-3">
            <svg viewBox={`0 0 ${flow.layout.width} ${flow.layout.height}`} className="h-auto w-full min-w-[40rem]" role="img" aria-label="Application pipeline Sankey">
              {links.map((l) => <g key={`${l.source}-${l.target}`}><title>{`${l.value} roles: ${labelOf(l.source, l.source)} → ${labelOf(l.target, l.target)}`}</title><path d={l.d} className={LINK_TONE[nodes.find((n) => n.id === l.target)?.tone ?? "neutral"] ?? LINK_TONE.neutral} /></g>)}
              {nodes.map((n) => {
                const right = n.rank === lastRank || (n.rank !== firstRank && !(n.rank === 1 && n.height < 28));
                return (
                  <g key={n.id}>
                    <title>{`${labelOf(n.id, n.label)}: ${n.value}`}</title>
                    <rect x={n.x} y={n.y} width={n.width} height={Math.max(n.height, 2)} rx={3} className={NODE_TONE[n.tone] ?? NODE_TONE.neutral} />
                    <text x={right ? n.x + n.width + 10 : n.x - 10} y={n.y + n.height / 2} textAnchor={right ? "start" : "end"} dominantBaseline="middle" className="fill-jh-ink text-[11px] font-medium" stroke="white" strokeWidth={4} paintOrder="stroke">{labelOf(n.id, n.label)}<tspan className="fill-jh-mute font-normal">{`  ${n.value}`}</tspan></text>
                  </g>
                );
              })}
            </svg>
            <table className="sr-only"><caption>Pipeline Sankey flows</caption><thead><tr><th>From</th><th>To</th><th>Roles</th></tr></thead><tbody>{links.map((l) => <tr key={`${l.source}-${l.target}`}><td>{labelOf(l.source, l.source)}</td><td>{labelOf(l.target, l.target)}</td><td>{l.value}</td></tr>)}</tbody></table>
          </div>
        )}
      </section>

      {/* ---- Search intelligence ---- */}
      <section aria-label="Role mix" className="space-y-3">
        <SectionHeading>Role mix — canonical role families, ranked by volume and annotated with fit</SectionHeading>
        <Bars rows={metrics.archetypes.map((a: { label: string; count: number; pct: number; avgScore: number }) => ({ ...a, extra: a.avgScore ? `${a.avgScore.toFixed(1)}/5` : undefined }))} note="Reports with an archetype will populate this view." />
      </section>
      <section aria-label="Fit quality" className="space-y-3">
        <SectionHeading count={metrics.qualityTiers.length ? `${Math.round(metrics.qualityBarPct)} % at 4.0 or more` : undefined}>Fit quality — scored roles grouped by the evaluation threshold</SectionHeading>
        <Bars rows={metrics.qualityTiers} note="Only scored evaluations are included — none yet." />
      </section>
      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-label="Seniority" className="space-y-3"><SectionHeading>Seniority</SectionHeading><Bars rows={metrics.seniorityMix} note="No role seniority data." /></section>
        <section aria-label="Work mode" className="space-y-3"><SectionHeading>Work mode</SectionHeading><Bars rows={metrics.workModes} note="No work-mode data — it comes from each report's remote field." /></section>
      </div>
      <section aria-label="Location" className="space-y-3"><SectionHeading>Location — top 8</SectionHeading><Bars rows={metrics.locations} note="No location data — it comes from the posting's Location line." /></section>
      <section aria-label="Compensation" className="space-y-3">
        <SectionHeading count={metrics.pay.count ? `${metrics.pay.count} data points` : undefined}>Compensation — top of the posted range</SectionHeading>
        {metrics.pay.count === 0 ? <p className="text-sm text-jh-mute">No USD compensation data. Pay appears when a report&rsquo;s advertised compensation states a USD range.</p> : (
          <>
            <p className="text-sm text-jh-body">Median <Mono className="text-jh-ink">{formatMoney(metrics.pay.medianPayMax)}</Mono> · average <Mono>{formatMoney(metrics.pay.avgPayMax)}</Mono> · peak <Mono>{formatMoney(metrics.pay.maxPayMax)}</Mono></p>
            <Bars rows={metrics.payHistogram} />
          </>
        )}
      </section>

      {/* ---- Insights (analyze-patterns.mjs) ---- */}
      <section aria-label="Insights" className="space-y-3">
        <SectionHeading count={decided ? `${decided} decided outcomes` : undefined}>Insights — the patterns worth acting on</SectionHeading>
        {insights.length === 0 && decided === 0 ? <p className="text-sm text-jh-mute">No patterns to show yet. Outcomes are what this reads — record a few and they&rsquo;ll appear here.</p> : (
          <ul className="space-y-2 text-sm text-jh-body">
            {insights.map((s, i) => <li key={i}>{s}</li>)}
            {best && <li>Double down on <span className="font-semibold text-jh-ink">{best.label}</span>: {best.decidedRate} % of its {best.decided} decided outcomes advanced.</li>}
            {worst && <li>Rethink <span className="font-semibold text-jh-ink">{worst.label}</span>: none of its {worst.decided} decided outcomes advanced.</li>}
            <li>{threshold.recommended !== null ? <>Score cutoff: <Mono className="text-jh-ink">{threshold.recommended}</Mono>. </> : decided ? "Too few decided outcomes to recommend a cutoff yet. " : ""}<span className="text-jh-mute">{threshold.reasoning}</span></li>
          </ul>
        )}
        <div className="space-y-2">
          <p className="section-label">By ATS vendor</p>
          {vendors.submitted === 0 ? <p className="text-sm text-jh-mute">Not enough applications yet.</p> : (
            <>
              <p className="text-xs text-jh-mute">{vendors.identified} of the {vendors.submitted} submitted applications could be matched to an ATS vendor ({vendors.pct} %).</p>
              {vendors.rows.length > 0 && (
                <ol className="rows">{vendors.rows.map((r) => (
                  <li key={r.vendor} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 py-2 text-sm">
                    <span className="capitalize text-jh-ink">{r.vendor}</span>
                    <Mono>{r.advanceRate === null ? `${r.advanced}/${r.total} — fewer than ${MIN_VENDOR_N} applications, so no rate is claimed yet` : `${r.advanceRate} % advanced · ${r.total} applications`}</Mono>
                  </li>
                ))}</ol>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}
