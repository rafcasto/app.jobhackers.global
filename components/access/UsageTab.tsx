"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { ShareBar } from "@/components/access/Stats";
import { EmptyState, SectionHeading, fmtDate } from "@/components/pipeline/shared";
import Segmented from "@/components/shell/Segmented";
import type { UsageBucket, UsageReport } from "@/app/api/admin/usage/route";
import { fillDays, money, moneyExact, shareLabel, tokens, type DayCost } from "@/lib/access/usageView";
import { MODE_LABEL, isModeName, modelInfo } from "@/lib/anthropic/models";

type Call = <T,>(path: string, init?: RequestInit) => Promise<T>;
type Days = "7" | "30" | "90";
type UserBucket = UsageReport["byUser"][number];
const when = (ms: number | null) => (ms ? new Date(ms).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const calls = (n: number) => `${n.toLocaleString()} call${n === 1 ? "" : "s"}`;

// The ledger, cost first: the total and its days, then who and what it went on. Tokens are the detail behind a row.
export default function UsageTab({ call }: { call: Call }) {
  const [days, setDays] = useState<Days>("30");
  // The answer is kept with the period it answers, so switching periods shows "summing…" without a reset in the effect.
  const [loaded, setLoaded] = useState<{ days: Days; report?: UsageReport; error?: string } | null>(null);
  useEffect(() => {
    let live = true;
    call<UsageReport>(`/api/admin/usage?days=${days}`).then((r) => { if (live) setLoaded({ days, report: r }); }).catch((e) => { if (live) setLoaded({ days, error: e instanceof Error ? e.message : "Couldn't load usage." }); });
    return () => { live = false; };
  }, [call, days]);
  const report = loaded?.days === days ? loaded.report ?? null : null;
  const error = loaded?.days === days ? loaded.error ?? null : null;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Days> items={[{ key: "7", label: "7 days" }, { key: "30", label: "30 days" }, { key: "90", label: "90 days" }]} value={days} onChange={setDays} label="Usage period" />
        {report && <p className="text-xs text-jh-mute">{new Date(report.from).toLocaleDateString()} – {new Date(report.to).toLocaleDateString()}</p>}
      </div>
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      {!report && !error ? <p className="text-jh-mute animate-pulse">Summing the ledger…</p> : report && (
        <>
          {report.total.calls === 0 ? <div className="card p-6"><EmptyState title="No usage in this period" body="Every model call lands here as it happens — an evaluation, a quick score, a draft, an intake." /></div> : (
            <>
              <CostSummary report={report} />
              <Breakdown title="By member" keyLabel="Member" rows={report.byUser} total={report.total.costUsd} detail={(b) => {
                const modes = Object.entries((b as UserBucket).byMode).sort((x, y) => y[1] - x[1]);
                return (
                  <div><p className="mb-2 text-xs font-medium text-jh-mute">Cost by mode</p>
                    <ul className="max-w-md space-y-1 text-sm">{modes.map(([m, c]) => <li key={m} className="flex justify-between gap-4"><span className="text-jh-body">{isModeName(m) ? MODE_LABEL[m] : m}</span><span className="font-mono tabular-nums text-jh-ink">{money(c)}</span></li>)}</ul>
                  </div>
                );
              }} />
              <Breakdown title="By mode" keyLabel="Mode" rows={report.byMode} total={report.total.costUsd} />
              <Breakdown title="By model" keyLabel="Model" rows={report.byModel.map((b) => ({ ...b, label: modelInfo(b.key)?.label ?? b.label }))} total={report.total.costUsd} />
            </>
          )}
          <p className="max-w-prose text-xs text-jh-mute">Prices are Anthropic&rsquo;s first-party API rates per model (input, output, cache write, cache read) plus a cent per web search; the ledger holds one line per call, written by the server as it ends.</p>
        </>
      )}
    </div>
  );
}

