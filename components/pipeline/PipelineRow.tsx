import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { nextStepFor } from "@/lib/pipeline/nextStep";
import { ScoreMark, StatePill, TriageMark } from "./shared";
import { runBadge } from "@/lib/pipeline/evaluationRunState";
import MarketTag, { marketStripe } from "./MarketTag";
import { useText } from "@/components/text/TextProvider";
import { BOARD_TEXT } from "@/lib/text/board";

/** One application on the Pipeline — in the inbox (with its triage line) or tracked. Selectable when `onToggle` is given. */
/** `showState={false}`: the list already names the status above the rows (a status heading or the chosen status). */
/** `actions`: buttons beside a selectable row (the inbox's Evaluate · Skip), outside its link. */
export default function PipelineRow({ app, selected, onToggle, focused, next, showState = true, actions }: { app: Application; today: string; selected?: boolean; onToggle?: () => void; focused?: boolean; next?: string; showState?: boolean; actions?: ReactNode }) {
  const tx = useText(BOARD_TEXT);
  const inbox = app.state === "discovered";
  const sub = inbox && app.triage ? `quick score: ${app.triage.reason}`
    : inbox && app.triageStatus === "pending" ? "quick score running…"
    : inbox && app.triageStatus === "error" ? `quick score didn't run — ${app.triageError ?? "open the row"}`
    : next ?? nextStepFor(app);
  // A server evaluation out of sight (running, a question, a report to review, failed) says so first.
  const run = runBadge(app.evaluationRun);
  // The mockup's row: score · company and role, then the market tag and the next step · status · ›. The rest (report
  // number, days in stage, industry, dates) lives on the row's own page.
  // The market stripe and hover wrap the whole row. A selectable row carries them on the <li>, so its checkbox sits
  // inside the stripe with the row, not outside it.
  const stripe = `border-l-[3px] ${marketStripe(app)} rounded-l-none rounded-r-sm transition-colors duration-200 ease-out hover:bg-jh-mist`;
  const cols = showState ? "grid-cols-[2.5rem_minmax(0,1fr)_auto_auto]" : "grid-cols-[2.5rem_minmax(0,1fr)_auto]";
  const link = (
    <Link href={appHref(app.id)} className={`row w-full ${cols} items-center py-3 text-left ${onToggle ? "" : `-mx-3 px-3 focus-visible:bg-jh-mist ${stripe} ${focused ? "bg-jh-mist" : ""}`}`}>
      <span>{typeof app.score === "number" ? <ScoreMark score={app.score} /> : <TriageMark app={app} />}</span>
      <span className="min-w-0">
        <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{app.company} <span className="font-body text-sm font-normal text-jh-mute">· {app.role}</span></span>
        <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-jh-mute">
          <MarketTag app={app} quiet={!showState} className="max-w-full" />
          {inbox && app.source === "gambit" && <span className="pill-neutral whitespace-nowrap">{tx("board.row.pitch-no-posting")}</span>}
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
    // The stripe sits on a wrapper, not on the <li>: the list's divide-y recolours every <li> border after the first.
    <li>
      <div className={`-mx-3 grid ${actions ? "grid-cols-[1.75rem_minmax(0,1fr)_auto] gap-x-2" : "grid-cols-[1.75rem_minmax(0,1fr)]"} items-center px-3 has-[:focus-visible]:bg-jh-mist ${stripe} ${focused || selected ? "bg-jh-mist" : ""}`}>
        <input type="checkbox" checked={!!selected} onChange={onToggle} aria-label={`Select ${app.company}, ${app.role}`} />
        {link}
        {actions && <span className="flex items-center gap-3">{actions}</span>}
      </div>
    </li>
  );
}
