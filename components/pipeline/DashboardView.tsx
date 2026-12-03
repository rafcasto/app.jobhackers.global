"use client";

import { useMemo } from "react";
import PageHeader from "@/components/shell/PageHeader";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { conversionRates, defects, funnelCounts, velocity, type Hop, type Rate } from "@/lib/pipeline/funnel";
import { STAGES, STAGE_LABEL, REJECT_PATTERN_SOURCE } from "@/lib/pipeline/stages";
import { EmptyState, Mono, SectionHeading, fmtDays, fmtPct } from "./shared";
import SampleDataButton from "./SampleDataButton";

// Laurent's three questions in his order: how selective am I, how long does it take, what keeps
// repeating (docs/UX_RECOMMENDATION.md §4.3). Above them, the funnel — the one signature moment.
export default function DashboardView() {
  const p = usePipeline();
  const counts = useMemo(() => funnelCounts(p.applications, p.events), [p.applications, p.events]);
  const rates = useMemo(() => conversionRates(counts, p.touches), [counts, p.touches]);
  const hops = useMemo(() => velocity(p.applications, p.events, p.today), [p.applications, p.events, p.today]);
  const def = useMemo(() => defects(p.applications), [p.applications]);
  const max = Math.max(1, counts.byStage.discovered);

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="JobHacking" title="Dashboard" intro="How do I know what's working? Conversion says how selective you are, velocity how long it takes, defects what keeps repeating." />

      {p.loading ? <p className="text-jh-mute animate-pulse">Loading…</p> : p.applications.length === 0 ? (
        <div className="card p-5"><EmptyState title="Nothing to measure yet" body="The dashboard reads the Tracker and Messaging. Add applications, or load a sample search to see the shape." action={<SampleDataButton />} /></div>
      ) : (
        <>
          {/* ---- The funnel ---- */}
          <section aria-label="The funnel" className="space-y-3">
            <SectionHeading>The funnel</SectionHeading>
            <ol className="rows">
              {STAGES.map((s, i) => {
                const n = counts.byStage[s];
                const prev = i > 0 ? counts.byStage[STAGES[i - 1]] : null;
                const hop = prev && prev > 0 ? Math.round((n / prev) * 100) : null;
                return (
                  <li key={s} className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-4 py-3 sm:grid-cols-[9rem_minmax(0,1fr)_5rem]">
                    <div>
                      <span className="funnel-count block">{n}</span>
                      <span className="section-label">{STAGE_LABEL[s]}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-pill bg-jh-mist" aria-hidden>
                      <div className="jh-settle h-full rounded-pill bg-jh-ink" style={{ width: `${Math.max(n > 0 ? 1.5 : 0, (n / max) * 100)}%`, ["--i" as string]: i }} />
                    </div>
                    <Mono className="hidden text-right sm:block">{hop === null ? "" : `${hop} %`}</Mono>
                  </li>
                );
              })}
            </ol>
            <p className="text-xs text-jh-mute">Left the funnel: <Mono>{counts.exits.rejected}</Mono> rejected · <Mono>{counts.exits.discarded}</Mono> discarded · <Mono>{counts.exits.skip}</Mono> skipped — the filter doing its job. Best-fit (score ≥ 4.0): <Mono className="text-jh-ink">{counts.bestFit}</Mono>.</p>
          </section>

          {/* ---- Conversion ---- */}
          <section aria-label="Conversion" className="space-y-3">
            <SectionHeading>Conversion — how selective is your targeting and application effort?</SectionHeading>
            <ol className="rows">{rates.map((r) => <RateRow key={r.key} r={r} />)}</ol>
            <p className="text-xs text-jh-mute">Benchmarks are candidate-side, mostly US, directional. Hand-targeted applications should beat them.</p>
          </section>

          {/* ---- Velocity ---- */}
          <section aria-label="Velocity" className="space-y-3">
            <SectionHeading>Velocity — how long does it take?</SectionHeading>
            <ol className="rows">{hops.map((h) => <HopRow key={h.key} h={h} />)}</ol>
            <p className="text-xs text-jh-mute">Medians exclude rows still waiting — with ghosting common, a completed-only median would flatter you. The excluded count is printed, never hidden.</p>
          </section>

          {/* ---- Defects ---- */}
          <section aria-label="Defect analysis" className="space-y-3">
            <SectionHeading count={def.seed ? "community benchmark" : `${def.rows.reduce((a, r) => a + r.n, 0)} of ${def.total}`}>Defects — what's repeating in the reject pile?</SectionHeading>
            <ol className="rows">
              {def.rows.map((r) => (
                <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_4rem] items-center gap-4 py-3 sm:grid-cols-[14rem_minmax(0,1fr)_4rem]">
                  <div className="min-w-0 sm:order-1">
                    <p className="truncate font-display text-[15px] font-semibold text-jh-ink">{r.label}</p>
                    <p className="truncate text-sm text-jh-mute">{r.looksLike}</p>
                  </div>
                  <div className="col-span-2 h-2 w-full overflow-hidden rounded-pill bg-jh-mist sm:order-2 sm:col-span-1" aria-hidden>
                    <div className="h-full rounded-pill bg-jh-ink transition-[width]" style={{ width: `${Math.min(100, Math.round(r.share * 100 / 0.4))}%` }} />
                  </div>
                  <Mono className="text-right sm:order-3">~{Math.round(r.share * 100)} %</Mono>
                </li>
              ))}
            </ol>
            <p className="text-xs text-jh-mute">{def.seed ? <>Your own distribution replaces this once five rejections carry a pattern. Seed: 740 listings, <a href={`https://${REJECT_PATTERN_SOURCE}`} target="_blank" rel="noopener noreferrer" className="underline decoration-jh-line-2 underline-offset-2 hover:decoration-jh-ink">{REJECT_PATTERN_SOURCE}</a>.</> : "Share of every listing you evaluated. Set the pattern when you mark a row rejected, discarded or skipped."}</p>
          </section>
        </>
      )}
    </div>
  );
}

