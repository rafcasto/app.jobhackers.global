"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronRight, Plus, Sparkles } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import Segmented from "@/components/shell/Segmented";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { funnelCounts } from "@/lib/pipeline/funnel";
import { daysBetween } from "@/lib/pipeline/cadence";
import { STAGES, STAGE_LABEL, isExit, stageOf, type Stage } from "@/lib/pipeline/stages";
import type { Application } from "@/lib/pipeline/types";
import { EmptyState, Mono, ScoreMark, StatePill, SectionHeading, TriageMark } from "./shared";
import ApplicationSheet from "./ApplicationSheet";
import AddApplicationSheet from "./AddApplicationSheet";
import EvaluateSheet from "./EvaluateSheet";

type Filter = "all" | "active" | "them" | "me" | "left";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" }, { key: "active", label: "Active" }, { key: "them", label: "Waiting on them" }, { key: "me", label: "Waiting on me" }, { key: "left", label: "Left the funnel" },
];

// Not a kanban: a stage strip for the counts (inbox and evaluated before the funnel, then career-ops'
// six funnel stages), a Segmented for the filter, and the one list grouped by stage.
export default function TrackerView() {
  const p = usePipeline();
  const [filter, setFilter] = useState<Filter>("all");
  const [stage, setStage] = useState<Stage | null>(null);
  // ?open=<id> — a link straight to one row (the extension lands here after "Evaluate").
  const [open, setOpen] = useState<string | null>(useSearchParams().get("open"));
  const [adding, setAdding] = useState(false);
  const [evaluating, setEvaluating] = useState(false);

  const counts = useMemo(() => funnelCounts(p.applications, p.events), [p.applications, p.events]);
  // The strip counts rows by where they are now, not cumulatively — that is the Dashboard's job.
  const byStage = useMemo(() => { const m = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>; for (const a of p.applications) { const s = stageOf(a.state); if (s) m[s] += 1; } return m; }, [p.applications]);
  const rows = useMemo(() => {
    let list = p.applications;
    if (filter === "active") list = list.filter((a) => !isExit(a.state) && a.state !== "hired");
    if (filter === "them") list = list.filter((a) => a.state === "applied" || a.state === "assessment" || a.state === "interview");
    if (filter === "me") list = list.filter((a) => a.state === "evaluated" || a.state === "speculative" || a.state === "responded" || a.state === "offer" || a.state === "discovered");
    if (filter === "left") list = list.filter((a) => isExit(a.state));
    if (stage) list = list.filter((a) => stageOf(a.state) === stage);
    return [...list].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.stateAt.localeCompare(a.stateAt));
  }, [p.applications, filter, stage]);

  const grouped = useMemo(() => {
    const g = new Map<string, Application[]>();
    for (const a of rows) { const k = isExit(a.state) ? "left" : (stageOf(a.state) ?? "discovered"); (g.get(k) ?? g.set(k, []).get(k)!).push(a); }
    const order = [...STAGES.slice().reverse(), "left"];
    return order.filter((k) => g.has(k)).map((k) => ({ key: k, label: k === "left" ? "Left the funnel" : STAGE_LABEL[k as Stage], items: g.get(k)! }));
  }, [rows]);

  const openApp = open ? p.applications.find((a) => a.id === open) ?? null : null;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="JobHacking" title="Tracker" intro="From the inbox to the offer. Rows, not cards — a stage is a heading, a side exit is a footnote."
        actions={<>
          <button type="button" onClick={() => setAdding(true)} className="btn-secondary btn-sm"><Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Add application</button>
          <button type="button" onClick={() => setEvaluating(true)} className="btn-primary btn-sm"><Sparkles className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Evaluate a posting</button>
        </>} />

      {/* Stage strip */}
      <ol className="grid grid-cols-4 gap-2 sm:grid-cols-8" aria-label="Applications by stage">
        {STAGES.map((s) => {
          const active = stage === s;
          return (
            <li key={s}>
              <button type="button" onClick={() => setStage(active ? null : s)} aria-pressed={active}
                className={`flex w-full flex-col items-start gap-1 rounded-sm px-3 py-2 text-left transition-colors duration-200 ease-out ${active ? "bg-jh-mist" : "hover:bg-jh-mist/60"}`}>
                <span className="font-display text-2xl font-semibold leading-none text-jh-ink tabular-nums">{byStage[s]}</span>
                <span className="section-label truncate">{STAGE_LABEL[s]}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="text-xs text-jh-mute">Left the funnel: <Mono>{counts.exits.rejected}</Mono> rejected · <Mono>{counts.exits.discarded}</Mono> discarded · <Mono>{counts.exits.skip}</Mono> skipped. Skipped rows never enter it.</p>

      <Segmented items={FILTERS} value={filter} onChange={setFilter} fill label="Filter applications" />

      {p.loading ? <p className="text-jh-mute animate-pulse">Loading…</p> : p.applications.length === 0 ? (
        <div className="card p-5">
          <EmptyState title="No applications yet" body="Paste the posting you were about to apply to tonight and let the evaluation tell you whether it's worth it." action={<button type="button" onClick={() => setEvaluating(true)} className="btn-secondary btn-sm">Evaluate a posting</button>} />
        </div>
      ) : rows.length === 0 ? (
        <div className="card p-5"><EmptyState title="Nothing here" body="No application matches this filter." /></div>
      ) : (
        <div className="space-y-8">
          {grouped.map((g) => (
            <section key={g.key} className="space-y-3" aria-label={g.label}>
              <SectionHeading count={g.items.length}>{g.label}</SectionHeading>
              <ol className="rows">
                {g.items.map((a) => <Row key={a.id} app={a} today={p.today} onOpen={() => setOpen(a.id)} />)}
              </ol>
            </section>
          ))}
        </div>
      )}

      {openApp && <ApplicationSheet app={openApp} pipeline={p} onClose={() => setOpen(null)} />}
      {adding && <AddApplicationSheet uid={p.uid!} today={p.today} onClose={() => setAdding(false)} />}
      {evaluating && <EvaluateSheet pipeline={p} onClose={() => setEvaluating(false)} onSaved={(id) => setOpen(id)} />}
    </div>
  );
}

function Row({ app, today, onOpen }: { app: Application; today: string; onOpen: () => void }) {
  const inStage = daysBetween(app.stateAt, today);
  return (
    <li>
      <button type="button" onClick={onOpen} className="row w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] text-left transition-colors duration-200 ease-out hover:bg-jh-mist/60 focus-visible:bg-jh-mist/60 -mx-2 px-2 rounded-sm">
        <span className="pt-0.5 text-right">{typeof app.score === "number" ? <ScoreMark score={app.score} /> : <TriageMark app={app} />}</span>
        <span className="min-w-0">
          <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{app.company} <span className="font-body text-sm font-normal text-jh-mute">— {app.role}</span></span>
          <span className="block truncate text-sm text-jh-mute">{app.state === "discovered" && app.triage ? `first pass: ${app.triage.reason}` : app.state === "discovered" && app.triageStatus === "pending" ? "first pass running…" : app.state === "discovered" && app.triageStatus === "error" ? `first pass didn't run — ${app.triageError ?? "open the row"}` : [app.industry, app.source].filter(Boolean).join(" · ")}</span>
        </span>
        <span className="flex items-center gap-3">
          <span className="hidden sm:inline"><StatePill state={app.state} /></span>
          <Mono className="whitespace-nowrap">{inStage} d</Mono>
          <ChevronRight className="h-4 w-4 text-jh-mute-2" aria-hidden />
        </span>
      </button>
    </li>
  );
}
