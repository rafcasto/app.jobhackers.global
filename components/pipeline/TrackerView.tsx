"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, Plus, Scale, Sparkles, X } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import Segmented from "@/components/shell/Segmented";
import { createDoc, patchDoc, paths } from "@/lib/firestore/db";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { funnelCounts } from "@/lib/pipeline/funnel";
import { STAGES, STAGE_LABEL, STATES, STATE_LABEL, isExit, stageOf, type ApplicationState, type Stage } from "@/lib/pipeline/stages";
import type { Application } from "@/lib/pipeline/types";
import { SCORE_FLOORS, VIEWS_STORAGE_KEY, parseViews, removeView, trackerCsv, trackerCsvFilename, upsertView, type PipelineView } from "@/lib/pipeline/pipelineTools";
import { useLocalPref } from "@/lib/pipeline/localPref";
import { EmptyState, Mono, SectionHeading } from "./shared";
import PipelineRow from "./PipelineRow";
import InboxView, { useInboxCandidates } from "./InboxView";
import { useAuth } from "@/components/AuthProvider";
import AddApplicationSheet from "./AddApplicationSheet";
import SponsorSweep from "./SponsorSweep";
import { appHref } from "@/lib/pipeline/routes";

type View = "inbox" | "tracked";
/** The tracked stages: everything but the inbox, which has its own tab. */
const TRACKED_STAGES = STAGES.filter((s) => s !== "discovered");
type Filter = "all" | "active" | "them" | "me" | "left";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" }, { key: "active", label: "Active" }, { key: "them", label: "Waiting on them" }, { key: "me", label: "Waiting on me" }, { key: "left", label: "Left the funnel" },
];
const isFilter = (v: string): v is Filter => FILTERS.some((f) => f.key === v);
/** The statuses a tracked row can be set to in bulk (the inbox has its own tab). */
const BULK_STATES = STATES.filter((s) => s !== "discovered");