function RateRow({ r }: { r: Rate }) {
  const tone = r.calibration === "below" && r.lowerIsWorse ? "text-jh-red" : r.calibration === "above" || r.calibration === "within" ? "text-rb-green-dark" : "text-jh-mute";
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 py-3 sm:grid-cols-[14rem_minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="font-display text-[15px] font-semibold text-jh-ink">% {r.label}</p>
        <p className="truncate text-sm text-jh-mute">{r.formula}</p>
        {r.secondary && <p className="mt-1 text-sm text-jh-mute">{r.secondary.label}: <Mono className="text-jh-ink">{fmtPct(r.secondary.pct)}</Mono> <Mono>({r.secondary.numerator} / {r.secondary.denominator})</Mono></p>}
        {r.benchmark && <p className="mt-1 text-sm text-jh-mute sm:hidden">market <Mono>{r.benchmark.range[0]}–{r.benchmark.range[1]} %</Mono> <span className={`font-display font-semibold ${tone}`}>{r.calibration ?? ""}</span></p>}
      </div>
      <div className="hidden text-sm text-jh-mute sm:block">
        {r.benchmark ? <>market <Mono>{r.benchmark.range[0]}–{r.benchmark.range[1]} %</Mono> <span className={`font-display font-semibold ${tone}`}>{r.calibration ?? ""}</span><span className="block text-xs">{r.benchmark.source}</span></> : <span className="text-xs">no candidate-side benchmark</span>}
      </div>
      <div className="text-right">
        <span className="stat-value">{fmtPct(r.pct)}</span>
        <Mono className="block mt-1">{r.numerator} / {r.denominator}</Mono>
      </div>
    </li>
  );
}

function HopRow({ h }: { h: Hop }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 py-3 sm:grid-cols-[14rem_minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="font-display text-[15px] font-semibold text-jh-ink">{h.label}</p>
        <p className="truncate text-sm text-jh-mute">{STAGE_LABEL[h.from]} → {STAGE_LABEL[h.to]}{h.waiting > 0 && <> · <Mono>{h.waiting}</Mono> still waiting, excluded</>}</p>
        {h.benchmark && <p className="mt-1 text-sm text-jh-mute sm:hidden">market <Mono>{h.benchmark.range[0]}–{h.benchmark.range[1]} d</Mono></p>}
      </div>
      <div className="hidden text-sm text-jh-mute sm:block">
        {h.benchmark ? <>market <Mono>{h.benchmark.range[0]}–{h.benchmark.range[1]} d</Mono>, typical <Mono>{h.benchmark.typical}</Mono><span className="block text-xs">{h.benchmark.source}</span></> : <span className="text-xs">benchmark TBD</span>}
      </div>
      <div className="text-right">
        <span className="stat-value">{h.insufficient ? "—" : fmtDays(h.median)}</span>
        <Mono className="block mt-1">{h.insufficient ? `n = ${h.n}, need 3` : `p75 ${fmtDays(h.p75)} · n = ${h.n}`}</Mono>
      </div>
    </li>
  );
}
