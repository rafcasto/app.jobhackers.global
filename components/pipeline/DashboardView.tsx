"use client";

import { useMemo, useState } from "react";
import Segmented from "@/components/shell/Segmented";
import { pastApplied } from "@/lib/pipeline/market";
import PageHeader from "@/components/shell/PageHeader";
import { flowCrumb } from "@/lib/flow/steps";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { conversionRates, discardTally, funnelCounts, velocity, type Hop, type Rate } from "@/lib/pipeline/funnel";
import { APPLY_MIN, FUNNEL_STAGES, STAGE_LABEL } from "@/lib/pipeline/stages";
import { computeCalibration } from "@/lib/pipeline/calibrate";
import AnalyticsMore from "./AnalyticsMore";
import { EmptyState, Mono, SectionHeading, fmtDays, fmtPct } from "./shared";
import { useText } from "@/components/text/TextProvider";
import { ANALYTICS_TEXT } from "@/lib/text/analytics";

// career-ops' stats, on a page: the cumulative funnel, the three rates over everything applied, the
// lead times with their censoring printed, and the discard reasons tallied from the member's own rows.
export default function DashboardView() {
  const tx = useText(ANALYTICS_TEXT);
  const p = usePipeline();
  const counts = useMemo(() => funnelCounts(p.applications, p.events), [p.applications, p.events]);
  const rates = useMemo(() => conversionRates(counts), [counts]);
  const hops = useMemo(() => velocity(p.applications, p.events), [p.applications, p.events]);
  const tally = useMemo(() => discardTally(p.applications), [p.applications]);
  const calibration = useMemo(() => computeCalibration(p.applications, p.events), [p.applications, p.events]);
  const max = Math.max(1, counts.ever.applied);
  const [view, setView] = useState<"overview" | "deep">("overview");
  // Overview tiles: the same numbers the Deep dive prints, picked out.
  const rate = (k: "response" | "interview") => rates.find((r) => r.key === k);
  const reply = hops.find((h) => h.key === "first-response");
  const appliedScores = p.applications.filter((a) => (a.appliedAt || a.state === "applied" || pastApplied(a.state)) && typeof a.score === "number").map((a) => a.score as number);
  const avgApplied = appliedScores.length ? appliedScores.reduce((x, y) => x + y, 0) / appliedScores.length : null;
  const tiles = [
    { label: tx("analytics.response-rate"), value: fmtPct(rate("response")?.pct ?? null), note: rate("response") ? tx("analytics.of-applied", { numerator: String(rate("response")!.numerator), denominator: String(rate("response")!.denominator) }) : "" },
    { label: tx("analytics.interview-rate"), value: fmtPct(rate("interview")?.pct ?? null), note: rate("interview") ? tx("analytics.of-applied", { numerator: String(rate("interview")!.numerator), denominator: String(rate("interview")!.denominator) }) : "" },
    { label: tx("analytics.time-to-reply"), value: reply && !reply.insufficient ? fmtDays(reply.median) : "—", note: reply ? (reply.insufficient ? tx("analytics.needs-3-replies-has", { n: String(reply.n) }) : tx("analytics.median")) : "" },
    { label: tx("analytics.avg-score-applied"), value: avgApplied === null ? "—" : avgApplied.toFixed(1), note: tx("analytics.your-apply-line-is", { list: APPLY_MIN.toFixed(1) }) },
  ];

  return (
    <div className="space-y-10">
      <PageHeader eyebrow={flowCrumb("analytics", "Analytics")} title={tx("analytics.analytics")} intro={tx("analytics.how-your-search-is-going-and")} />

      {p.loading ? <p className="text-jh-mute animate-pulse">{tx("analytics.loading")}</p> : p.applications.length === 0 ? (
        <div className="card p-6"><EmptyState title={tx("analytics.nothing-to-measure-yet")} body={tx("analytics.analytics-reads-your-tracker-it-fills")} /></div>
      ) : (
        <>
          <Segmented items={[{ key: "overview", label: tx("analytics.overview") }, { key: "deep", label: tx("analytics.deep-dive") }]} value={view} onChange={setView} label={tx("analytics.analytics-view")} />

          {view === "overview" && (
            <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {tiles.map((t) => (
                <div key={t.label} className="card p-4">
                  <p className="stat-value">{t.value}</p>
                  <p className="mt-1 font-display text-ui font-semibold text-jh-ink">{t.label}</p>
                  <p className="text-sm text-jh-mute">{t.note}</p>
                </div>
              ))}
            </section>
          )}

          {/* ---- The funnel ---- */}
          {view === "overview" && (
          <section aria-label="The funnel" className="space-y-3">
            <SectionHeading>{tx("analytics.funnel")}</SectionHeading>
            <p className="text-sm text-jh-mute">{tx("analytics.each-stage-counts-everyone-who-got")}</p>
            <p className="text-sm text-jh-mute">{tx("analytics.before-it")}{" "}<Mono className="text-jh-ink">{counts.inbox}</Mono>{" "}{tx("analytics.in-the-inbox")}{" "}<Mono className="text-jh-ink">{counts.evaluated}</Mono>{" "}{tx("analytics.evaluated-not-yet-applied")}{" "}<Mono className="text-jh-ink">{counts.bestFit}</Mono>{" "}{tx("analytics.best-fit-score-4-0-in")}</p>
            <ol className="rows">
              {FUNNEL_STAGES.map((s, i) => {
                const n = counts.ever[s];
                const prev = i > 0 ? counts.ever[FUNNEL_STAGES[i - 1]] : null;
                const hop = prev && prev > 0 ? Math.round((n / prev) * 100) : null;
                return (
                  <li key={s} className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-4 py-3 sm:grid-cols-[9rem_minmax(0,1fr)_5rem]">
                    <div>
                      <span className="funnel-count block">{n}</span>
                      <span className="section-label">{i === 0 ? tx("analytics.ever-applied") : tx("analytics.ever", { list: STAGE_LABEL[s].toLowerCase() })}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-pill bg-jh-mist" aria-hidden>
                      <div className="jh-settle h-full rounded-pill bg-jh-ink" style={{ width: `${Math.max(n > 0 ? 1.5 : 0, (n / max) * 100)}%`, ["--i" as string]: i }} />
                    </div>
                    <Mono className="hidden text-right sm:block">{hop === null ? "" : `${hop} %`}</Mono>
                  </li>
                );
              })}
            </ol>
            <p className="text-xs text-jh-mute">{tx("analytics.cumulative-a-row-counts-for-every")}{" "}<Mono>{counts.exits.rejected}</Mono>{" "}{tx("analytics.rejected")}{" "}<Mono>{counts.exits.discarded}</Mono>{" "}{tx("analytics.discarded")}{" "}<Mono>{counts.exits.skip}</Mono>{" "}{tx("analytics.skipped-never-entered")}</p>
          </section>
          )}

          {view === "deep" && (<>
          {/* ---- Rates ---- */}
          <section aria-label="Rates" className="space-y-3">
            <SectionHeading count={counts.smallSample ? "small sample" : undefined}>{tx("analytics.rates-that-matter-response-interview-and")}</SectionHeading>
            <ol className="rows">{rates.map((r) => <RateRow key={r.key} r={r} />)}</ol>
            <p className="text-xs text-jh-mute">{counts.smallSample ? `${tx("analytics.small-sample-so-far-these-rates")} ` : ""}{tx("analytics.benchmarks-are-candidate-side-mostly-us")}</p>
          </section>

          {/* ---- Velocity ---- */}
          <section aria-label="Velocity" className="space-y-3">
            <SectionHeading>{tx("analytics.velocity-how-long-does-it-take")}</SectionHeading>
            <ol className="rows">{hops.map((h) => <HopRow key={h.key} h={h} />)}</ol>
            <p className="text-xs text-jh-mute">{tx("analytics.medians-exclude-rows-still-waiting-with")}</p>
          </section>

          <AnalyticsMore applications={p.applications} events={p.events} />
          </>)}

          {/* ---- Discard reasons ---- */}
          {view === "overview" && (
          <section aria-label="Discard reasons" className="space-y-3">
            <SectionHeading count={tally.total ? `${tally.total} with a reason${tally.other ? ` · ${tally.other} without` : ""}` : undefined}>{tx("analytics.why-roles-ended")}</SectionHeading>
            {tally.rows.length === 0 ? (
              <p className="text-sm text-jh-mute">{tx("analytics.nothing-tallied-yet-give-a-reason")}</p>
            ) : (
              <ol className="rows">
                {tally.rows.map((r) => (
                  <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_4rem] items-center gap-4 py-3 sm:grid-cols-[14rem_minmax(0,1fr)_4rem]">
                    <div className="min-w-0 sm:order-1">
                      <p className="truncate font-display text-ui font-semibold text-jh-ink">{r.label}</p>
                      <p className="truncate text-sm text-jh-mute">{r.when}</p>
                    </div>
                    <div className="col-span-2 h-2 w-full overflow-hidden rounded-pill bg-jh-mist sm:order-2 sm:col-span-1" aria-hidden>
                      <div className="h-full rounded-pill bg-jh-ink transition-[width]" style={{ width: `${Math.round(r.share * 100)}%` }} />
                    </div>
                    <Mono className="text-right sm:order-3">{r.n} · {Math.round(r.share * 100)} %</Mono>
                  </li>
                ))}
              </ol>
            )}
            <p className="text-xs text-jh-mute">{tx("analytics.if-one-reason-keeps-winning-that")}</p>
          </section>
          )}
          {view === "overview" && <p className="text-sm text-jh-mute">{tx("analytics.rates-against-the-market-how-long")}{" "}<button type="button" className="link text-sm" onClick={() => setView("deep")}>{tx("analytics.open-the-deep-dive")}</button>.</p>}

          {/* ---- Calibration (career-ops' calibrate: does the scoring predict YOUR outcomes?) ---- */}
          {view === "deep" && (
          <section aria-label="Calibration" className="space-y-3">
            <SectionHeading count={`${calibration.resolved} resolved · ${calibration.inFlight} in flight`}>{tx("analytics.calibration-does-the-scoring-predict-your")}</SectionHeading>
            <p className={`text-sm ${calibration.verdict.kind === "inverted" ? "text-jh-red" : calibration.verdict.kind === "separating" ? "text-rb-green-dark" : "text-jh-ink"}`}>{calibration.verdict.text}</p>
            <ol className="rows">
              <li className="grid grid-cols-[6rem_3rem_minmax(0,1fr)_minmax(0,1fr)] gap-3 py-2 text-xs text-jh-mute"><span>{tx("analytics.score-band")}</span><span className="text-right">n</span><span className="text-right">{tx("analytics.interview-rate")}</span><span className="text-right">{tx("analytics.offer-rate")}</span></li>
              {calibration.bands.map((b) => (
                <li key={b.band} className="grid grid-cols-[6rem_3rem_minmax(0,1fr)_minmax(0,1fr)] gap-3 py-2 text-sm">
                  <Mono className="text-jh-ink">{b.band}</Mono><Mono className="text-right">{b.n}</Mono>
                  <Mono className="text-right">{b.interviewRate === null ? (b.n ? tx("analytics.n-too-small", { interviews: String(b.interviews), n: String(b.n) }) : "—") : `${b.interviewRate} %`}</Mono>
                  <Mono className="text-right">{b.offerRate === null ? (b.n ? tx("analytics.n-too-small-2", { offers: String(b.offers), n: String(b.n) }) : "—") : `${b.offerRate} %`}</Mono>
                </li>
              ))}
            </ol>
            <p className="text-xs text-jh-mute"><Mono>{calibration.inFlight}</Mono>{" "}{tx("analytics.still-in-flight-applied-responded-assessment")}{" "}<Mono>{calibration.unscored}</Mono> without a score are left out — that is why the totals differ from the tracker. A rate needs 5 resolved outcomes in its band. Record outcomes on each application&rsquo;s Status section. Advisory only: nothing here changes how postings are scored.</p>
            {calibration.feedback.length > 0 && (
              <div className="space-y-2">
                <p className="section-label">{tx("analytics.recorded-feedback")}</p>
                <ul className="space-y-2">{calibration.feedback.map((f, i) => <li key={`${f.id}-${i}`} className="text-sm"><span className="font-semibold text-jh-ink">{f.company}:</span> <span className="text-jh-mute">&ldquo;{f.feedback}&rdquo;</span></li>)}</ul>
              </div>
            )}
            {calibration.verdict.kind === "inverted" && <p className="text-sm text-jh-mute">{tx("analytics.read-what-the-high-scored-rejections")}</p>}
          </section>
          )}
        </>
      )}
    </div>
  );
}

