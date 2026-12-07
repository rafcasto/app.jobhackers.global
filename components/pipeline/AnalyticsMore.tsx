"use client";

import { useMemo } from "react";
import type { Application, StatusEvent } from "@/lib/pipeline/types";
import { MIN_VENDOR_N, bestDecidedSegment, formatMoney, sankey, scoreThreshold, segments, statsMetrics, vendorRates, worstDecidedSegment } from "@/lib/pipeline/analytics";
import { Mono, SectionHeading } from "./shared";
import { BLOCKER_LABEL, patternSignals, weeklyActivity } from "@/lib/pipeline/patternSignals";
import { DISCARD_LABEL } from "@/lib/pipeline/stages";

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

function Bars({ rows, note, countOnly = false }: { rows: { label: string; count: number; pct: number; extra?: string }[]; note?: string; countOnly?: boolean }) {
  if (rows.length === 0) return <p className="text-sm text-jh-mute">{note ?? "Not enough signal yet."}</p>;
  return (
    <ol className="rows">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-4 py-2 sm:grid-cols-[14rem_minmax(0,1fr)_7rem]">
          <span className="min-w-0 truncate text-sm text-jh-ink sm:order-1">{r.label}</span>
          <span className="col-span-2 h-2 w-full overflow-hidden rounded-pill bg-jh-mist sm:order-2 sm:col-span-1" aria-hidden><span className="block h-full rounded-pill bg-jh-ink" style={{ width: `${Math.round(r.pct)}%` }} /></span>
          <Mono className="text-right sm:order-3">{countOnly ? r.count : <>{r.count} · {Math.round(r.pct)} %</>}{r.extra ? ` · ${r.extra}` : ""}</Mono>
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
  const weeks = useMemo(() => weeklyActivity(applications), [applications]);
  const maxWeek = Math.max(1, ...weeks.map((w) => w.count));
  const signals = useMemo(() => patternSignals(applications, events), [applications, events]);
  const decided = segs.reduce((n, s) => n + s.decided, 0);
  const nodes = flow.layout.nodes as Node[], links = flow.layout.links as Link[];
  const ranks = nodes.map((n) => n.rank), firstRank = Math.min(...ranks), lastRank = Math.max(...ranks);
  const labelOf = (id: string, raw: string) => SANKEY_LABEL[id] ?? raw;

  return (
    <>
      {/* ---- Cadence (upstream ProgressPanel: Weekly activity) ---- */}
      <section aria-label="Weekly activity" className="space-y-3">
        <SectionHeading>Cadence — weekly activity, the latest eight populated ISO weeks</SectionHeading>
        {weeks.length === 0 ? <p className="text-sm text-jh-mute">No dated activity yet. Weekly activity will appear once roles have valid dates.</p> : (
          <Bars rows={weeks.map((w) => ({ label: w.week, count: w.count, pct: (w.count / maxWeek) * 100 }))} countOnly />
        )}
        {weeks.length > 0 && <p className="text-xs text-jh-mute">Each role counts in the week it was added. Bars are relative to the busiest week shown.</p>}
      </section>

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
        {/* analyze-patterns' Via channel analysis (#1596): which recruiter relationships convert. */}
        {signals.ready && (signals.via.breakdown.length > 0 || signals.via.directSubmitted > 0) && (
          <div className="space-y-2">
            <p className="section-label">Through an agency or direct</p>
            <ol className="rows">
              {([["Direct", signals.via.directSubmitted, signals.via.directAdvanceRate], ["Through an agency", signals.via.agencySubmitted, signals.via.agencyAdvanceRate]] as const).map(([label, n, rate]) => (
                <li key={label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 py-2 text-sm"><span className="text-jh-ink">{label}</span><Mono>{n} application{n === 1 ? "" : "s"}{rate === null ? "" : ` · ${rate} % advanced`}</Mono></li>
              ))}
              {signals.via.breakdown.map((a) => (
                <li key={a.agency} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 py-2 pl-4 text-sm"><span className="min-w-0 truncate text-jh-body">{a.agency}</span><Mono>{a.total} · {a.advanceRate} % advanced{a.sufficientSample ? "" : " · too few to claim"}</Mono></li>
              ))}
            </ol>
            {signals.via.topAgency && <p className="text-sm text-jh-body">Prioritize roles through <span className="font-semibold text-jh-ink">{signals.via.topAgency.agency}</span>: {signals.via.topAgency.advanced}/{signals.via.topAgency.total} advanced past screening ({signals.via.topAgency.advanceRate} %, against {signals.via.overallAdvanceRate} % overall). Channel yield, not a causal claim.</p>}
            <p className="text-xs text-jh-mute">From the agency each report recorded (the Evaluate sheet asks). {signals.via.unknownVia > 0 ? `${signals.via.unknownVia} submitted without a report are in neither channel. ` : ""}A rate counts from {signals.via.minSampleForClaim} applications through one agency; advanced means a reply, assessment, interview or offer.</p>
          </div>
        )}
      </section>

      {/* ---- Report signals (analyze-patterns.mjs: blockers, tech-stack gaps, discard reasons, role-family interview rate) ---- */}
      <section aria-label="Report signals" className="space-y-4">
        <SectionHeading>What the reports keep saying — blockers, stacks, role families</SectionHeading>
        {!signals.ready ? <p className="text-sm text-jh-mute">{signals.message}</p> : (
          <>
            <div className="grid gap-10 lg:grid-cols-2">
              <div className="space-y-2">
                <p className="section-label">Blockers</p>
                <Bars rows={signals.blockerAnalysis.map((b) => ({ label: BLOCKER_LABEL[b.blocker] ?? b.blocker, count: b.frequency, pct: b.percentage }))} note="No report names a hard gap yet." />
                {signals.blockerBase > 0 && <p className="text-xs text-jh-mute">Share of the {signals.blockerBase} reports that carry gaps. Soft and nice-to-have gaps are not counted.</p>}
              </div>
              <div className="space-y-2">
                <p className="section-label">Tech stack in the gaps</p>
                {signals.techStackGaps.length === 0 ? <p className="text-sm text-jh-mute">No technology named in the gaps of rejected, discarded or skipped roles.</p> : (
                  <ol className="rows">{signals.techStackGaps.map((t) => <li key={t.skill} className="flex items-center justify-between py-2 text-sm"><span className="text-jh-ink">{t.skill}</span><Mono>{t.frequency} role{t.frequency === 1 ? "" : "s"}</Mono></li>)}</ol>
                )}
                <p className="text-xs text-jh-mute">From the gaps of roles that were rejected, discarded or skipped.</p>
              </div>
            </div>
            {signals.discardReasonStats.length > 0 && (
              <div className="space-y-2">
                <p className="section-label">Recorded discard reasons</p>
                <Bars rows={signals.discardReasonStats.map((r) => ({ label: (DISCARD_LABEL as Record<string, string>)[r.reason] ?? r.reason, count: r.frequency, pct: r.percentage }))} />
                <p className="text-xs text-jh-mute">Share of the {signals.discardReasonBase} rejected, discarded or skipped roles.</p>
              </div>
            )}
            {/* analyze-patterns' predicted discard reasons (#2785): what the reports forecast, kept apart from what happened. */}
            <div className="space-y-2">
              <p className="section-label">Predicted discard reasons</p>
              {signals.predicted.base === 0 ? <p className="text-sm text-jh-mute">No report records predicted reasons yet.</p>
                : signals.predicted.stats.length === 0 && signals.predicted.other.reasons.length === 0 ? <p className="text-sm text-jh-mute">No reasons predicted in the recorded reports.</p>
                : <Bars rows={signals.predicted.stats.map((r) => ({ label: (DISCARD_LABEL as Record<string, string>)[r.reason] ?? r.reason, count: r.frequency, pct: r.percentage }))} note="Only reasons outside the list were predicted." />}
              {signals.predicted.other.entries > 0 && <p className="text-sm text-jh-body">Outside the list, not counted above: {signals.predicted.other.reasons.slice(0, 10).map((r) => `${r.reason} (${r.frequency})`).join(", ")} — {signals.predicted.other.entries} report{signals.predicted.other.entries === 1 ? "" : "s"}, {signals.predicted.other.percentage} %.</p>}
              <p className="text-xs text-jh-mute">{signals.predicted.coverage.entriesWithPredictionData} of {signals.predicted.coverage.entriesWithReports} reports record a forecast, {signals.predicted.coverage.entriesWithPredictions} with reasons; {signals.predicted.coverage.entriesWithBothSources} also have a recorded reason. Forecasts cover every status. Predictions are not outcomes; reasons are matched by spelling, not meaning.</p>
            </div>
            <div className="space-y-2">
              <p className="section-label">Interview rate by role family</p>
              {signals.roleFamily.families.length === 0 ? <p className="text-sm text-jh-mute">No applications sent yet.</p> : (
                <>
                  <ol className="rows">
                    <li className="grid grid-cols-[minmax(0,1fr)_4rem_6rem_9rem] gap-3 py-2 text-xs text-jh-mute"><span>Family</span><span className="text-right">Applied</span><span className="text-right">Interview</span><span className="text-right">95 % interval</span></li>
                    {signals.roleFamily.families.map((f) => (
                      <li key={f.family} className="grid grid-cols-[minmax(0,1fr)_4rem_6rem_9rem] items-center gap-3 py-2 text-sm">
                        <span className="min-w-0 truncate text-jh-ink">{f.family}</span>
                        <Mono className="text-right">{f.applied}</Mono>
                        <Mono className="text-right">{f.interviews} · {f.ratePct} %</Mono>
                        <Mono className="text-right">{f.ci95Pct ? `${f.ci95Pct[0]}–${f.ci95Pct[1]} %` : f.verdict}</Mono>
                      </li>
                    ))}
                  </ol>
                  <p className="text-xs text-jh-mute">Overall {signals.roleFamily.overall.interviews}/{signals.roleFamily.overall.applied} reached interview{signals.roleFamily.overall.ratePct !== null ? ` (${signals.roleFamily.overall.ratePct} %)` : ""}, {signals.roleFamily.basis === "ledger" ? "read from each row's history" : "from current statuses"}. An interval appears from {signals.roleFamily.minFamilyN} applications in a family; a suggestion needs {signals.roleFamily.minLiftRatio}× the overall rate. Advisory only.</p>
                  {signals.roleFamily.suggestions.map((sug) => <p key={sug} className="text-sm text-jh-body">{sug}</p>)}
                </>
              )}
            </div>
          </>
        )}
      </section>
    </>
  );
}
