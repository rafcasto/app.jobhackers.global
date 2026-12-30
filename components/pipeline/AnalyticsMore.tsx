"use client";

import { useMemo } from "react";
import type { Application, StatusEvent } from "@/lib/pipeline/types";
import { MIN_VENDOR_N, bestDecidedSegment, formatMoney, sankey, scoreThreshold, segments, statsMetrics, vendorRates, worstDecidedSegment } from "@/lib/pipeline/analytics";
import { Mono, SectionHeading } from "./shared";
import { BLOCKER_LABEL, patternSignals, weeklyActivity } from "@/lib/pipeline/patternSignals";
import { DISCARD_LABEL } from "@/lib/pipeline/stages";
import { useText } from "@/components/text/TextProvider";
import { ANALYTICS_TEXT } from "@/lib/text/analytics";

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
  const tx = useText(ANALYTICS_TEXT);
  if (rows.length === 0) return <p className="text-sm text-jh-mute">{note ?? tx("analytics.more.not-enough-signal-yet")}</p>;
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
  const tx = useText(ANALYTICS_TEXT);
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
        <SectionHeading>{tx("analytics.more.cadence-weekly-activity-the-latest-eight")}</SectionHeading>
        {weeks.length === 0 ? <p className="text-sm text-jh-mute">{tx("analytics.more.no-dated-activity-yet-weekly-activity")}</p> : (
          <Bars rows={weeks.map((w) => ({ label: w.week, count: w.count, pct: (w.count / maxWeek) * 100 }))} countOnly />
        )}
        {weeks.length > 0 && <p className="text-xs text-jh-mute">{tx("analytics.more.each-role-counts-in-the-week")}</p>}
      </section>

      {/* ---- Pipeline Sankey ---- */}
      <section aria-label="Pipeline Sankey" className="space-y-3">
        <SectionHeading>{tx("analytics.more.pipeline-where-every-tracked-role-went")}</SectionHeading>
        {nodes.length === 0 ? <p className="text-sm text-jh-mute">{tx("analytics.more.no-tracked-applications-yet")}</p> : (
          <div className="card overflow-x-auto p-3">
            <svg viewBox={`0 0 ${flow.layout.width} ${flow.layout.height}`} className="h-auto w-full min-w-[40rem]" role="img" aria-label="Application pipeline Sankey">
              {links.map((l) => <g key={`${l.source}-${l.target}`}><title>{tx("analytics.more.roles", { value: String(l.value), list: labelOf(l.source, l.source), list2: labelOf(l.target, l.target) })}</title><path d={l.d} className={LINK_TONE[nodes.find((n) => n.id === l.target)?.tone ?? "neutral"] ?? LINK_TONE.neutral} /></g>)}
              {nodes.map((n) => {
                const right = n.rank === lastRank || (n.rank !== firstRank && !(n.rank === 1 && n.height < 28));
                return (
                  <g key={n.id}>
                    <title>{`${labelOf(n.id, n.label)}: ${n.value}`}</title>
                    <rect x={n.x} y={n.y} width={n.width} height={Math.max(n.height, 2)} rx={3} className={NODE_TONE[n.tone] ?? NODE_TONE.neutral} />
                    <text x={right ? n.x + n.width + 10 : n.x - 10} y={n.y + n.height / 2} textAnchor={right ? "start" : "end"} dominantBaseline="middle" className="fill-jh-ink text-xs font-medium" stroke="white" strokeWidth={4} paintOrder="stroke">{labelOf(n.id, n.label)}<tspan className="fill-jh-mute font-normal">{`  ${n.value}`}</tspan></text>
                  </g>
                );
              })}
            </svg>
            <table className="sr-only"><caption>{tx("analytics.more.pipeline-sankey-flows")}</caption><thead><tr><th>{tx("analytics.more.from")}</th><th>{tx("analytics.more.to")}</th><th>{tx("analytics.more.roles-2")}</th></tr></thead><tbody>{links.map((l) => <tr key={`${l.source}-${l.target}`}><td>{labelOf(l.source, l.source)}</td><td>{labelOf(l.target, l.target)}</td><td>{l.value}</td></tr>)}</tbody></table>
          </div>
        )}
      </section>

      {/* ---- Search intelligence ---- */}
      <section aria-label="Role mix" className="space-y-3">
        <SectionHeading>{tx("analytics.more.role-mix-canonical-role-families-ranked")}</SectionHeading>
        <Bars rows={metrics.archetypes.map((a: { label: string; count: number; pct: number; avgScore: number }) => ({ ...a, extra: a.avgScore ? `${a.avgScore.toFixed(1)}/5` : undefined }))} note={tx("analytics.more.reports-with-an-archetype-will-populate")} />
      </section>
      <section aria-label="Fit quality" className="space-y-3">
        <SectionHeading count={metrics.qualityTiers.length ? `${Math.round(metrics.qualityBarPct)} % at 4.0 or more` : undefined}>{tx("analytics.more.fit-quality-scored-roles-grouped-by")}</SectionHeading>
        <Bars rows={metrics.qualityTiers} note={tx("analytics.more.only-scored-evaluations-are-included-none")} />
      </section>
      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-label="Seniority" className="space-y-3"><SectionHeading>{tx("analytics.more.seniority")}</SectionHeading><Bars rows={metrics.seniorityMix} note={tx("analytics.more.no-role-seniority-data")} /></section>
        <section aria-label="Work mode" className="space-y-3"><SectionHeading>{tx("analytics.more.work-mode")}</SectionHeading><Bars rows={metrics.workModes} note={tx("analytics.more.no-work-mode-data-it-comes")} /></section>
      </div>
      <section aria-label="Location" className="space-y-3"><SectionHeading>{tx("analytics.more.location-top-8")}</SectionHeading><Bars rows={metrics.locations} note={tx("analytics.more.no-location-data-it-comes-from")} /></section>
      <section aria-label="Compensation" className="space-y-3">
        <SectionHeading count={metrics.pay.count ? `${metrics.pay.count} data points` : undefined}>{tx("analytics.more.compensation-top-of-the-posted-range")}</SectionHeading>
        {metrics.pay.count === 0 ? <p className="text-sm text-jh-mute">{tx("analytics.more.no-usd-compensation-data-pay-appears")}</p> : (
          <>
            <p className="text-sm text-jh-body">Median <Mono className="text-jh-ink">{formatMoney(metrics.pay.medianPayMax)}</Mono>{" "}{tx("analytics.more.average")}{" "}<Mono>{formatMoney(metrics.pay.avgPayMax)}</Mono> · peak <Mono>{formatMoney(metrics.pay.maxPayMax)}</Mono></p>
            <Bars rows={metrics.payHistogram} />
          </>
        )}
      </section>

      {/* ---- Insights (analyze-patterns.mjs) ---- */}
      <section aria-label="Insights" className="space-y-3">
        <SectionHeading count={decided ? `${decided} decided outcomes` : undefined}>{tx("analytics.more.insights-the-patterns-worth-acting-on")}</SectionHeading>
        {insights.length === 0 && decided === 0 ? <p className="text-sm text-jh-mute">{tx("analytics.more.no-patterns-to-show-yet-outcomes")}</p> : (
          <ul className="space-y-2 text-sm text-jh-body">
            {insights.map((s, i) => <li key={i}>{s}</li>)}
            {best && <li>{tx("analytics.more.double-down-on")}{" "}<span className="font-semibold text-jh-ink">{best.label}</span>: {best.decidedRate}{" "}{tx("analytics.more.of-its-decided-outcomes-advanced", { decided: String(best.decided) })}</li>}
            {worst && <li>{tx("analytics.more.rethink")}{" "}<span className="font-semibold text-jh-ink">{worst.label}</span>{tx("analytics.more.none-of-its-decided-outcomes-advanced", { decided: String(worst.decided) })}</li>}
            <li>{threshold.recommended !== null ? <>{tx("analytics.more.score-cutoff")}{" "}<Mono className="text-jh-ink">{threshold.recommended}</Mono>. </> : decided ? `${tx("analytics.more.too-few-decided-outcomes-to-recommend")} ` : ""}<span className="text-jh-mute">{threshold.reasoning}</span></li>
          </ul>
        )}
        <div className="space-y-2">
          <p className="section-label">{tx("analytics.more.by-ats-vendor")}</p>
          {vendors.submitted === 0 ? <p className="text-sm text-jh-mute">{tx("analytics.more.not-enough-applications-yet")}</p> : (
            <>
              <p className="text-xs text-jh-mute">{tx("analytics.more.of-the-submitted-applications-could-be", { identified: String(vendors.identified), submitted: String(vendors.submitted), pct: String(vendors.pct) })}</p>
              {vendors.rows.length > 0 && (
                <ol className="rows">{vendors.rows.map((r) => (
                  <li key={r.vendor} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 py-2 text-sm">
                    <span className="capitalize text-jh-ink">{r.vendor}</span>
                    <Mono>{r.advanceRate === null ? tx("analytics.more.fewer-than-applications-so-no-rate", { advanced: String(r.advanced), total: String(r.total), limit: String(MIN_VENDOR_N) }) : tx("analytics.more.advanced-applications", { advanceRate: String(r.advanceRate), total: String(r.total) })}</Mono>
                  </li>
                ))}</ol>
              )}
            </>
          )}
        </div>
        {/* analyze-patterns' Via channel analysis (#1596): which recruiter relationships convert. */}
        {signals.ready && (signals.via.breakdown.length > 0 || signals.via.directSubmitted > 0) && (
          <div className="space-y-2">
            <p className="section-label">{tx("analytics.more.through-an-agency-or-direct")}</p>
            <ol className="rows">
              {([["Direct", signals.via.directSubmitted, signals.via.directAdvanceRate], ["Through an agency", signals.via.agencySubmitted, signals.via.agencyAdvanceRate]] as const).map(([label, n, rate]) => (
                <li key={label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 py-2 text-sm"><span className="text-jh-ink">{label}</span><Mono>{n} application{n === 1 ? "" : "s"}{rate === null ? "" : ` ${tx("analytics.more.advanced", { rate: String(rate) })}`}</Mono></li>
              ))}
              {signals.via.breakdown.map((a) => (
                <li key={a.agency} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 py-2 pl-4 text-sm"><span className="min-w-0 truncate text-jh-body">{a.agency}</span><Mono>{tx("analytics.more.advanced-2", { total: String(a.total), advanceRate: String(a.advanceRate) })}{a.sufficientSample ? "" : ` ${tx("analytics.more.too-few-to-claim")}`}</Mono></li>
              ))}
            </ol>
            {signals.via.topAgency && <p className="text-sm text-jh-body">{tx("analytics.more.prioritize-roles-through")}{" "}<span className="font-semibold text-jh-ink">{signals.via.topAgency.agency}</span>{tx("analytics.more.advanced-past-screening-against-overall-channel", { advanced: String(signals.via.topAgency.advanced), total: String(signals.via.topAgency.total), advanceRate: String(signals.via.topAgency.advanceRate), overallAdvanceRate: String(signals.via.overallAdvanceRate) })}</p>}
            <p className="text-xs text-jh-mute">{tx("analytics.more.from-the-agency-each-report-recorded")}{" "}{signals.via.unknownVia > 0 ? `${tx("analytics.more.submitted-without-a-report-are-in", { unknownVia: String(signals.via.unknownVia) })} ` : ""}{tx("analytics.more.a-rate-counts-from-applications-through", { limit: String(signals.via.minSampleForClaim) })}</p>
          </div>
        )}
      </section>

      {/* ---- Report signals (analyze-patterns.mjs: blockers, tech-stack gaps, discard reasons, role-family interview rate) ---- */}
      <section aria-label="Report signals" className="space-y-4">
        <SectionHeading>{tx("analytics.more.what-the-reports-keep-saying-blockers")}</SectionHeading>
        {!signals.ready ? <p className="text-sm text-jh-mute">{signals.message}</p> : (
          <>
            <div className="grid gap-10 lg:grid-cols-2">
              <div className="space-y-2">
                <p className="section-label">{tx("analytics.more.blockers")}</p>
                <Bars rows={signals.blockerAnalysis.map((b) => ({ label: BLOCKER_LABEL[b.blocker] ?? b.blocker, count: b.frequency, pct: b.percentage }))} note={tx("analytics.more.no-report-names-a-hard-gap")} />
                {signals.blockerBase > 0 && <p className="text-xs text-jh-mute">{tx("analytics.more.share-of-the-reports-that-carry", { blockerBase: String(signals.blockerBase) })}</p>}
              </div>
              <div className="space-y-2">
                <p className="section-label">{tx("analytics.more.tech-stack-in-the-gaps")}</p>
                {signals.techStackGaps.length === 0 ? <p className="text-sm text-jh-mute">{tx("analytics.more.no-technology-named-in-the-gaps")}</p> : (
                  <ol className="rows">{signals.techStackGaps.map((t) => <li key={t.skill} className="flex items-center justify-between py-2 text-sm"><span className="text-jh-ink">{t.skill}</span><Mono>{t.frequency} role{t.frequency === 1 ? "" : "s"}</Mono></li>)}</ol>
                )}
                <p className="text-xs text-jh-mute">{tx("analytics.more.from-the-gaps-of-roles-that")}</p>
              </div>
            </div>
            {signals.discardReasonStats.length > 0 && (
              <div className="space-y-2">
                <p className="section-label">{tx("analytics.more.recorded-discard-reasons")}</p>
                <Bars rows={signals.discardReasonStats.map((r) => ({ label: (DISCARD_LABEL as Record<string, string>)[r.reason] ?? r.reason, count: r.frequency, pct: r.percentage }))} />
                <p className="text-xs text-jh-mute">{tx("analytics.more.share-of-the-rejected-discarded-or", { discardReasonBase: String(signals.discardReasonBase) })}</p>
              </div>
            )}
            {/* analyze-patterns' predicted discard reasons (#2785): what the reports forecast, kept apart from what happened. */}
            <div className="space-y-2">
              <p className="section-label">{tx("analytics.more.predicted-discard-reasons")}</p>
              {signals.predicted.base === 0 ? <p className="text-sm text-jh-mute">{tx("analytics.more.no-report-records-predicted-reasons-yet")}</p>
                : signals.predicted.stats.length === 0 && signals.predicted.other.reasons.length === 0 ? <p className="text-sm text-jh-mute">{tx("analytics.more.no-reasons-predicted-in-the-recorded")}</p>
                : <Bars rows={signals.predicted.stats.map((r) => ({ label: (DISCARD_LABEL as Record<string, string>)[r.reason] ?? r.reason, count: r.frequency, pct: r.percentage }))} note={tx("analytics.more.only-reasons-outside-the-list-were")} />}
              {signals.predicted.other.entries > 0 && <p className="text-sm text-jh-body">Outside the list, not counted above: {signals.predicted.other.reasons.slice(0, 10).map((r) => `${r.reason} (${r.frequency})`).join(", ")} — {signals.predicted.other.entries} report{signals.predicted.other.entries === 1 ? "" : "s"}, {signals.predicted.other.percentage} %.</p>}
              <p className="text-xs text-jh-mute">{tx("analytics.more.of-reports-record-a-forecast-with", { entriesWithPredictionData: String(signals.predicted.coverage.entriesWithPredictionData), entriesWithReports: String(signals.predicted.coverage.entriesWithReports), entriesWithPredictions: String(signals.predicted.coverage.entriesWithPredictions), entriesWithBothSources: String(signals.predicted.coverage.entriesWithBothSources) })}</p>
            </div>
            <div className="space-y-2">
              <p className="section-label">{tx("analytics.more.interview-rate-by-role-family")}</p>
              {signals.roleFamily.families.length === 0 ? <p className="text-sm text-jh-mute">{tx("analytics.more.no-applications-sent-yet")}</p> : (
                <>
                  <ol className="rows">
                    <li className="grid grid-cols-[minmax(0,1fr)_4rem_6rem_9rem] gap-3 py-2 text-xs text-jh-mute"><span>{tx("analytics.more.family")}</span><span className="text-right">Applied</span><span className="text-right">{tx("analytics.more.interview")}</span><span className="text-right">{tx("analytics.more.95-interval")}</span></li>
                    {signals.roleFamily.families.map((f) => (
                      <li key={f.family} className="grid grid-cols-[minmax(0,1fr)_4rem_6rem_9rem] items-center gap-3 py-2 text-sm">
                        <span className="min-w-0 truncate text-jh-ink">{f.family}</span>
                        <Mono className="text-right">{f.applied}</Mono>
                        <Mono className="text-right">{f.interviews} · {f.ratePct} %</Mono>
                        <Mono className="text-right">{f.ci95Pct ? `${f.ci95Pct[0]}–${f.ci95Pct[1]} %` : f.verdict}</Mono>
                      </li>
                    ))}
                  </ol>
                  <p className="text-xs text-jh-mute">{tx("analytics.more.overall-reached-interview", { interviews: String(signals.roleFamily.overall.interviews), applied: String(signals.roleFamily.overall.applied) })}{signals.roleFamily.overall.ratePct !== null ? ` (${signals.roleFamily.overall.ratePct} %)` : ""}, {signals.roleFamily.basis === "ledger" ? tx("analytics.more.read-from-each-rows-history") : tx("analytics.more.from-current-statuses")}. An interval appears from {signals.roleFamily.minFamilyN} applications in a family; a suggestion needs {signals.roleFamily.minLiftRatio}× the overall rate. Advisory only.</p>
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
