// The scan, as a state machine over a driver: open a tab, settle, snapshot, classify, follow "next", close — for
// each board, a couple at a time, reporting as it goes. Nothing here touches a browser API, so it runs in node under
// test with a scripted driver; scanDriver.ts is the real one. Mirrors /api/discover's limits (pages, boards,
// parallelism) so the two scans behave alike; the difference is who renders the page.

import type { CaptureJob, CaptureRequest, CaptureResult, ScanBoardResult, ScanProgress, ScanRequest } from "../../../lib/extension/contract";
import { SCAN_DEFAULTS } from "../../../lib/extension/contract";
import { matchTitle } from "../../../lib/search/archetypes";
import { urlKey } from "../../../lib/extension/inbox";

export interface PageSnapshot { url: string; html: string; title: string }

export interface ScanDriver {
  /** Whether the extension may read this origin (optional host permission). */
  hasPermission(origin: string): Promise<boolean>;
  /** Ask for it — only works behind a user gesture, so a scheduled scan passes none. */
  requestPermission?: (origin: string) => Promise<boolean>;
  /** A hidden tab, blank. */
  openTab(): Promise<number>;
  closeTab(tabId: number): Promise<void>;
  /** Navigate the tab and resolve with the page once it has settled, or throw on timeout. */
  goTo(tabId: number, url: string, timeoutMs: number): Promise<PageSnapshot>;
  capture(req: CaptureRequest): Promise<CaptureResult>;
  sleep(ms: number): Promise<void>;
  now?: () => number;
}

export interface ScanOptions { signal?: AbortSignal; onProgress?: (p: ScanProgress) => void; parallel?: number; pageTimeoutMs?: number; pausePerPageMs?: number; id?: string }

export const originOf = (url: string): string | null => { try { return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).origin; } catch { return null; } };
const full = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);

function emptyResult(b: { name: string; url: string }): ScanBoardResult {
  return { name: b.name, url: b.url, status: "queued", pages: 0, finalUrl: null, board: null, total: 0, matched: 0, jobs: [] };
}

export async function runScan(req: ScanRequest, driver: ScanDriver, opts: ScanOptions = {}): Promise<ScanProgress> {
  const now = () => (driver.now ? driver.now() : Date.now());
  const boards = req.boards.filter((b) => originOf(b.url)).slice(0, SCAN_DEFAULTS.maxBoards);
  const maxPages = Math.max(1, Math.min(req.maxPages ?? SCAN_DEFAULTS.maxPages, 20));
  const parallel = Math.max(1, opts.parallel ?? SCAN_DEFAULTS.parallel);
  const pageTimeoutMs = opts.pageTimeoutMs ?? SCAN_DEFAULTS.pageTimeoutMs;
  const pausePerPageMs = opts.pausePerPageMs ?? SCAN_DEFAULTS.pausePerPageMs;
  const progress: ScanProgress = { id: opts.id ?? `scan-${now().toString(36)}`, startedAt: new Date(now()).toISOString(), finishedAt: null, boards: boards.map(emptyResult), needsPermission: [] };
  const report = () => opts.onProgress?.(progress);
  const cancelled = () => !!opts.signal?.aborted;

  // Permissions first, all at once, so the popup can ask for every missing origin in one prompt.
  const origins = [...new Set(boards.map((b) => originOf(b.url)!))];
  const allowed = new Map<string, boolean>();
  for (const o of origins) {
    let ok = await driver.hasPermission(o);
    if (!ok && driver.requestPermission) ok = await driver.requestPermission(o).catch(() => false);
    allowed.set(o, ok);
    if (!ok) progress.needsPermission.push(o);
  }
  report();

  let next = 0;
  async function worker() {
    for (;;) {
      const i = next++; if (i >= boards.length) return;
      const r = progress.boards[i];
      if (cancelled()) { r.status = "cancelled"; report(); continue; }
      const origin = originOf(r.url)!;
      if (!allowed.get(origin)) { r.status = "permission"; r.error = `needs your OK to read ${new URL(origin).host}`; report(); continue; }
      await scanBoard(r);
    }
  }

  async function scanBoard(r: ScanBoardResult) {
    r.status = "opening"; report();
    let tabId: number | null = null;
    try {
      tabId = await driver.openTab();
      const seenPages = new Set<string>();
      const byKey = new Map<string, CaptureJob>();
      let href = full(r.url), hopNote = "";
      while (r.pages < maxPages && !cancelled()) {
        const key = urlKey(href);
        if (seenPages.has(key)) break; seenPages.add(key);
        r.status = r.pages === 0 ? "reading" : "paging"; report();
        const page = await driver.goTo(tabId, href, pageTimeoutMs);
        const res = await driver.capture({ url: page.url, html: page.html, title: page.title, include: req.include, exclude: req.exclude, archetypes: req.archetypes });
        r.pages++; r.finalUrl = page.url;
        if (res.kind === "listing") {
          r.board ??= res.board;
          for (const j of res.jobs) { const k = urlKey(j.url); if (!byKey.has(k)) byKey.set(k, j); }
          if (res.next && !seenPages.has(urlKey(res.next))) { href = res.next; await driver.sleep(pausePerPageMs); continue; }
          break;
        }
        if (res.kind === "posting") {
          // The "board" was one posting — keep it as one job, matched by title like the rest.
          const p = res.posting; const url = p.finalUrl || res.url;
          const m = matchTitle(p.title, req.include, req.exclude, req.archetypes ?? []);
          byKey.set(urlKey(url), { id: url, title: p.title, url, location: p.location, postedAt: p.postedAt, matches: m.matches, ...(m.archetype ? { archetype: m.archetype, fit: m.fit } : {}) });
          break;
        }
        // Nothing on this page — but it points at the site's job list: one hop, once.
        if (r.pages === 1 && res.listingUrl && !seenPages.has(urlKey(res.listingUrl))) { hopNote = `via its “${res.listingLabel ?? "job list"}” link`; href = res.listingUrl; continue; }
        break;
      }
      r.jobs = [...byKey.values()].sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""));
      r.total = r.jobs.length; r.matched = r.jobs.filter((j) => j.matches).length;
      r.status = cancelled() && r.pages === 0 ? "cancelled" : "ok";
      r.note = [hopNote, r.pages > 1 ? `${r.pages} pages` : "", r.pages >= maxPages ? "stopped at the page limit" : ""].filter(Boolean).join(" · ") || undefined;
      if (r.status === "ok" && r.total === 0) r.note = [r.note, "no postings read on the page — it may need you to search first, or it put up a wall"].filter(Boolean).join(" · ");
    } catch (e) {
      r.status = cancelled() ? "cancelled" : "error";
      r.error = e instanceof Error ? e.message : String(e);
    } finally {
      if (tabId !== null) await driver.closeTab(tabId).catch(() => { /* already gone */ });
      report();
    }
  }

  await Promise.all(Array.from({ length: Math.min(parallel, boards.length) }, worker));
  progress.finishedAt = new Date(now()).toISOString();
  report();
  return progress;
}

/** What a scan found that the member hasn't seen: matched roles not on the tracker, newest first. */
export function freshJobs(p: ScanProgress, trackerKeys: Set<string>): { board: ScanBoardResult; job: CaptureJob }[] {
  const out: { board: ScanBoardResult; job: CaptureJob }[] = [];
  for (const b of p.boards) if (b.status === "ok") for (const j of b.jobs) if (j.matches && !trackerKeys.has(urlKey(j.url))) out.push({ board: b, job: j });
  return out.sort((a, b) => (b.job.postedAt ?? "").localeCompare(a.job.postedAt ?? ""));
}
