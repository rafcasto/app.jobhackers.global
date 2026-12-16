import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { daysBetween } from "@/lib/pipeline/cadence";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { nextStepFor } from "@/lib/pipeline/nextStep";
import { Mono, ScoreMark, StatePill, TriageMark } from "./shared";
import { fmtReportNum } from "@/lib/pipeline/reportLabel";
import { runBadge } from "@/lib/pipeline/evaluationRunState";
import CompanyLogo from "@/components/shell/CompanyLogo";
import MarketTag, { marketStripe } from "./MarketTag";

/** One application on the Pipeline — in the inbox (with its triage line) or tracked. Selectable when `onToggle` is given. */
export default function PipelineRow({ app, today, selected, onToggle, focused, next }: { app: Application; today: string; selected?: boolean; onToggle?: () => void; focused?: boolean; next?: string }) {
  const inStage = daysBetween(app.stateAt, today);
  const inbox = app.state === "discovered";
  const sub = inbox && app.triage ? `quick score: ${app.triage.reason}`
    : inbox && app.triageStatus === "pending" ? "quick score running…"
    : inbox && app.triageStatus === "error" ? `quick score didn't run — ${app.triageError ?? "open the row"}`
    : [next ?? nextStepFor(app), app.industry].filter(Boolean).join(" · ");
  // A server evaluation out of sight (running, a question, a report to review, failed) says so first.
  const run = runBadge(app.evaluationRun);
  const link = (
    <Link href={appHref(app.id)} className={`row w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] text-left transition-colors duration-200 ease-out hover:bg-jh-mist/60 focus-visible:bg-jh-mist/60 -mx-2 px-2 rounded-sm border-l-[3px] ${marketStripe(app)} ${focused ? "bg-jh-mist" : ""}`}>
      <span className="pt-0.5 text-right">{typeof app.score === "number" ? <ScoreMark score={app.score} /> : <TriageMark app={app} />}</span>
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-2 truncate font-display text-ui font-semibold text-jh-ink"><CompanyLogo name={app.company} size={18} /><span className="truncate">{app.company} <span className="font-body text-sm font-normal text-jh-mute">— {app.role}</span></span></span>
        <span className="flex min-w-0 items-center gap-2 text-sm text-jh-mute"><MarketTag app={app} className="shrink-0 max-w-[45%]" />{run && <span className={`shrink-0 ${run === "Evaluating…" ? "animate-pulse text-jh-ink" : "text-jh-red"}`}>{run}</span>}{sub && <span className="truncate">{sub}</span>}</span>
      </span>
      <span className="flex items-center gap-3">
        {typeof app.reportNum === "number" && <Mono className="hidden text-jh-mute md:inline" title="Report number">{fmtReportNum(app.reportNum)}</Mono>}
        <span className="hidden sm:inline"><StatePill state={app.state} /></span>
        <Mono className="whitespace-nowrap">{inStage} d</Mono>
        <ChevronRight className="h-4 w-4 text-jh-mute-2" aria-hidden />
      </span>
    </Link>
  );
  if (!onToggle) return <li>{link}</li>;
  return (
    <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] items-center">
      <input type="checkbox" checked={!!selected} onChange={onToggle} aria-label={`Select ${app.company}, ${app.role}`} />
      {link}
    </li>
  );
}