// career-ops' Pipeline (web /pipeline): the inbox (data/pipeline.md — what the scan found and triage passed or left
// for review) and the tracked applications (data/applications.md). Tracked: a stage strip for the counts, a filter,
// search and a score floor, saved views, CSV download, and status changes for the selected rows — upstream's
// pipeline-view, as rows grouped by stage rather than a table.
export default function TrackerView() {
  const p = usePipeline();
  const [filter, setFilter] = useState<Filter>("all");
  const [stage, setStage] = useState<Stage | null>(null);
  const [q, setQ] = useState("");
  const [min, setMin] = useState<number | null>(null);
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

  // Saved views (pipeline-views.mjs): kept in this browser, at most eight.
  const [views, setViews] = useLocalPref<PipelineView[]>(VIEWS_STORAGE_KEY, parseViews, (v) => JSON.stringify(v));
  const [viewName, setViewName] = useState("");
  const [viewError, setViewError] = useState<string | null>(null);
  const applyView = (v: PipelineView) => { setFilter(isFilter(v.filter) ? v.filter : "all"); setStage((TRACKED_STAGES as readonly string[]).includes(v.stage ?? "") ? (v.stage as Stage) : null); setQ(v.q); setMin(v.min); };
  const saveView = () => {
    if (!viewName.trim()) { setViewError("Name the view first."); return; }
    const next = upsertView(views, { name: viewName, filter, stage, q, min });
    if (!next) { setViewError("Remove a view first."); return; }
    setViews(next); setViewName(""); setViewError(null);
  };

  // Selection and bulk status (upstream: "Status for selected applications").
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkNote, setBulkNote] = useState<string | null>(null);
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const counts = useMemo(() => funnelCounts(p.applications, p.events), [p.applications, p.events]);
  // The strip counts rows by where they are now, not cumulatively — that is Analytics' job.
  const byStage = useMemo(() => { const m = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>; for (const a of p.applications) { const s = stageOf(a.state); if (s) m[s] += 1; } return m; }, [p.applications]);
  const tracked = useMemo(() => p.applications.filter((a) => a.state !== "discovered"), [p.applications]);
  const rows = useMemo(() => {
    let list = tracked;
    if (filter === "active") list = list.filter((a) => !isExit(a.state) && a.state !== "hired");
    if (filter === "them") list = list.filter((a) => a.state === "applied" || a.state === "assessment" || a.state === "interview");
    if (filter === "me") list = list.filter((a) => a.state === "evaluated" || a.state === "speculative" || a.state === "responded" || a.state === "offer");
    if (filter === "left") list = list.filter((a) => isExit(a.state));
    if (stage) list = list.filter((a) => stageOf(a.state) === stage);
    if (min !== null) list = list.filter((a) => typeof a.score === "number" && a.score >= min);
    const needle = q.trim().toLowerCase();
    if (needle) list = list.filter((a) => `${a.company} ${a.role}`.toLowerCase().includes(needle));
    return [...list].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.stateAt.localeCompare(a.stateAt));
  }, [tracked, filter, stage, min, q]);
  const selectedRows = rows.filter((a) => selected.has(a.id));

  const grouped = useMemo(() => {
    const g = new Map<string, Application[]>();
    for (const a of rows) { const k = isExit(a.state) ? "left" : (stageOf(a.state) ?? "evaluated"); (g.get(k) ?? g.set(k, []).get(k)!).push(a); }
    const order = [...TRACKED_STAGES.slice().reverse(), "left"];
    return order.filter((k) => g.has(k)).map((k) => ({ key: k, label: k === "left" ? "Left the funnel" : STAGE_LABEL[k as Stage], items: g.get(k)! }));
  }, [rows]);

  function downloadCsv() {
    const blob = new Blob([trackerCsv(rows)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = trackerCsvFilename("tracked", new Date()); a.click();
    URL.revokeObjectURL(a.href);
  }

  async function setStatusFor(state: ApplicationState) {
    if (!p.uid || selectedRows.length === 0) return;
    setBulkBusy(true); setBulkNote(null);
    const failed: string[] = [];
    for (const a of selectedRows) {
      if (a.state === state) continue;
      try {
        await createDoc(paths.statusEvents(p.uid), { applicationId: a.id, from: a.state, to: state, at: p.today, source: "web", note: "Status set for selected applications" });
        await patchDoc(paths.application(p.uid, a.id), { state, stateAt: p.today, ...(state === "applied" && !a.appliedAt ? { appliedAt: p.today } : {}) });
      } catch { failed.push(a.company); }
    }
    setBulkBusy(false); setSelected(new Set());
    setBulkNote(failed.length ? `${failed.length} not saved: ${failed.join(", ")}` : `Saved as ${STATE_LABEL[state]}.`);
  }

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

      <div className="flex flex-wrap items-center gap-2">
        <input type="search" className="field h-9 min-w-[12rem] flex-1 py-0 text-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company or role…" aria-label="Search applications" />
        <select className="field h-9 w-auto py-0 text-sm" value={min ?? ""} onChange={(e) => setMin(e.target.value ? Number(e.target.value) : null)} aria-label="Minimum score">
          <option value="">Any score</option>
          {SCORE_FLOORS.map((f) => <option key={f} value={f}>score ≥ {f}</option>)}
        </select>
        <button type="button" onClick={downloadCsv} disabled={rows.length === 0} className="btn-secondary btn-sm"><Download className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Download CSV</button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {views.map((v) => (
          <span key={v.name} className="inline-flex items-center gap-1 rounded-pill bg-jh-mist px-3 py-1">
            <button type="button" onClick={() => applyView(v)} className="text-jh-ink">{v.name}</button>
            <button type="button" onClick={() => setViews(removeView(views, v.name))} aria-label={`Remove view ${v.name}`} className="text-jh-mute hover:text-jh-red"><X className="h-3 w-3" aria-hidden /></button>
          </span>
        ))}
        <input className="field h-8 w-40 py-0 text-sm" value={viewName} onChange={(e) => setViewName(e.target.value)} placeholder="View name" aria-label="View name" maxLength={40} />
        <button type="button" onClick={saveView} className="quiet text-sm">Save view</button>
        {viewError && <span className="text-jh-red">{viewError}</span>}
        <span className="text-xs text-jh-mute">This view stays in this browser.</span>
      </div>

      {selectedRows.length > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-sm border border-jh-line bg-white p-2 text-sm shadow-sm" role="region" aria-label="Status for selected applications">
          <span className="text-jh-ink"><Mono>{selectedRows.length}</Mono> selected</span>
          <select className="field h-8 w-auto py-0 text-sm" defaultValue="" disabled={bulkBusy} onChange={(e) => { if (e.target.value) void setStatusFor(e.target.value as ApplicationState); e.target.value = ""; }} aria-label="Set status…">
            <option value="" disabled>{bulkBusy ? "Saving…" : "Set status…"}</option>
            {BULK_STATES.map((s) => <option key={s} value={s}>{STATE_LABEL[s]}</option>)}
          </select>
          <button type="button" onClick={() => setSelected(new Set())} className="quiet text-sm">Clear</button>
        </div>
      )}
      {bulkNote && <p className="text-sm text-jh-mute" role="status">{bulkNote}</p>}

      {p.loading ? <p className="text-jh-mute animate-pulse">Loading…</p> : tracked.length === 0 ? (
        <div className="card p-5">
          <EmptyState title="No tracked applications yet" body="Evaluate a posting from your inbox, or paste the one you were about to apply to tonight and let the evaluation tell you whether it's worth it." action={<Link href="/pipeline/new" className="btn-secondary btn-sm">Evaluate a posting</Link>} />
        </div>
      ) : rows.length === 0 ? (
        <div className="card p-5"><EmptyState title="Nothing here" body="No application matches this filter." /></div>
      ) : (
        <div className="space-y-8">
          <p className="text-xs text-jh-mute"><Mono>{rows.length}</Mono> of <Mono>{tracked.length}</Mono> shown · <button type="button" className="link text-xs" onClick={() => setSelected(new Set(rows.map((a) => a.id)))}>Select all shown</button></p>
          {grouped.map((g) => (
            <section key={g.key} className="space-y-3" aria-label={g.label}>
              <SectionHeading count={g.items.length}>{g.label}</SectionHeading>
              <ol className="rows">
                {g.items.map((a) => <PipelineRow key={a.id} app={a} today={p.today} selected={selected.has(a.id)} onToggle={() => toggle(a.id)} />)}
              </ol>
            </section>
          ))}
        </div>
      )}
      {!p.loading && rows.length > 0 && <SponsorSweep pipeline={p} apps={rows} />}
      </>}

      {adding && <AddApplicationSheet uid={p.uid!} today={p.today} onClose={() => setAdding(false)} />}
    </div>
  );
}
