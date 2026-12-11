import { FetchRefused, safeFetch, safeFetchJson } from "@/lib/server/safeFetch";
import { readBoard, isBotWall, MAX_BYTES, PROVIDER_TIMEOUT } from "@/lib/server/boardRead";
import { robotsVerdict } from "@/lib/server/robots";
import { extractListing, listingLinkFrom } from "@/lib/posting/listing";
import { metaRefreshTarget } from "@/lib/posting/html";
import { SCAN_MAX_BOARDS } from "@/lib/discover/starter";
import { readerFor, readWith, boardEntry, type Reader } from "@/lib/server/careerops/readers";
import { resolveJobBoards } from "@/lib/discover/jobBoards";
import { makeEligibilityJudge } from "@/lib/discover/eligibility";
import { makeTitleWidener, type TitleOverride } from "@/lib/discover/titleOverrides";
import { boardCandidates, boardFromPage, detectBoard, parseBoardJobs, titlePasses, ATS_LABEL, type Ats, type Board, type BoardJob } from "@/lib/posting/ats";


// Discover — career-ops' zero-token scan (scan.mjs + providers/), on demand: every tracked company's
// careers page is resolved to a public ATS feed — directly when the URL is one, else by the board the
// page embeds, else by probing the vendors with the company's name (discover-ats.mjs) — then read,
// filtered by the member's title keywords (portals.yml title_filter), and returned for the member to put
// in the inbox. No AI, no storage here; the browser decides what to keep.

const PARALLEL = 4;
const MAX_JOBS_PER_BOARD = 300;
const PROBE_TIMEOUT = 8_000;

export interface DiscoverBoard {
  name: string; url: string; ats: Ats | null; atsLabel: string | null;
  /** "board": a job_boards entry, whose postings name their own employers. Absent: a tracked company's careers page. */
  kind?: "board";
  /** The career-ops provider that read it, when one did (lib/server/careerops/readers.ts). */
  provider?: string;
  status: "ok" | "unsupported" | "error";
  error?: string;
  /** How the board was found when the URL itself wasn't a feed: "embedded on the page" · "found by name". */
  note?: string;
  /** Open roles on the board, and how many passed the title filter. */
  total: number; matched: number;
  jobs: BoardJob[];
}
export interface DiscoverResult { boards: DiscoverBoard[]; scannedAt: string }

/**
 * A careers page that isn't a feed, resolved the way career-ops' agent does (scan.md Level 1 + discover-ats.mjs):
 * the board it embeds; else the page itself read as a listing — the member's own tracked careers page, read
 * once on their request, read-only, never past a bot wall; else the first vendor board that answers to the
 * company's name with at least one role. The site's robots.txt is reported beside the result, not enforced
 * for this one read: that is where career-ops draws the line for its Level 1 browser read, and we draw it there too.
 */
