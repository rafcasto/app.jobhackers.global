// A scan the extension ran, in the shape Discover already renders — so the page's New roles and Boards tabs, its
// tracker/dismissed filtering and its Inbox button work unchanged whichever engine read the boards.

import type { DiscoverBoard, DiscoverResult } from "../../app/api/discover/route";
import type { ScanBoardResult, ScanProgress } from "./contract";
import { isSeekSearchUrl } from "../discover/seekSearches";
import { jobFields } from "../discover/boardJob";
import type { TitleWidener } from "../discover/titleOverrides";

export const IN_BROWSER = "your browser";

function board(b: ScanBoardResult, widen?: TitleWidener | null): DiscoverBoard {
  // Read through its public feed (by the server, for the extension's scan), or scraped in a tab.
  const atsLabel = b.api ? b.api.label : b.board ? `${b.board.label}, read in your browser` : isSeekSearchUrl(b.url) ? "SEEK, read in your browser" : IN_BROWSER;
  const base = { name: b.name, url: b.url, ats: b.board?.ats ?? (b.api ? null : ("page" as const)), atsLabel, ...(b.api?.provider ? { provider: b.api.provider } : {}), note: b.note, total: b.total, matched: b.matched };
  switch (b.status) {
    case "ok": { const jobs = b.jobs.filter((j) => j.matches || !!widen?.(j.title, j.company, isSeekSearchUrl(b.url) ? undefined : b.name)).map(({ id, title, url, location, postedAt, company, salary, workplaceType, employmentType }) => ({ id, title, url, location, postedAt, ...(company ? { company } : {}), ...jobFields({ salary, workplaceType, employmentType }) })); return { ...base, matched: jobs.length, status: "ok", jobs }; }
    case "permission": return { ...base, status: "unsupported", error: "the extension needs your OK to read this site — open it, My boards, Allow", jobs: [] };
    case "cancelled": return { ...base, status: "error", error: b.error ?? "cancelled", jobs: [] };
    case "error": return { ...base, status: "error", error: b.error ?? "couldn't read the board", jobs: [] };
    default: return { ...base, status: "error", error: b.status === "queued" ? "waiting…" : `${b.status}…`, jobs: [] };
  }
}

/** `widen`: portals.yml title_filter_overrides (lib/discover/titleOverrides.ts) — a job the title filter missed is kept when its company's extra keywords match. */
export function discoverResultFromScan(p: ScanProgress, widen?: TitleWidener | null): DiscoverResult {
  return { boards: p.boards.map((b) => board(b, widen)), scannedAt: p.finishedAt ?? p.startedAt };
}

// ---- The latest scan, kept — users/{uid}/discover/lastScan, whichever engine read the boards ----
export type ScanEngine = "server" | "browser";
export interface StoredScan { result: DiscoverResult; engine: ScanEngine; savedAt: string; /** Jobs dropped to fit the document, if any. */ truncated: number }
/** The document under users/{uid} — the same path for the page's server scan and the extension's. */
export const STORED_SCAN_DOC = "discover/lastScan";
/** Matched jobs kept per board. A Firestore document holds a megabyte; forty boards of a few hundred matches would pass it. */
export const STORED_JOBS_PER_BOARD = 150;

/** The result cut to what the document can hold: the first jobs per board (they arrive newest first), a note on the board when some were dropped. */
export function compactScan(result: DiscoverResult, engine: ScanEngine, savedAt = new Date().toISOString()): StoredScan {
  let truncated = 0;
  const boards = result.boards.map((b) => {
    if (b.jobs.length <= STORED_JOBS_PER_BOARD) return b;
    const dropped = b.jobs.length - STORED_JOBS_PER_BOARD;
    truncated += dropped;
    return { ...b, jobs: b.jobs.slice(0, STORED_JOBS_PER_BOARD), note: [b.note, `${dropped} more matching role${dropped === 1 ? "" : "s"} not kept — scan again to see them all`].filter(Boolean).join("; ") };
  });
  // A JSON round trip drops `undefined` fields (an absent note, an absent error), which Firestore refuses to store.
  return JSON.parse(JSON.stringify({ result: { boards, scannedAt: result.scannedAt }, engine, savedAt, truncated })) as StoredScan;
}

/** "3 of 12 read" — for the line under the buttons while it runs. */
export function scanSummary(p: ScanProgress): { done: number; total: number; reading: string[] } {
  const final = new Set(["ok", "error", "permission", "cancelled"]);
  return { done: p.boards.filter((b) => final.has(b.status)).length, total: p.boards.length, reading: p.boards.filter((b) => b.status === "reading" || b.status === "paging" || b.status === "opening").map((b) => b.name || b.url) };
}
