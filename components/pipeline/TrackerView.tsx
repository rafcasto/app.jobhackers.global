"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BadgeCheck, BookmarkPlus, Download, Kanban, List, ListChecks, Plus, Scale, SlidersHorizontal, Star, X } from "lucide-react";
import MoreMenu from "@/components/shell/MoreMenu";
import PageHeader from "@/components/shell/PageHeader";
import { flowCrumb } from "@/lib/flow/steps";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { STATES, STATE_LABEL, type ApplicationState } from "@/lib/pipeline/stages";
import type { Application } from "@/lib/pipeline/types";
import { SCORE_FLOORS, VIEWS_STORAGE_KEY, parseViews, removeView, trackerCsv, trackerCsvFilename, upsertView, type PipelineView } from "@/lib/pipeline/pipelineTools";
import { TABS, emptyTabs, hiddenOnTab, hiddenRows, rowsOnTab, tabCounts, tabFromParam, type PipelineTab } from "@/lib/pipeline/pipelineTabs";
import { NO_SCORE_KEY, scoreLegendSentence, tabMeaning } from "@/lib/pipeline/careerops/web/pipeline-legend.mjs";
import { useLocalPref } from "@/lib/pipeline/localPref";
import { EmptyState, Mono, SectionHeading } from "./shared";
import PipelineRow from "./PipelineRow";
import InboxView, { useInboxCandidates } from "./InboxView";
import { useAuth } from "@/components/AuthProvider";
import AddApplicationSheet from "./AddApplicationSheet";
import SponsorSweep from "./SponsorSweep";
import { appHref } from "@/lib/pipeline/routes";
import { TRACK_PARAM, openAddJob } from "@/lib/shell/addJob";
import Segmented from "@/components/shell/Segmented";
import { setApplicationStatus } from "@/lib/pipeline/setStatus";
import { MARKET_LABEL, MARKET_MEANING, isExitFree, marketOf, pastApplied, type Market } from "@/lib/pipeline/market";
import { patchDoc, paths } from "@/lib/firestore/db";
import { setBoardOn, useBoardOn } from "@/lib/pipeline/boardPref";
import PipelineBoard from "./PipelineBoard";
import { useText } from "@/components/text/TextProvider";
import { BOARD_TEXT } from "@/lib/text/board";

type MarketFilter = "all" | Market;
type PipelineLayout = "list" | "board";
/** Board unless the member chose List (the board is the default; Settings › Display can turn it off). */
const parseLayout = (raw: string | null): PipelineLayout => (raw === "list" ? "list" : "board");

/** Inbox · Active · Closed on top; the status tabs underneath as one Status filter. Every career-ops tab stays reachable. */
type Group = "inbox" | "active" | "closed";
const CLOSED_TABS: PipelineTab[] = ["REJECTED", "DISCARDED", "SKIP"];
const groupOf = (t: PipelineTab): Group => (t === "INBOX" ? "inbox" : CLOSED_TABS.includes(t) ? "closed" : "active");
const tabLabel = (t: PipelineTab) => (t === "ALL" ? "All active" : t === "SKIP" ? "Skip" : STATE_LABEL[t.toLowerCase() as ApplicationState] ?? t);

/** The statuses a tracked row can be set to in bulk (the inbox has its own tab). */
const BULK_STATES = STATES.filter((s) => s !== "discovered");
/** ALL groups its rows by status, latest stage first, then the exits. */
const ALL_ORDER: ApplicationState[] = ["hired", "offer", "interview", "assessment", "responded", "applied", "speculative", "evaluated", "rejected", "discarded", "skip"];

