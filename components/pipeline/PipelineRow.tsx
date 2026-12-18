import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { nextStepFor } from "@/lib/pipeline/nextStep";
import { ScoreMark, StatePill, TriageMark } from "./shared";
import { runBadge } from "@/lib/pipeline/evaluationRunState";
import MarketTag, { marketStripe } from "./MarketTag";

/** One application on the Pipeline — in the inbox (with its triage line) or tracked. Selectable when `onToggle` is given. */
/** `showState={false}`: the list already names the status above the rows (a status heading or the chosen status). */
export default function PipelineRow({ app, selected, onToggle, focused, next, showState = true }: { app: Application; today: string; selected?: boolean; onToggle?: () => void; focused?: boolean; next?: string; showState?: boolean }) {
  const inbox = app.state === "discovered";
  const sub = inbox && app.triage ? `quick score: ${app.triage.reason}`
    : inbox && app.triageStatus === "pending" ? "quick score running…"
    : inbox && app.triageStatus === "error" ? `quick score didn't run — ${app.triageError ?? "open the row"}`
    : next ?? nextStepFor(app);
  // A server evaluation out of sight (running, a question, a report to review, failed) says so first.
  const run = runBadge(app.evaluationRun);
  // The mockup's row: score · company and role, then the market tag and the next step · status · ›. The rest (report
  // number, days in stage, industry, dates) lives on the row's own page.
  const link = (
    <Link href={appHref(app.id)} className={`row w-full ${showState ? "grid-cols-[2.5rem_minmax(0,1fr)_auto_auto]" : "grid-cols-[2.5rem_minmax(0,1fr)_auto]"} items-center py-3 -mx-3 px-3 text-left rounded-l-none rounded-r-sm border-l-[3px] transition-colors duration-200 ease-out hover:bg-jh-mist focus-visible:bg-jh-mist ${marketStripe(app)} ${focused ? "bg-jh-mist" : ""}`}>
      <span>{typeof app.score === "number" ? <ScoreMark score={app.score} /> : <TriageMark app={app} />}</span>
      <span className="min-w-0">
        <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{app.company} <span className="font-body text-sm font-normal text-jh-mute">· {app.role}</span></span>
        <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-jh-mute">
          <MarketTag app={app} quiet={!showState} className="max-w-full" />
          {run ? <span className={`truncate ${run === "Evaluating…" ? "animate-pulse text-jh-ink" : "text-jh-red"}`}>{run}</span>
            : sub && <span className="min-w-0 truncate">{sub}</span>}
        </span>
      </span>
      {showState && <span className="hidden sm:inline"><StatePill state={app.state} /></span>}
      <ChevronRight className="h-4 w-4 text-jh-mute-2" aria-hidden />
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