async function resolveBoard(name: string, url: string): Promise<{ board: Board; note: string } | { refused: string } | null> {
  const full = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  const robots = await robotsVerdict(full);
  const robotsNote = robots.allowed ? "" : "; its robots.txt asks crawlers not to read it — this is one read, on your request";
  let wall = false;
  try {
    let page = await safeFetch(full, { timeoutMs: PROBE_TIMEOUT });
    // A splash page that sends the browser on with <meta refresh> (asb.co.nz/careers → careers.asbgroup.co.nz/asb/home → /): follow it once, same host.
    const refresh = page.status === 200 ? metaRefreshTarget(page.text, page.finalUrl) : null;
    if (refresh) page = await safeFetch(refresh, { timeoutMs: PROBE_TIMEOUT });
    if (page.status === 200) {
      if (isBotWall(page.text)) wall = true;
      else {
        const b = boardFromPage(page.text);
        if (b) return { board: b, note: `${ATS_LABEL[b.ats]} board embedded on the page` };
        const l = extractListing(page.text, page.finalUrl);
        if (l.jobs.length > 0) return { board: { ats: "page", slug: new URL(page.finalUrl).host, listUrl: page.finalUrl }, note: `read as a listing — ${l.jobs.length} posting link${l.jobs.length === 1 ? "" : "s"} on the page${l.next ? ", and its next pages" : ""}${robotsNote}` };
        // A careers home that lists nothing itself but points at its job search ("Search jobs", "View all roles"):
        // one hop, same host, then the same two reads. careers.asbgroup.co.nz → /search is the shape of it.
        const hop = listingLinkFrom(page.text, page.finalUrl);
        if (hop) {
          const next = await safeFetch(hop.url, { timeoutMs: PROBE_TIMEOUT });
          if (next.status === 200 && !isBotWall(next.text)) {
            const hb = boardFromPage(next.text);
            if (hb) return { board: hb, note: `${ATS_LABEL[hb.ats]} board embedded on its “${hop.label}” page` };
            const hl = extractListing(next.text, next.finalUrl);
            if (hl.jobs.length > 0) return { board: { ats: "page", slug: new URL(next.finalUrl).host, listUrl: next.finalUrl }, note: `read as a listing via its “${hop.label}” link (${new URL(next.finalUrl).pathname}) — ${hl.jobs.length} posting link${hl.jobs.length === 1 ? "" : "s"}${hl.next ? ", and its next pages" : ""}${robotsNote}` };
          }
        }
      }
    }
  } catch { /* an unreadable page proves nothing — try the name */ }
  if (wall) return { refused: "the site put up a bot wall — we don't work around those" };
  // A short name ("ASB", "ANZ") matches other companies' boards too easily; only a name with some length is probed.
  for (const b of (name.replace(/[^A-Za-z0-9]/g, "").length >= 4 ? boardCandidates(name) : []).slice(0, 10)) {
    try {
      const { status, json } = await safeFetchJson(b.listUrl, { timeoutMs: PROBE_TIMEOUT, maxBytes: MAX_BYTES });
      if (status === 200 && parseBoardJobs(b, json).length > 0) return { board: b, note: `${ATS_LABEL[b.ats]} board found by name (${b.slug})` };
    } catch { /* next candidate */ }
  }
  return null;
}

/** countries: the member's scan-filter countries — roles whose description restricts them elsewhere get `restricted` (lib/discover/eligibility.ts). */
export interface ScanInput { boards: { name?: string; url?: string }[]; jobBoards: string[]; include: string[]; exclude: string[]; countries?: string[]; /** portals.yml title_filter_overrides (lib/discover/titleOverrides.ts). */ titleOverrides?: TitleOverride[] }

