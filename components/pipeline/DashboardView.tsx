"use client";

import { useMemo } from "react";
import PageHeader from "@/components/shell/PageHeader";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { conversionRates, discardTally, funnelCounts, velocity, type Hop, type Rate } from "@/lib/pipeline/funnel";
import { FUNNEL_STAGES, STAGE_LABEL } from "@/lib/pipeline/stages";
import { EmptyState, Mono, SectionHeading, fmtDays, fmtPct } from "./shared";

// career-ops' stats, on a page: the cumulative funnel, the three rates over everything applied, the
// lead times with their censoring printed, and the discard reasons tallied from the member's own rows.
export default function DashboardView() {
  const p = usePipeline();
  const counts = useMemo(() => funnelCounts(p.applications, p.events), [p.applications, p.events]);
  const rates = useMemo(() => conversionRates(counts), [counts]);
  const hops = useMemo(() => velocity(p.applications, p.events), [p.applications, p.events]);
  const tally = useMemo(() => discardTally(p.applications), [p.applications]);
  const max = Math.max(1, counts.ever.applied);

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="JobHacking" title="Analytics" intro="A read on the roles you are pursuing, the funnel they move through, and the patterns worth acting on." />

      {p.loading ? <p className="text-jh-mute animate-pulse">Loading…</p> : p.applications.length === 0 ? (
        <div className="card p-5"><EmptyState title="Nothing to measure yet" body="Analytics reads your tracker. It fills in as applications move." /></div>
      ) : (
        <>
          {/* ---- The funnel ---- */}
          <section aria-label="The funnel" className="space-y-3">
            <SectionHeading>Funnel — cumulative: reaching a stage counts every stage before it</SectionHeading>
            <p className="text-sm text-jh-mute">Before it: <Mono className="text-jh-ink">{counts.inbox}</Mono> in the inbox · <Mono className="text-jh-ink">{counts.evaluated}</Mono> evaluated, not yet applied · <Mono className="text-jh-ink">{counts.bestFit}</Mono> best-fit (score ≥ 4.0) in total.</p>
            <ol className="rows">
              {FUNNEL_STAGES.map((s, i) => {
                const n = counts.ever[s];
                const prev = i > 0 ? counts.ever[FUNNEL_STAGES[i - 1]] : null;
                const hop = prev && prev > 0 ? Math.round((n / prev) * 100) : null;
                return (
                  <li key={s} className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-4 py-3 sm:grid-cols-[9rem_minmax(0,1fr)_5rem]">
                    <div>
                      <span className="funnel-count block">{n}</span>
                      <span className="section-label">{i === 0 ? "Ever applied" : `Ever ${STAGE_LABEL[s].toLowerCase()}`}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-pill bg-jh-mist" aria-hidden>
                      <div className="jh-settle h-full rounded-pill bg-jh-ink" style={{ width: `${Math.max(n > 0 ? 1.5 : 0, (n / max) * 100)}%`, ["--i" as string]: i }} />
                    </div>
                    <Mono className="hidden text-right sm:block">{hop === null ? "" : `${hop} %`}</Mono>
                  </li>
                );
              })}
            </ol>
            <p className="text-xs text-jh-mute">Cumulative: a row counts for every stage it ever reached, read from its history — a rejection after an interview still counts as an interview, and as a response. Left the funnel: <Mono>{counts.exits.rejected}</Mono> rejected · <Mono>{counts.exits.discarded}</Mono> discarded · <Mono>{counts.exits.skip}</Mono> skipped (never entered).</p>
          </section>

          {/* ---- Rates ---- */}
          <section aria-label="Rates" className="space-y-3">
            <SectionHeading count={counts.smallSample ? "small sample" : undefined}>Rates that matter — response, interview and offer use Applied as the denominator</SectionHeading>
            <ol className="rows">{rates.map((r) => <RateRow key={r.key} r={r} />)}</ol>
            <p className="text-xs text-jh-mute">{counts.smallSample ? "Small sample so far — these rates will move a lot with each new outcome. " : ""}Benchmarks are candidate-side, mostly US, from mass-application platforms — hand-targeted applications should beat them.</p>
          </section>

          {/* ---- Velocity ---- */}
          <section aria-label="Velocity" className="space-y-3">
            <SectionHeading>Velocity — how long does it take?</SectionHeading>
            <ol className="rows">{hops.map((h) => <HopRow key={h.key} h={h} />)}</ol>
            <p className="text-xs text-jh-mute">Medians exclude rows still waiting — with ghosting common, a completed-only median would flatter you. The excluded count is printed, never hidden.</p>
          </section>

          {/* ---- Discard reasons ---- */}
          <section aria-label="Discard reasons" className="space-y-3">
            <SectionHeading count={tally.total ? `${tally.total} with a reason${tally.other ? ` · ${tally.other} without` : ""}` : undefined}>Why they left — the reasons behind every skip, discard and rejection</SectionHeading>
            {tally.rows.length === 0 ? (
              <p className="text-sm text-jh-mute">Nothing tallied yet. Give a reason when you mark a row Skip, Discarded or Rejected — an evaluation that ends in Skip sets one itself.</p>
            ) : (
              <ol className="rows">
                {tally.rows.map((r) => (
                  <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_4rem] items-center gap-4 py-3 sm:grid-cols-[14rem_minmax(0,1fr)_4rem]">
                    <div className="min-w-0 sm:order-1">
                      <p className="truncate font-display text-[15px] font-semibold text-jh-ink">{r.label}</p>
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
            <p className="text-xs text-jh-mute">If one reason keeps winning, that is the targeting to change — not the CV.</p>
          </section>
        </>
      )}
    </div>
  );
}

function RateRow({ r }: { r: Rate }) {
  const tone = r.calibration === "below" ? "text-jh-red" : r.calibration === "above" || r.calibration === "within" ? "text-rb-green-dark" : "text-jh-mute";
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 py-3 sm:grid-cols-[14rem_minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="font-display text-[15px] font-semibold text-jh-ink">{r.label}</p>
        <p className="truncate text-sm text-jh-mute">{r.formula}</p>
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
        {h.benchmark ? <>market <Mono>{h.benchmark.range[0]}–{h.benchmark.range[1]} d</Mono>, typical <Mono>{h.benchmark.typical}</Mono><span className="block text-xs">{h.benchmark.source}</span></> : <span className="text-xs">no benchmark</span>}
      </div>
      <div className="text-right">
        <span className="stat-value">{h.insufficient ? "—" : fmtDays(h.median)}</span>
        <Mono className="block mt-1">{h.insufficient ? `n = ${h.n}, need 3` : `p75 ${fmtDays(h.p75)} · n = ${h.n}`}</Mono>
      </div>
    </li>
  );
}
