"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Scale, Sparkles } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import Segmented from "@/components/shell/Segmented";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { funnelCounts } from "@/lib/pipeline/funnel";
import { STAGES, STAGE_LABEL, isExit, stageOf, type Stage } from "@/lib/pipeline/stages";
import type { Application } from "@/lib/pipeline/types";
import { EmptyState, Mono, SectionHeading } from "./shared";
import PipelineRow from "./PipelineRow";
import InboxView, { useInboxCandidates } from "./InboxView";
import { useAuth } from "@/components/AuthProvider";
import AddApplicationSheet from "./AddApplicationSheet";
import { appHref } from "@/lib/pipeline/routes";

type View = "inbox" | "tracked";
/** The tracked stages: everything but the inbox, which has its own tab. */
const TRACKED_STAGES = STAGES.filter((s) => s !== "discovered");
type Filter = "all" | "active" | "them" | "me" | "left";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" }, { key: "active", label: "Active" }, { key: "them", label: "Waiting on them" }, { key: "me", label: "Waiting on me" }, { key: "left", label: "Left the funnel" },
];

// career-ops' Pipeline (web /pipeline): the inbox (data/pipeline.md — what the scan found and triage passed or left
// for review) and the tracked applications (data/applications.md). Tracked is not a kanban: a stage strip for the
// counts (evaluated, then career-ops' six funnel stages), a Segmented for the filter, one list grouped by stage.
export default function TrackerView() {
  const p = usePipeline();
  const [filter, setFilter] = useState<Filter>("all");
  const [stage, setStage] = useState<Stage | null>(null);
  const router = useRouter();
  // ?open=<id> — the old link straight to one row (the extension and Capture still send it): now the row's own page.
  const params = useSearchParams();
  const open = params.get("open");
  const { user } = useAuth();
  const { review } = useInboxCandidates(user?.uid);
  const inboxCount = useMemo(() => p.applications.filter((a) => a.state === "discovered").length + review.length, [p.applications, review]);
  const tabParam = params.get("tab");
  const [view, setView] = useState<View | null>(tabParam === "tracked" || tabParam === "inbox" ? tabParam : null);
  // Default: the inbox when something waits there, else the tracked applications.
  const shown: View = view ?? (inboxCount > 0 ? "inbox" : "tracked");
  useEffect(() => { if (open) router.replace(appHref(open)); }, [open, router]);
  const [adding, setAdding] = useState(false);

  const counts = useMemo(() => funnelCounts(p.applications, p.events), [p.applications, p.events]);
  // The strip counts rows by where they are now, not cumulatively — that is the Dashboard's job.
  const byStage = useMemo(() => { const m = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>; for (const a of p.applications) { const s = stageOf(a.state); if (s) m[s] += 1; } return m; }, [p.applications]);
  const tracked = useMemo(() => p.applications.filter((a) => a.state !== "discovered"), [p.applications]);
  const rows = useMemo(() => {
    let list = tracked;
    if (filter === "active") list = list.filter((a) => !isExit(a.state) && a.state !== "hired");
    if (filter === "them") list = list.filter((a) => a.state === "applied" || a.state === "assessment" || a.state === "interview");
    if (filter === "me") list = list.filter((a) => a.state === "evaluated" || a.state === "speculative" || a.state === "responded" || a.state === "offer");
    if (filter === "left") list = list.filter((a) => isExit(a.state));
    if (stage) list = list.filter((a) => stageOf(a.state) === stage);
    return [...list].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.stateAt.localeCompare(a.stateAt));
  }, [tracked, filter, stage]);

  const grouped = useMemo(() => {
    const g = new Map<string, Application[]>();
    for (const a of rows) { const k = isExit(a.state) ? "left" : (stageOf(a.state) ?? "evaluated"); (g.get(k) ?? g.set(k, []).get(k)!).push(a); }
    const order = [...TRACKED_STAGES.slice().reverse(), "left"];
    return order.filter((k) => g.has(k)).map((k) => ({ key: k, label: k === "left" ? "Left the funnel" : STAGE_LABEL[k as Stage], items: g.get(k)! }));
  }, [rows]);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="JobHacking" title="Pipeline" intro={p.loading ? "Your inbox and your tracked applications." : `${inboxCount} in inbox · ${tracked.length} tracked`}
        actions={<>
          <Link href="/pipeline/compare" className="btn-secondary btn-sm"><Scale className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Compare</Link>
          <button type="button" onClick={() => setAdding(true)} className="btn-secondary btn-sm"><Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Add application</button>
          <Link href="/pipeline/new" className="btn-primary btn-sm"><Sparkles className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Evaluate a posting</Link>
        </>} />

      <Segmented items={[{ key: "inbox" as View, label: "Inbox", badge: inboxCount ? { n: inboxCount } : undefined }, { key: "tracked" as View, label: "Tracked applications", badge: tracked.length ? { n: tracked.length } : undefined }]} value={shown} onChange={setView} fill label="Pipeline views" />

      {shown === "inbox" ? <InboxView p={p} review={review} /> : <>
      {/* Stage strip */}
      <ol className="grid grid-cols-4 gap-2 sm:grid-cols-7" aria-label="Applications by stage">
        {TRACKED_STAGES.map((s) => {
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

      {p.loading ? <p className="text-jh-mute animate-pulse">Loading…</p> : tracked.length === 0 ? (
        <div className="card p-5">
          <EmptyState title="No tracked applications yet" body="Evaluate a posting from your inbox, or paste the one you were about to apply to tonight and let the evaluation tell you whether it's worth it." action={<Link href="/pipeline/new" className="btn-secondary btn-sm">Evaluate a posting</Link>} />
        </div>
      ) : rows.length === 0 ? (
        <div className="card p-5"><EmptyState title="Nothing here" body="No application matches this filter." /></div>
      ) : (
        <div className="space-y-8">
          {grouped.map((g) => (
            <section key={g.key} className="space-y-3" aria-label={g.label}>
              <SectionHeading count={g.items.length}>{g.label}</SectionHeading>
              <ol className="rows">
                {g.items.map((a) => <PipelineRow key={a.id} app={a} today={p.today} />)}
              </ol>
            </section>
          ))}
        </div>
      )}
      </>}

      {adding && <AddApplicationSheet uid={p.uid!} today={p.today} onClose={() => setAdding(false)} />}
    </div>
  );
}