// career-ops' Pipeline (web /pipeline): one tab strip — INBOX (data/pipeline.md: what the scan found and triage passed
// or left for review), ALL, then one tab per tracker status (data/applications.md), each with upstream's count and
// meaning (pipeline-navigation.mjs, pipeline-freshness.mjs, pipeline-legend.mjs, vendored). ALL leaves out DISCARDED,
// SKIP and closed postings until "Show …". Then upstream's search, score floor, saved views, CSV download, and status
// changes for the selected rows.
export default function TrackerView() {
  const tx = useText(BOARD_TEXT);
  const p = usePipeline();
  const router = useRouter();
  const params = useSearchParams();
  // ?open=<id> — the old link straight to one row (the extension and Capture still send it): now the row's own page.
  const open = params.get("open");
  const { user } = useAuth();
  const { review } = useInboxCandidates(user?.uid);
  const inboxCount = useMemo(() => p.applications.filter((a) => a.state === "discovered").length + review.length, [p.applications, review]);
  const tabParam = params.get("tab");
  const [chosen, setChosen] = useState<PipelineTab | null>(tabParam ? tabFromParam(tabParam) : null);
  // Default: the inbox when something waits there, else ALL.
  const tab: PipelineTab = chosen ?? (inboxCount > 0 ? "INBOX" : "ALL");
  useEffect(() => { if (open) router.replace(appHref(open)); }, [open, router]);
  // ?tab=inbox — the inbox has its own page now (Triage): old links land there.
  const inboxLink = !!tabParam && tabFromParam(tabParam) === "INBOX";
  useEffect(() => { if (inboxLink) router.replace("/explore"); }, [inboxLink, router]);
  // ?add=1 — "Just track it" from the Add a job chooser: open the Add application sheet, then drop the param.
  const trackNow = params.get(TRACK_PARAM) === "1";
  const adding = trackNow;
  const addedRef = useRef(false);
  // After a save the sheet calls onAdded (go to the new row) then onClose: don't send the member back to /pipeline.
  const closeAdding = () => { if (!addedRef.current) router.replace("/pipeline"); addedRef.current = false; };
  const [q, setQ] = useState("");
  const [min, setMin] = useState<number | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [savingView, setSavingView] = useState(false);
  // Bulk status and the visa-sponsor sweep open from More; the row checkboxes show only while bulk is on.
  const [bulk, setBulk] = useState(false);
  const [sweep, setSweep] = useState(false);
  // Visible vs hidden market (lib/pipeline/market.ts), and the board (on unless turned off here or in Settings).
  const [market, setMarket] = useState<MarketFilter>("all");
  const boardOn = useBoardOn();
  const [layout, setLayout] = useLocalPref<PipelineLayout>("jh:pipeline-layout", parseLayout, (v) => v);
  const isBoard = boardOn && layout === "board";

  const tracked = useMemo(() => p.applications.filter((a) => a.state !== "discovered"), [p.applications]);
  const hidden = useMemo(() => hiddenRows(tracked), [tracked]);
  const counts = useMemo(() => tabCounts(tracked, inboxCount, hidden, showHidden), [tracked, inboxCount, hidden, showHidden]);
  const group = groupOf(tab);
  const closedTotal = CLOSED_TABS.reduce((n, t) => n + (counts[t] ?? 0), 0);
  const pickGroup = (g: Group) => { setChosen(g === "inbox" ? "INBOX" : g === "active" ? "ALL" : (CLOSED_TABS.find((t) => counts[t] > 0) ?? "REJECTED")); setSelected(new Set()); };
  const hiddenHere = tab === "INBOX" ? 0 : hiddenOnTab(tracked, tab, hidden);

  // Saved views (pipeline-views.mjs): kept in this browser, at most eight.
  const [views, setViews] = useLocalPref<PipelineView[]>(VIEWS_STORAGE_KEY, parseViews, (v) => JSON.stringify(v));
  const [viewName, setViewName] = useState("");
  const [viewError, setViewError] = useState<string | null>(null);
  const applyView = (v: PipelineView) => { setChosen(v.tab); setQ(v.q); setMin(v.min); };
  const saveView = () => {
    if (!viewName.trim()) { setViewError("Name the view first."); return; }
    const next = upsertView(views, { name: viewName, tab: tab === "INBOX" ? "ALL" : tab, q, min });
    if (!next) { setViewError("Remove a view first."); return; }
    setViews(next); setViewName(""); setViewError(null); setSavingView(false);
  };

  // Selection and bulk status (upstream: "Status for selected applications").
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkNote, setBulkNote] = useState<string | null>(null);
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const narrow = useCallback((list: Application[]) => {
    let out = list;
    if (min !== null) out = out.filter((a) => typeof a.score === "number" && a.score >= min);
    const needle = q.trim().toLowerCase();
    if (needle) out = out.filter((a) => `${a.company} ${a.role}`.toLowerCase().includes(needle));
    return out;
  }, [min, q]);
  const inMarket = useCallback((list: Application[]) => (market === "all" ? list : list.filter((a) => marketOf(a) === market)), [market]);

  // The rows on this tab before the market switch — what its Visible · Hidden counts count.
  const tabRows = useMemo(() => (tab === "INBOX" ? [] : narrow(rowsOnTab(tracked, tab, hidden, showHidden))), [tracked, tab, hidden, showHidden, narrow]);
  const rows = useMemo(() => [...inMarket(tabRows)].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.stateAt.localeCompare(a.stateAt)), [tabRows, inMarket]);
  // The board shows every tracked row (exits in Closed), narrowed by the same search, score and market filters.
  const boardRows = useMemo(() => [...inMarket(narrow(tracked))].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.stateAt.localeCompare(a.stateAt)), [tracked, narrow, inMarket]);
  const mix = useMemo(() => {
    const active = tracked.filter(isExitFree);
    const of = (m: Market) => active.filter((a) => marketOf(a) === m);
    const v = of("visible"), h = of("hidden");
    return { total: active.length, visible: v.length, hidden: h.length, vPast: v.filter((a) => pastApplied(a.state)).length, hPast: h.filter((a) => pastApplied(a.state)).length };
  }, [tracked]);
  const tabTotal = tab === "INBOX" ? 0 : counts[tab];
  // The Visible · Hidden switch's counts: this tab's rows (the inbox: its rows plus the scans' needs-review roles, all visible).
  const marketCounts = useMemo(() => {
    const list = tab === "INBOX" ? p.applications.filter((a) => a.state === "discovered") : tabRows;
    const hid = list.filter((a) => marketOf(a) === "hidden").length;
    const extra = tab === "INBOX" ? review.length : 0;
    return { all: list.length + extra, visible: list.length - hid + extra, hidden: hid };
  }, [tab, tabRows, p.applications, review]);
  const marketSwitch = (n: { all: number; visible: number; hidden: number }) => (
    <Segmented<MarketFilter> size="sm" label={tx("board.market")} value={market} onChange={setMarket} items={[
      { key: "all", label: tx("board.all"), badge: { n: n.all } },
      { key: "visible", label: tx("board.visible-market"), swatch: "bg-mkt-vis", badge: { n: n.visible } },
      { key: "hidden", label: tx("board.hidden-market"), swatch: "bg-mkt-hid", badge: { n: n.hidden } },
    ]} />
  );
  const selectedRows = rows.filter((a) => selected.has(a.id));

  // A due follow-up is the most pressing next step; otherwise the row's own (lib/pipeline/nextStep.ts).
  const followupOf = useMemo(() => new Map(p.followups.map((e) => [e.application.id, e])), [p.followups]);
  const nextOf = (a: Application): string | undefined => {
    const f = followupOf.get(a.id);
    if (!f || f.daysUntilNext === null || f.urgency === "retired") return undefined;
    if (f.daysUntilNext < 0) return `Follow-up ${-f.daysUntilNext} day${f.daysUntilNext === -1 ? "" : "s"} overdue`;
    return f.daysUntilNext === 0 ? "Follow-up due today" : undefined;
  };

  const grouped = useMemo(() => {
    const g = new Map<ApplicationState, Application[]>();
    for (const a of rows) (g.get(a.state) ?? g.set(a.state, []).get(a.state)!).push(a);
    return ALL_ORDER.filter((s) => g.has(s)).map((s) => ({ key: s, label: STATE_LABEL[s], items: g.get(s)! }));
  }, [rows]);

  function downloadCsv() {
    const blob = new Blob([trackerCsv(rows)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = trackerCsvFilename("tracked", new Date()); a.click();
    URL.revokeObjectURL(a.href);
  }

  async function setMarketFor(m: Market) {
    if (!p.uid || selectedRows.length === 0) return;
    setBulkBusy(true); setBulkNote(null);
    const failed: string[] = [];
    for (const a of selectedRows) {
      if (a.market === m) continue;
      try { await patchDoc(paths.application(p.uid, a.id), { market: m }); } catch { failed.push(a.company); }
    }
    setBulkBusy(false); setSelected(new Set());
    setBulkNote(failed.length ? `${failed.length} not saved: ${failed.join(", ")}` : `Moved to the ${MARKET_LABEL[m].toLowerCase()}.`);
  }

  async function setStatusFor(state: ApplicationState) {
    if (!p.uid || selectedRows.length === 0) return;
    setBulkBusy(true); setBulkNote(null);
    const failed: string[] = [];
    for (const a of selectedRows) {
      if (a.state === state) continue;
      try { await setApplicationStatus(p.uid, a, state, p.today, "Status set for selected applications"); } catch { failed.push(a.company); }
    }
    setBulkBusy(false); setSelected(new Set());
    setBulkNote(failed.length ? `${failed.length} not saved: ${failed.join(", ")}` : `Saved as ${STATE_LABEL[state]}.`);
  }

  // Zone 2's status line: where the active roles come from, as one thin bar and one line (the meanings are in the Key).
  const mixLine = mix.total > 0 && (
    <div className="space-y-2" aria-label="Where your active roles come from">
      <div className="flex h-1.5 max-w-sm overflow-hidden rounded-pill bg-jh-mist" role="img" aria-label={`${mix.visible} visible, ${mix.hidden} hidden`}>
        <span className="bg-mkt-vis" style={{ width: `${(mix.visible / mix.total) * 100}%` }} /><span className="bg-mkt-hid" style={{ width: `${(mix.hidden / mix.total) * 100}%` }} />
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-jh-mute">
        {(["visible", "hidden"] as const).map((m) => (
          <span key={m} title={MARKET_MEANING[m]}>
            <span className={`mr-1.5 inline-block h-2 w-2 rounded-[2px] align-[0px] ${m === "visible" ? "bg-mkt-vis" : "bg-mkt-hid"}`} aria-hidden />
            <span className="text-jh-ink">{MARKET_LABEL[m]}</span> <Mono className="text-jh-ink">{mix[m]}</Mono>
            {mix[m === "visible" ? "vPast" : "hPast"] > 0 && <span title={tx("board.responded-assessment-interview-offer-or-hired")}> · <Mono>{mix[m === "visible" ? "vPast" : "hPast"]}</Mono>{" "}{tx("board.beyond-applied")}</span>}
          </span>
        ))}
      </p>
    </div>
  );

  // Market and score sit behind one Filters button; the button says how many are on.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersOn = (market !== "all" ? 1 : 0) + (min !== null ? 1 : 0);
  const filtersButton = (
    <button type="button" onClick={() => setFiltersOpen(!filtersOpen)} aria-expanded={filtersOpen} className="btn-secondary btn-sm h-9"><SlidersHorizontal className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}{tx("board.filters")}{filtersOn ? ` (${filtersOn})` : ""}</button>
  );
  const scoreSelect = (
    <select className="field h-9 w-auto py-0 text-sm" value={min ?? ""} onChange={(e) => setMin(e.target.value ? Number(e.target.value) : null)} aria-label="Minimum score">
      <option value="">{tx("board.any-score")}</option>
      {SCORE_FLOORS.map((f) => <option key={f} value={f}>{tx("board.score", { f: String(f) })}</option>)}
    </select>
  );
  const searchBox = <input type="search" className="field h-9 min-w-[12rem] flex-1 py-0 text-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx("board.search-company-or-role")} aria-label="Search applications" />;
  const filterPanel = (extra?: ReactNode, n = marketCounts) => (filtersOpen || filtersOn > 0) && (
    <div className="flex flex-wrap items-center gap-2" aria-label="Filters">
      {marketSwitch(n)}
      {scoreSelect}
      {extra}
      {filtersOn > 0 && <button type="button" onClick={() => { setMarket("all"); setMin(null); }} className="quiet text-sm">{tx("board.clear-filters")}</button>}
    </div>
  );
  // Footer: what every status, score and market means (career-ops' legend), one click away.
  const key = (
    <details className="group border-t border-jh-line pt-4 text-label text-jh-mute">
      <summary className="cursor-pointer list-none text-sm text-jh-ink underline-offset-2 hover:underline">{tx("board.what-the-statuses-scores-and-markets")}</summary>
      <div className="mt-3 max-w-prose space-y-3">
        <p><span className="font-medium text-jh-ink">{tx("board.score-2")}</span>{" "}{tx("board.is-the-fit-out-of-5", { legend: scoreLegendSentence() as string })}{" "}<span className="font-medium text-jh-ink">{tx("board.no-score")}</span> {NO_SCORE_KEY as string}</p>
        <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {TABS.map((t) => (
            <div key={t} className="flex gap-2">
              <dt className="w-24 shrink-0 text-xs font-medium text-jh-ink">{t === "INBOX" ? "Inbox" : tabLabel(t)}</dt>
              <dd className="min-w-0">{tabMeaning(t) as string}</dd>
            </div>
          ))}
        </dl>
        <p><span className="font-medium text-jh-ink">{tx("board.visible-market")}</span> {MARKET_MEANING.visible} · <span className="font-medium text-jh-ink">{tx("board.hidden-market")}</span> {MARKET_MEANING.hidden}</p>
      </div>
    </details>
  );
  const shownLine = tab !== "INBOX" && (rows.length !== tabTotal || hiddenHere > 0) && (
    <p className="flex flex-wrap items-baseline gap-x-3 text-xs text-jh-mute">
      {rows.length !== tabTotal && <span><Mono>{rows.length}</Mono> of <Mono>{tabTotal}</Mono> shown</span>}
      {hiddenHere > 0 && (
        <button type="button" aria-pressed={showHidden} onClick={() => setShowHidden(!showHidden)} className="link text-xs">
          {`${showHidden ? "Hide" : "Show"} ${hiddenHere} ${tab === "ALL" ? "closed, skipped, or discarded" : "closed"} ${hiddenHere === 1 ? "posting" : "postings"}`}
        </button>
      )}
    </p>
  );

  // The career-ops statuses of this group, in view: one chip each with its count. Empty ones fold away
  // (pipeline-legend emptyStageTabs) behind one link, so every status stays one click away.
  const [showEmpty, setShowEmpty] = useState(false);
  const groupTabs = TABS.filter((t) => groupOf(t) === group);
  const empty = new Set(emptyTabs(counts, tab));
  const foldedTabs = groupTabs.filter((t) => empty.has(t));
  const pickTab = (t: PipelineTab) => { setChosen(t); setSelected(new Set()); };
  const statusChips = (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Status">
      {groupTabs.filter((t) => showEmpty || !empty.has(t)).map((t) => {
        const on = t === tab;
        return (
          <button key={t} type="button" aria-pressed={on} onClick={() => pickTab(t)} title={tabMeaning(t) as string}
            className={`inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-sm transition-colors duration-200 ease-out ${on ? "bg-jh-ink text-white" : "bg-jh-mist text-jh-ink hover:bg-jh-line"}`}>
            {tabLabel(t)}
            <span className={`font-mono text-xs tabular-nums ${on ? "text-white/70" : "text-jh-mute"}`}>{counts[t] ?? 0}</span>
          </button>
        );
      })}
      {foldedTabs.length > 0 && (
        <button type="button" onClick={() => setShowEmpty(!showEmpty)} aria-expanded={showEmpty} className="quiet text-sm">
          {showEmpty ? tx("board.hide-empty") : tx("board.empty", { count: String(foldedTabs.length) })}
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-8">
      {/* Zone 1 — header: Add a job; everything else in More. */}
      <PageHeader eyebrow={flowCrumb("board", "Board")} title={tx("board.board")} intro={tx("board.where-every-application-stands-the-steps")}
        actions={<>
          <MoreMenu items={[
            { key: "compare", label: tx("board.compare-roles"), icon: Scale, onSelect: () => router.push("/pipeline/compare") },
            ...(!boardOn ? [{ key: "board", label: tx("board.try-the-board-view"), icon: Kanban, onSelect: () => { setBoardOn(true); setLayout("board"); } }] : []),
            ...(tab !== "INBOX" && !isBoard ? [
              { key: "csv", label: rows.length === 1 ? tx("board.download-the-1-row-shown-csv") : tx("board.download-the-rows-shown-csv", { count: String(rows.length) }), icon: Download, disabled: rows.length === 0, onSelect: downloadCsv },
              { key: "bulk", label: bulk ? tx("board.stop-changing-rows-in-bulk") : tx("board.change-status-or-market-in-bulk"), icon: ListChecks, disabled: rows.length === 0, onSelect: () => { setBulk(!bulk); setSelected(new Set()); } },
              { key: "sweep", label: tx("board.check-visa-sponsors"), icon: BadgeCheck, disabled: rows.length === 0, onSelect: () => setSweep(true) },
            ] : []),
          ]} />
          <button type="button" onClick={openAddJob} aria-haspopup="dialog" className="btn-primary btn-sm"><Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}{tx("board.add-a-job")}</button>
        </>} />

      {/* Zone 2 — where you are, how to narrow it, and one status line. */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {isBoard ? <span /> : <Segmented<Group> label={tx("board.pipeline")} value={group} onChange={pickGroup} items={[
            { key: "inbox", label: "Inbox", ...(counts.INBOX ? { badge: { n: counts.INBOX } } : {}) },
            { key: "active", label: tx("board.active"), ...(counts.ALL ? { badge: { n: counts.ALL } } : {}) },
            { key: "closed", label: tx("board.closed"), ...(closedTotal ? { badge: { n: closedTotal } } : {}) },
          ]} />}
          {boardOn && <Segmented<PipelineLayout> label={tx("board.pipeline-layout")} value={layout} onChange={setLayout} items={[{ key: "list", label: tx("board.list"), icon: List }, { key: "board", label: tx("board.board"), icon: Kanban }]} />}
        </div>
        {isBoard ? <>
          <div className="flex flex-wrap items-center gap-2">{searchBox}{filtersButton}</div>
          {filterPanel(undefined, { all: mix.total, visible: mix.visible, hidden: mix.hidden })}
          {mixLine}
        </> : tab === "INBOX" ? (
          (marketCounts.hidden > 0 || market !== "all") && <div className="flex flex-wrap items-center gap-2">{marketSwitch(marketCounts)}</div>
        ) : <>
          {statusChips}
          <div className="flex flex-wrap items-center gap-2">
            {searchBox}
            {filtersButton}
          </div>
          {filterPanel(
            <MoreMenu label={tx("board.saved-views")} trigger={<><Star className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}{tx("board.saved-views")}</>} items={[
              ...views.map((v) => ({ key: `open-${v.name}`, label: v.name, onSelect: () => applyView(v) })),
              { key: "save", label: tx("board.save-this-view"), icon: BookmarkPlus, onSelect: () => setSavingView(true) },
              ...views.map((v) => ({ key: `rm-${v.name}`, label: tx("board.remove", { name: v.name }), icon: X, tone: "danger" as const, onSelect: () => setViews(removeView(views, v.name)) })),
            ]} />,
          )}
          {savingView && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <input autoFocus className="field h-8 w-40 py-0 text-sm" value={viewName} onChange={(e) => setViewName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveView(); } if (e.key === "Escape") setSavingView(false); }} placeholder={tx("board.view-name")} aria-label="View name" maxLength={40} />
              <button type="button" onClick={saveView} className="quiet text-sm">{tx("board.save-view")}</button>
              <button type="button" onClick={() => { setSavingView(false); setViewError(null); }} className="quiet text-sm">{tx("board.cancel")}</button>
              {viewError && <span className="text-jh-red">{viewError}</span>}
              <span className="text-xs text-jh-mute">{tx("board.saved-in-this-browser-only")}</span>
            </div>
          )}
          {group === "active" && mixLine}
        </>}
      </div>

      {/* Zone 3 + 4 — one notice, then the rows. */}
      {isBoard ? (
        <div className="space-y-3">
          {p.loading ? <p className="text-jh-mute animate-pulse">{tx("board.loading")}</p>
            : <PipelineBoard rows={boardRows} onMove={(a, state) => setApplicationStatus(p.uid!, a, state, p.today, "Moved on the board")} />}
          {inboxCount > 0 && <p className="text-sm text-jh-mute">{tx("board.not-on-the-board")}{" "}<button type="button" className="link text-sm" onClick={() => { setLayout("list"); setChosen("INBOX"); }}><Mono>{inboxCount}</Mono>{" "}{tx("board.in-inbox")}</button>{tx("board.waiting-to-be-evaluated")}</p>}
        </div>
      ) : tab === "INBOX" ? (
        <InboxView p={p} review={review} market={market} />
      ) : (
        <div className="space-y-3">
          {bulk && (
            <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-sm border border-jh-line bg-white p-2 text-sm shadow-jh-2" role="region" aria-label="Status for selected applications">
              <span className="text-jh-ink"><Mono>{selectedRows.length}</Mono>{" "}{tx("board.selected")}</span>
              <select className="field h-8 w-auto py-0 text-sm" defaultValue="" disabled={bulkBusy} onChange={(e) => { if (e.target.value) void setStatusFor(e.target.value as ApplicationState); e.target.value = ""; }} aria-label="Set status…">
                <option value="" disabled>{bulkBusy ? tx("board.saving") : tx("board.set-status")}</option>
                {BULK_STATES.map((s) => <option key={s} value={s}>{STATE_LABEL[s]}</option>)}
              </select>
              <select className="field h-8 w-auto py-0 text-sm" defaultValue="" disabled={bulkBusy} onChange={(e) => { if (e.target.value) void setMarketFor(e.target.value as Market); e.target.value = ""; }} aria-label="Set market…">
                <option value="" disabled>{tx("board.set-market")}</option>
                <option value="visible">{tx("board.visible-market")}</option>
                <option value="hidden">{tx("board.hidden-market")}</option>
              </select>
              <button type="button" onClick={() => setSelected(new Set(rows.map((a) => a.id)))} className="quiet text-sm">{tx("board.select-all-shown")}</button>
              <button type="button" onClick={() => setSelected(new Set())} className="quiet text-sm">{tx("board.clear")}</button>
              <button type="button" onClick={() => { setBulk(false); setSelected(new Set()); }} className="quiet text-sm">{tx("board.done")}</button>
            </div>
          )}
          {bulkNote && <p className="text-sm text-jh-mute" role="status">{bulkNote}</p>}
          {shownLine}
          {p.loading ? <p className="text-jh-mute animate-pulse">{tx("board.loading")}</p> : tracked.length === 0 ? (
            <div className="card p-6">
              <EmptyState title={tx("board.no-tracked-applications-yet")} body={tx("board.evaluate-a-posting-from-your-inbox")} action={<Link href="/pipeline/new" className="btn-secondary btn-sm">{tx("board.evaluate-a-posting")}</Link>} />
            </div>
          ) : rows.length === 0 ? (
            <div className="card p-6"><EmptyState title={tx("board.nothing-here")} body={tabTotal === 0 ? `No application is ${tab === "ALL" ? "active" : STATE_LABEL[tab.toLowerCase() as ApplicationState]} right now.` : market !== "all" && tabRows.length > 0 ? tx("board.no-market-roles-here", { market }) : tx("board.no-application-matches-this-filter")} /></div>
          ) : (
            <div className="space-y-6">
              {grouped.map((g) => (
                <section key={g.key} className="space-y-2" aria-label={g.label}>
                  {grouped.length > 1 && <SectionHeading count={g.items.length}>{g.label}</SectionHeading>}
                  <ol className="rows card px-4 py-1" aria-label={grouped.length > 1 ? g.label : tabLabel(tab)}>
                    {g.items.map((a) => <PipelineRow key={a.id} app={a} today={p.today} next={nextOf(a)} showState={false} selected={selected.has(a.id)} onToggle={bulk ? () => toggle(a.id) : undefined} />)}
                  </ol>
                </section>
              ))}
            </div>
          )}
          {sweep && !p.loading && rows.length > 0 && <SponsorSweep pipeline={p} apps={rows} />}
        </div>
      )}

      {!(tab === "INBOX" && !isBoard) && key}

      {adding && p.uid && <AddApplicationSheet uid={p.uid} user={p.user} today={p.today} onClose={closeAdding} onAdded={(id) => { addedRef.current = true; router.replace(appHref(id)); }} />}
    </div>
  );
}