/** One scan: every careers page and job board read (career-ops' providers first, the app's readers as fallback), titles filtered. */
export async function runScan(input: ScanInput): Promise<DiscoverResult> {
  const entries = input.boards.filter((b) => typeof b?.url === "string" && b.url.trim()).slice(0, SCAN_MAX_BOARDS);
  const jobBoards = resolveJobBoards(input.jobBoards.filter((n): n is string => typeof n === "string")).entries;
  const include = input.include.map((s) => String(s).trim()).filter(Boolean);
  const exclude = input.exclude.map((s) => String(s).trim()).filter(Boolean);
  const judge = makeEligibilityJudge((input.countries ?? []).filter((c): c is string => typeof c === "string").slice(0, 50));
  const results: DiscoverBoard[] = new Array(entries.length + jobBoards.length);
  const widen = makeTitleWidener(input.titleOverrides ?? [], exclude);
  // The title filter, widened for the companies an override names (the posting's own employer on a job board, else the board's name).
  const keep = (all: BoardJob[], name?: string) => all.filter((j) => titlePasses(j.title, include, exclude) || !!widen?.(j.title, j.company, name)).sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? "")).slice(0, MAX_JOBS_PER_BOARD);
  let next = 0;
  async function worker() {
    for (;;) {
      const i = next++; if (i >= results.length) return;
      // A job board (portals.yml job_boards): always a career-ops provider; its postings carry their own employer.
      if (i >= entries.length) {
        const b = jobBoards[i - entries.length];
        const reader = readerFor(boardEntry(b));
        const base = { name: b.name, url: b.careers_url ?? "", kind: "board" as const, ats: null };
        if (!reader || "error" in reader) { results[i] = { ...base, atsLabel: null, status: "unsupported", error: reader ? reader.error : "no career-ops provider reads this board", total: 0, matched: 0, jobs: [] }; continue; }
        try {
          const all = await readWith(reader, boardEntry(b), PROVIDER_TIMEOUT, judge);
          const kept = keep(all) /* a job board: only the employer each posting names */;
          results[i] = { ...base, provider: reader.id, atsLabel: reader.label, status: "ok", total: all.length, matched: kept.length, jobs: kept };
        } catch (err) {
          results[i] = { ...base, provider: reader.id, atsLabel: reader.label, status: "error", error: err instanceof Error ? err.message : "couldn't read the board", total: 0, matched: 0, jobs: [] };
        }
        continue;
      }
      const e = entries[i]; const url = e.url!.trim(); const name = (e.name ?? "").trim() || hostOf(url);
      // career-ops' provider layer first — about 160 vendors and boards, routed by upstream's own detect(). Our six
      // readers and the careers-page resolution below stay the fallback, for pages no provider claims or one that fails.
      const reader = readerFor({ name, careers_url: /^https?:\/\//i.test(url) ? url : `https://${url}` });
      let upstreamError: string | null = null;
      if (reader && !("error" in reader)) {
        try {
          const all = await readWith(reader as Reader, { name, careers_url: /^https?:\/\//i.test(url) ? url : `https://${url}` }, PROVIDER_TIMEOUT, judge);
          const kept = keep(all, name);
          results[i] = { name, url, ats: null, atsLabel: reader.label, provider: reader.id, status: "ok", total: all.length, matched: kept.length, jobs: kept };
          continue;
        } catch (err) { upstreamError = `${reader.label}: ${err instanceof Error ? err.message : "couldn't read the board"}`; }
      }
      let board = detectBoard(url), note: string | undefined;
      if (upstreamError && !board) { results[i] = { name, url, ats: null, atsLabel: reader && !("error" in reader) ? reader.label : null, provider: reader && !("error" in reader) ? reader.id : undefined, status: "error", error: upstreamError, total: 0, matched: 0, jobs: [] }; continue; }
      if (!board) {
        const resolved = await resolveBoard(name, url);
        if (!resolved || "refused" in resolved) {
          results[i] = { name, url, ats: null, atsLabel: null, status: "unsupported", error: resolved ? `${resolved.refused} — open it by hand` : "not a feed we can read, no board embedded on the page, no posting links in its HTML (the list is probably drawn by script), no “Search jobs” link we could follow, and no board answers to the company's name — open it by hand. If the site has a job-search page, paste that page's URL instead", total: 0, matched: 0, jobs: [] };
          continue;
        }
        board = resolved.board; note = resolved.note;
      }
      try {
        const all = await readBoard(board);
        const kept = keep(all, name);
        results[i] = { name, url, ats: board.ats, atsLabel: ATS_LABEL[board.ats], status: "ok", note, total: all.length, matched: kept.length, jobs: kept };
      } catch (err) {
        results[i] = { name, url, ats: board.ats, atsLabel: ATS_LABEL[board.ats], status: "error", note, error: err instanceof FetchRefused ? err.message : err instanceof Error ? err.message : "couldn't read the board", total: 0, matched: 0, jobs: [] };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, results.length) }, worker));
  return { boards: results, scannedAt: new Date().toISOString() };
}

function hostOf(url: string): string {
  try { return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, ""); } catch { return url; }
}