function CostSummary({ report }: { report: UsageReport }) {
  const { total } = report;
  const days = fillDays(report);
  const perDay = total.costUsd / (report.truncated ? days.length : report.days);
  return (
    <section className="card p-5 sm:p-6" aria-label="Cost">
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5">
        <div>
          <p className="text-sm text-jh-mute">{report.truncated ? "Cost, at least" : `Cost, last ${report.days} days`}</p>
          <p className="funnel-count mt-2">{money(total.costUsd)}</p>
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          {[["Average a day", money(perDay)], ["Average a call", moneyExact(total.costUsd / total.calls)], ["Calls", total.calls.toLocaleString()]].map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse gap-1"><dt className="text-xs text-jh-mute">{label}</dt><dd className="font-display text-xl font-semibold leading-none text-jh-ink tabular-nums">{value}</dd></div>
          ))}
        </dl>
      </div>
      {report.truncated && <p className="mt-3 text-sm text-jh-warn">This period had more calls than were read, so every total here is a minimum.</p>}
      <DailyCost days={days} />
      <p className="mt-5 border-t border-jh-line pt-4 text-sm text-jh-mute">
        <Figure n={tokens(total.inputTokens)} /> input tokens · <Figure n={tokens(total.outputTokens)} /> output · <Figure n={tokens(total.cacheReadTokens)} /> cache reads · <Figure n={total.webSearches.toLocaleString()} /> web search{total.webSearches === 1 ? "" : "es"}
      </p>
    </section>
  );
}
const Figure = ({ n }: { n: string }) => <span className="font-medium tabular-nums text-jh-ink">{n}</span>;