function RateRow({ r }: { r: Rate }) {
  const tx = useText(ANALYTICS_TEXT);
  const tone = r.calibration === "below" ? "text-jh-red" : r.calibration === "above" || r.calibration === "within" ? "text-rb-green-dark" : "text-jh-mute";
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 py-3 sm:grid-cols-[14rem_minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="font-display text-ui font-semibold text-jh-ink">{r.label}</p>
        <p className="truncate text-sm text-jh-mute">{r.formula}</p>
        {r.benchmark && <p className="mt-1 text-sm text-jh-mute sm:hidden">market <Mono>{r.benchmark.range[0]}–{r.benchmark.range[1]} %</Mono> <span className={`font-display font-semibold ${tone}`}>{r.calibration ?? ""}</span></p>}
      </div>
      <div className="hidden text-sm text-jh-mute sm:block">
        {r.benchmark ? <>market <Mono>{r.benchmark.range[0]}–{r.benchmark.range[1]} %</Mono> <span className={`font-display font-semibold ${tone}`}>{r.calibration ?? ""}</span><span className="block text-xs">{r.benchmark.source}</span></> : <span className="text-xs">{tx("analytics.no-candidate-side-benchmark")}</span>}
      </div>
      <div className="text-right">
        <span className="stat-value">{fmtPct(r.pct)}</span>
        <Mono className="block mt-1">{r.numerator} / {r.denominator}</Mono>
      </div>
    </li>
  );
}

