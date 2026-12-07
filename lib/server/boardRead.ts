import "server-only";
import { safeFetch, safeFetchJson } from "./safeFetch";
import { extractListing, listingLinkFrom } from "../posting/listing";
import { metaRefreshTarget } from "../posting/html";
import { BOT_CHALLENGE } from "../posting/liveness";
import { boardCandidates, boardFromPage, parseBoardJobs, workdayBody, workdayTotal, ATS_LABEL, WORKDAY_PAGE, type Ats, type Board, type BoardJob } from "../posting/ats";

// Reading a known board: the public ATS feeds (one GET for most vendors, a POST per page for Workday) and a careers
// page read as a listing. Shared by /api/discover (the server's whole scan) and /api/extension/read-boards (the feeds
// the extension's scan hands back to the server rather than scrape in a tab).

const WORKDAY_MAX_PAGES = 15; // 300 postings, newest first
const TIMEOUTS: Record<Ats, number> = { greenhouse: 20_000, ashby: 30_000, lever: 30_000, workable: 20_000, smartrecruiters: 20_000, workday: 25_000, page: 15_000 };
const LISTING_MAX_PAGES = 5; // the first page and up to four "next" pages — a listing, not a crawl
export const MAX_BYTES = 64 * 1024 * 1024;
/** A career-ops provider read: generous, since some page through a whole board (Himalayas, Workday). */
export const PROVIDER_TIMEOUT = 45_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const statusMessage = (status: number, ats: Ats) => status === 429 ? `${ATS_LABEL[ats]} rate-limited the request — scan again in a minute` : status === 404 || (ats === "workday" && status === 422) ? `${ATS_LABEL[ats]} has no board under that address` : status === 403 ? `${ATS_LABEL[ats]} refused the request (HTTP 403)` : `the board answered HTTP ${status}`;

/** One list request, retried once after a short pause when the vendor rate-limits (Cloudflare fronts several of them). */
async function listOnce(board: Board, offset = 0) {
  const opts = board.ats === "workday" ? { timeoutMs: TIMEOUTS.workday, method: "POST" as const, body: workdayBody(offset), headers: { accept: "application/json" } } : { timeoutMs: TIMEOUTS[board.ats], maxBytes: MAX_BYTES };
  let r = await safeFetchJson(board.listUrl, opts);
  if (r.status === 429) { await sleep(1500); r = await safeFetchJson(board.listUrl, opts); }
  if (r.status !== 200) throw new Error(statusMessage(r.status, board.ats));
  return r.json;
}

export const isBotWall = (text: string) => BOT_CHALLENGE.some((re) => re.test(text.slice(0, 4000)));

/** A careers page read as a listing: this page, then its "next" link, a few times. Never past a bot wall. */
async function readListingPages(url: string): Promise<BoardJob[]> {
  const jobs: BoardJob[] = []; const seen = new Set<string>(); let href: string | null = url;
  for (let i = 0; i < LISTING_MAX_PAGES && href; i++) {
    const page = await safeFetch(href, { timeoutMs: TIMEOUTS.page });
    if (page.status === 429) throw new Error("the site rate-limited the request — scan again in a minute");
    if (page.status !== 200) throw new Error(`the page answered HTTP ${page.status}`);
    if (isBotWall(page.text)) { if (i === 0) throw new Error("the site put up a bot wall — we don't work around those; open it by hand"); break; }
    const l = extractListing(page.text, page.finalUrl);
    let fresh = 0;
    for (const j of l.jobs) if (!seen.has(j.url)) { seen.add(j.url); jobs.push(j); fresh++; }
    if (fresh === 0) break;
    href = l.next;
  }
  return jobs;
}

/** Read a whole board — one GET for most vendors, a POST per page for Workday, the page and its next pages for a careers site. */
export async function readBoard(board: Board): Promise<BoardJob[]> {
  if (board.ats === "page") return readListingPages(board.listUrl);
  if (board.ats !== "workday") return parseBoardJobs(board, await listOnce(board));
  const all: BoardJob[] = [];
  for (let page = 0; page < WORKDAY_MAX_PAGES; page++) {
    const json = await listOnce(board, page * WORKDAY_PAGE);
    const jobs = parseBoardJobs(board, json);
    all.push(...jobs);
    if (jobs.length < WORKDAY_PAGE || all.length >= workdayTotal(json)) break;
  }
  return all;
}

const PROBE_TIMEOUT = 8_000;

/**
 * The public feed behind a careers page that isn't one itself — found without a browser, the way /api/discover's
 * resolver does, minus its listing read (a page with no feed is the browser's to read): the board the page embeds
 * (after one <meta refresh>, and on its "Search jobs" page, one hop, same host); else the first vendor board that
 * answers to the company's name with at least one role. Null when no feed turns up, or the site walls off a server.
 */
export async function findFeed(name: string, url: string): Promise<{ board: Board; note: string } | null> {
  const full = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  let wall = false;
  try {
    let page = await safeFetch(full, { timeoutMs: PROBE_TIMEOUT });
    const refresh = page.status === 200 ? metaRefreshTarget(page.text, page.finalUrl) : null;
    if (refresh) page = await safeFetch(refresh, { timeoutMs: PROBE_TIMEOUT });
    if (page.status === 200) {
      if (isBotWall(page.text)) wall = true;
      else {
        const b = boardFromPage(page.text);
        if (b) return { board: b, note: `${ATS_LABEL[b.ats]} board embedded on the page` };
        const hop = listingLinkFrom(page.text, page.finalUrl);
        if (hop) {
          const next = await safeFetch(hop.url, { timeoutMs: PROBE_TIMEOUT });
          const hb = next.status === 200 && !isBotWall(next.text) ? boardFromPage(next.text) : null;
          if (hb) return { board: hb, note: `${ATS_LABEL[hb.ats]} board embedded on its “${hop.label}” page` };
        }
      }
    }
  } catch { /* an unreadable page proves nothing — try the name */ }
  // A walled site gets no name guess: a board that merely shares the name could stand in for the real one unseen.
  if (wall) return null;
  // A short name ("ASB", "ANZ") matches other companies' boards too easily; only a name with some length is probed.
  // The guesses go out together; the first in guess order that answers with roles wins.
  const candidates = (name.replace(/[^A-Za-z0-9]/g, "").length >= 4 ? boardCandidates(name) : []).slice(0, 10);
  const hits = await Promise.all(candidates.map(async (b) => {
    try { const { status, json } = await safeFetchJson(b.listUrl, { timeoutMs: PROBE_TIMEOUT, maxBytes: MAX_BYTES }); return status === 200 && parseBoardJobs(b, json).length > 0; }
    catch { return false; }
  }));
  const i = hits.indexOf(true);
  return i >= 0 ? { board: candidates[i], note: `${ATS_LABEL[candidates[i].ats]} board found by name (${candidates[i].slug})` } : null;
}