/** Cost per UTC day. The line above the bars names the day under the pointer, else the highest one; the list below holds every figure. */
function DailyCost({ days }: { days: DayCost[] }) {
  const [over, setOver] = useState<string | null>(null);
  const peak = days.reduce((a, d) => (d.costUsd > a.costUsd ? d : a), days[0]);
  const shown = days.find((d) => d.day === over) ?? peak;
  const middle = days[Math.floor((days.length - 1) / 2)];
  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-sm font-medium text-jh-ink">Cost per day</h3>
        <p className="text-xs text-jh-mute">{over ? "" : "Highest: "}{fmtDate(shown.day)} · <span className="font-medium tabular-nums text-jh-ink">{money(shown.costUsd)}</span> · {calls(shown.calls)}</p>
      </div>
      <div role="img" aria-label={`Cost per day from ${fmtDate(days[0].day)} to ${fmtDate(days[days.length - 1].day)}. Highest: ${money(peak.costUsd)} on ${fmtDate(peak.day)}.`} className="mt-3 flex h-36 items-stretch border-b border-jh-line-2" onPointerLeave={() => setOver(null)}>
        {days.map((d) => (
          <div key={d.day} className="flex min-w-0 flex-1 items-end px-px" onPointerEnter={() => setOver(d.day)}>
            <div className={`mx-auto w-full max-w-10 rounded-t-[2px] transition-colors duration-200 ease-out ${over && over !== d.day ? "bg-jh-mute-2" : "bg-jh-ink"}`} style={{ height: peak.costUsd > 0 && d.costUsd > 0 ? `max(2px, ${(d.costUsd / peak.costUsd) * 100}%)` : 0 }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-jh-mute" aria-hidden><span>{fmtDate(days[0].day)}</span>{days.length > 2 && <span>{fmtDate(middle.day)}</span>}<span>{fmtDate(days[days.length - 1].day)}</span></div>
      <details className="mt-3">
        <summary className="quiet w-fit cursor-pointer">Show daily figures</summary>
        <table className="mt-3 w-full max-w-md text-sm">
          <thead><tr><Th>Day (UTC)</Th><Th right>Calls</Th><Th right>Cost</Th></tr></thead>
          <tbody className="divide-y divide-jh-line border-t border-jh-line">
            {days.filter((d) => d.calls > 0).reverse().map((d) => <tr key={d.day}><td className="py-2 text-jh-body">{fmtDate(d.day)}</td><Num>{d.calls.toLocaleString()}</Num><Num strong>{money(d.costUsd)}</Num></tr>)}
          </tbody>
        </table>
      </details>
    </div>
  );
}

const Th = ({ children, right, className = "" }: { children: ReactNode; right?: boolean; className?: string }) => <th scope="col" className={`whitespace-nowrap pb-2 text-xs font-medium text-jh-mute ${right ? "pl-4 text-right" : "text-left"} ${className}`}>{children}</th>;
const Num = ({ children, strong, className = "" }: { children: ReactNode; strong?: boolean; className?: string }) => <td className={`whitespace-nowrap py-2 pl-4 text-right align-top font-mono text-sm tabular-nums ${strong ? "font-semibold text-jh-ink" : "text-jh-body"} ${className}`}>{children}</td>;

const FOLD = 8;
/** Where the cost went, highest first. A row opens to its tokens, and to whatever `detail` adds. */
function Breakdown({ title, keyLabel, rows, total, detail }: { title: string; keyLabel: string; rows: UsageBucket[]; total: number; detail?: (b: UsageBucket) => ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, FOLD);
  const opened = (b: UsageBucket) => (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
        {[["Share of cost", shareLabel(b.costUsd, total), "sm:hidden"], ["Average a call", moneyExact(b.calls ? b.costUsd / b.calls : 0), "sm:hidden"], ["Exact cost", moneyExact(b.costUsd)], ["Last call", when(b.lastAt)], ["Web searches", b.webSearches.toLocaleString()], ["Input tokens", tokens(b.inputTokens)], ["Output tokens", tokens(b.outputTokens)], ["Cache reads", tokens(b.cacheReadTokens)]].map(([label, value, only]) => (
          <div key={label} className={only}><dt className="text-xs text-jh-mute">{label}</dt><dd className="text-sm font-medium tabular-nums text-jh-ink">{value}</dd></div>
        ))}
      </dl>
      {detail?.(b)}
    </div>
  );
  return (
    <section className="space-y-3" aria-label={`Cost ${title.toLowerCase()}`}>
      <SectionHeading count={rows.length}>{title}</SectionHeading>
      <table className="w-full table-fixed text-sm">
        <thead><tr><Th>{keyLabel}</Th><Th right className="hidden w-20 sm:table-cell">Share</Th><Th right className="w-16 sm:w-20">Calls</Th><Th right className="hidden w-28 sm:table-cell">Avg a call</Th><Th right className="w-24 sm:w-28">Cost</Th></tr></thead>
        <tbody className="border-t border-jh-line">
          {shown.map((b) => {
            const isOpen = open === b.key;
            return (
              <Fragment key={b.key}>
                <tr className="cursor-pointer border-b border-jh-line transition-colors duration-200 ease-out hover:bg-jh-mist/60" onClick={() => setOpen(isOpen ? null : b.key)}>
                  <td className="py-2">
                    <button type="button" aria-expanded={isOpen} className="flex w-full min-w-0 items-center gap-1.5 text-left">
                      <ChevronRight className={`h-4 w-4 shrink-0 text-jh-mute ${isOpen ? "rotate-90" : ""}`} strokeWidth={1.5} aria-hidden />
                      <span className="min-w-0 font-display text-sm font-semibold text-jh-ink [overflow-wrap:anywhere] sm:truncate sm:text-ui">{b.label}</span>
                    </button>
                    <div className="pb-1 pl-[22px]"><ShareBar part={b.costUsd} total={total} /></div>
                  </td>
                  <Num className="hidden sm:table-cell">{shareLabel(b.costUsd, total)}</Num>
                  <Num>{b.calls.toLocaleString()}</Num>
                  <Num className="hidden sm:table-cell">{moneyExact(b.calls ? b.costUsd / b.calls : 0)}</Num>
                  <Num strong>{money(b.costUsd)}</Num>
                </tr>
                {/* Two columns are hidden on a phone, so the opened row spans three there and five from sm up. */}
                {isOpen && <tr className="border-b border-jh-line sm:hidden"><td colSpan={3} className="py-4 pl-[22px]">{opened(b)}</td></tr>}
                {isOpen && <tr className="hidden border-b border-jh-line sm:table-row"><td colSpan={5} className="py-4 pl-[22px]">{opened(b)}</td></tr>}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {rows.length > FOLD && <button type="button" className="quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${rows.length}`}</button>}
    </section>
  );
}