function HopRow({ h }: { h: Hop }) {
  const tx = useText(ANALYTICS_TEXT);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 py-3 sm:grid-cols-[14rem_minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="font-display text-ui font-semibold text-jh-ink">{h.label}</p>
        <p className="truncate text-sm text-jh-mute">{STAGE_LABEL[h.from]} → {STAGE_LABEL[h.to]}{h.waiting > 0 && <> · <Mono>{h.waiting}</Mono>{" "}{tx("analytics.still-waiting-excluded")}</>}</p>
        {h.benchmark && <p className="mt-1 text-sm text-jh-mute sm:hidden">market <Mono>{h.benchmark.range[0]}–{h.benchmark.range[1]} d</Mono></p>}
      </div>
      <div className="hidden text-sm text-jh-mute sm:block">
        {h.benchmark ? <>market <Mono>{h.benchmark.range[0]}–{h.benchmark.range[1]} d</Mono>{tx("analytics.typical")}{" "}<Mono>{h.benchmark.typical}</Mono><span className="block text-xs">{h.benchmark.source}</span></> : <span className="text-xs">{tx("analytics.no-benchmark")}</span>}
      </div>
      <div className="text-right">
        <span className="stat-value">{h.insufficient ? "—" : fmtDays(h.median)}</span>
        <Mono className="block mt-1">{h.insufficient ? tx("analytics.n-need-3", { n: String(h.n) }) : `p75 ${fmtDays(h.p75)} · n = ${h.n}`}</Mono>
      </div>
    </li>
  );
}
