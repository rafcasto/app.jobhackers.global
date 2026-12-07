import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { daysBetween } from "@/lib/pipeline/cadence";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { Mono, ScoreMark, StatePill, TriageMark } from "./shared";

/** One application on the Pipeline — in the inbox (with its triage line) or tracked. */
export default function PipelineRow({ app, today }: { app: Application; today: string }) {
  const inStage = daysBetween(app.stateAt, today);
  const inbox = app.state === "discovered";
  const sub = inbox && app.triage ? `triage: ${app.triage.reason}`
    : inbox && app.triageStatus === "pending" ? "triage running…"
    : inbox && app.triageStatus === "error" ? `triage didn't run — ${app.triageError ?? "open the row"}`
    : [app.industry, app.source].filter(Boolean).join(" · ");
  return (
    <li>
      <Link href={appHref(app.id)} className="row w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] text-left transition-colors duration-200 ease-out hover:bg-jh-mist/60 focus-visible:bg-jh-mist/60 -mx-2 px-2 rounded-sm">
        <span className="pt-0.5 text-right">{typeof app.score === "number" ? <ScoreMark score={app.score} /> : <TriageMark app={app} />}</span>
        <span className="min-w-0">
          <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{app.company} <span className="font-body text-sm font-normal text-jh-mute">— {app.role}</span></span>
          <span className="block truncate text-sm text-jh-mute">{sub}</span>
        </span>
        <span className="flex items-center gap-3">
          <span className="hidden sm:inline"><StatePill state={app.state} /></span>
          <Mono className="whitespace-nowrap">{inStage} d</Mono>
          <ChevronRight className="h-4 w-4 text-jh-mute-2" aria-hidden />
        </span>
      </Link>
    </li>
  );
}
