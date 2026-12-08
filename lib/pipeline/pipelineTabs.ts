import { PIPELINE_TABS, pipelineTab, rowOnPipelineTab } from "./careerops/web/pipeline-navigation.mjs";
import { listedRows, rowHiddenReason, tabHidesRows } from "./careerops/web/pipeline-freshness.mjs";
import { emptyStageTabs } from "./careerops/web/pipeline-legend.mjs";
import type { Application } from "./types";

// career-ops' Pipeline tab strip (web /pipeline, pipeline-navigation.mjs + pipeline-freshness.mjs, vendored): INBOX,
// ALL, then one tab per tracker status. ALL lists active rows only — no DISCARDED, no SKIP, no posting confirmed closed;
// a stage tab leaves out closed postings; DISCARDED and SKIP list everything; "Show …" adds the hidden rows back.
// The app's rows carry their status as a state id, so a row reaches upstream's helpers as { n: id, status, notes }.
// OTHER (a status that is no stage word) can't happen here: every state is one of upstream's.

export type PipelineTab = Exclude<(typeof PIPELINE_TABS)[number], "OTHER">;
export const TABS = (PIPELINE_TABS as readonly string[]).filter((t) => t !== "OTHER") as PipelineTab[];

type Row = Pick<Application, "id" | "state" | "notes" | "liveness">;
const asRow = (a: Row) => ({ n: a.id, status: a.state.toUpperCase(), notes: a.notes ?? "" });

/** `?tab=`: upstream's names (any case). The app's older `tracked` link opens ALL. */
export function tabFromParam(raw: string | null | undefined): PipelineTab {
  if (raw && raw.toLowerCase() === "tracked") return "ALL";
  const t = pipelineTab(raw) as string;
  return t === "OTHER" ? "ALL" : (t as PipelineTab);
}

/** pipeline-freshness rowHiddenReason: an Evaluated / Speculative / Discarded / SKIP row whose posting is closed. */
export function hiddenRows(apps: readonly Row[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const a of apps) {
    const why = rowHiddenReason(asRow(a), a.liveness?.result === "closed" ? { open: { state: "closed" } } : null) as string | null;
    if (why) out[a.id] = why;
  }
  return out;
}

/** The rows a tracker tab lists (never INBOX — the inbox has its own view). */
export function rowsOnTab<T extends Row>(apps: readonly T[], tab: PipelineTab, hidden: Record<string, string>, showHidden: boolean): T[] {
  const onTab = tab === "ALL" ? [...apps] : apps.filter((a) => rowOnPipelineTab(a.state.toUpperCase(), tab));
  const keep = new Set((listedRows(onTab.map(asRow), hidden, tab, showHidden) as { n: string }[]).map((r) => r.n));
  return onTab.filter((a) => keep.has(a.id));
}

/** Count per tab as the strip shows it (hidden rows left out unless shown). */
export function tabCounts(apps: readonly Row[], inboxCount: number, hidden: Record<string, string>, showHidden: boolean): Record<PipelineTab, number> {
  const counts = { INBOX: inboxCount } as Record<PipelineTab, number>;
  for (const t of TABS) if (t !== "INBOX") counts[t] = rowsOnTab(apps, t, hidden, showHidden).length;
  return counts;
}

/** How many rows the "Show …" button would add back on this tab. */
export function hiddenOnTab(apps: readonly Row[], tab: PipelineTab, hidden: Record<string, string>): number {
  if (tab === "INBOX" || !tabHidesRows(tab)) return 0;
  return rowsOnTab(apps, tab, hidden, true).length - rowsOnTab(apps, tab, hidden, false).length;
}

/** Stage tabs with no rows, folded away until asked for (pipeline-legend emptyStageTabs). */
export const emptyTabs = (counts: Record<string, number>, active: PipelineTab) => emptyStageTabs(counts, active) as PipelineTab[];
