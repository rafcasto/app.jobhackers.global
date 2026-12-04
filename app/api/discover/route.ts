import { adminAuth } from "@/lib/firebase/admin";
import { FetchRefused, safeFetch, safeFetchJson } from "@/lib/server/safeFetch";
import { robotsVerdict } from "@/lib/server/robots";
import { boardCandidates, boardFromPage, detectBoard, parseBoardJobs, titlePasses, workdayBody, workdayTotal, ATS_LABEL, WORKDAY_PAGE, type Ats, type Board, type BoardJob } from "@/lib/posting/ats";

export const runtime = "nodejs";
export const maxDuration = 120;

// Discover — career-ops' zero-token scan (scan.mjs + providers/), on demand: every tracked company's
// careers page is resolved to a public ATS feed — directly when the URL is one, else by the board the
// page embeds, else by probing the vendors with the company's name (discover-ats.mjs) — then read,
// filtered by the member's title keywords (portals.yml title_filter), and returned for the member to put
// in the inbox. No AI, no storage here; the browser decides what to keep.

const MAX_BOARDS = 40;
const PARALLEL = 4;
const MAX_JOBS_PER_BOARD = 300;
const WORKDAY_MAX_PAGES = 15; // 300 postings, newest first
const TIMEOUTS: Record<Ats, number> = { greenhouse: 20_000, ashby: 30_000, lever: 30_000, workable: 20_000, smartrecruiters: 20_000, workday: 25_000 };
const PROBE_TIMEOUT = 8_000;
const MAX_BYTES = 64 * 1024 * 1024;

export interface DiscoverBoard {
  name: string; url: string; ats: Ats | null; atsLabel: string | null;
  status: "ok" | "unsupported" | "error";
  error?: string;
  /** How the board was found when the URL itself wasn't a feed: "embedded on the page" · "found by name". */
  note?: string;
  /** Open roles on the board, and how many passed the title filter. */
  total: number; matched: number;
  jobs: BoardJob[];
}
export interface DiscoverResult { boards: DiscoverBoard[]; scannedAt: string }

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

/** Read a whole board — one GET for most vendors, a POST per page for Workday. */
async function readBoard(board: Board): Promise<BoardJob[]> {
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

/** A careers page that isn't a feed: the board it embeds (if its robots.txt lets us read the page), else the first vendor board that answers to the company's name with at least one role. */
async function resolveBoard(name: string, url: string): Promise<{ board: Board; note: string } | { refused: string } | null> {
  const full = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  // The company's own page is read only where its robots.txt allows it (robots-check.mjs). The vendors' public job-board APIs are built to be read.
  const robots = await robotsVerdict(full);
  if (robots.allowed) {
    try {
      const page = await safeFetch(full, { timeoutMs: PROBE_TIMEOUT });
      if (page.status === 200) { const b = boardFromPage(page.text); if (b) return { board: b, note: `${ATS_LABEL[b.ats]} board embedded on the page` }; }
    } catch { /* an unreadable page proves nothing — try the name */ }
  }
  // A short name ("ASB", "ANZ") matches other companies' boards too easily; only a name with some length is probed.
  for (const b of (name.replace(/[^A-Za-z0-9]/g, "").length >= 4 ? boardCandidates(name) : []).slice(0, 10)) {
    try {
      const { status, json } = await safeFetchJson(b.listUrl, { timeoutMs: PROBE_TIMEOUT, maxBytes: MAX_BYTES });
      if (status === 200 && parseBoardJobs(b, json).length > 0) return { board: b, note: `${ATS_LABEL[b.ats]} board found by name (${b.slug})` };
    } catch { /* next candidate */ }
  }
  return robots.allowed ? null : { refused: robots.reason };
}

export async function POST(req: Request) {
  const authz = req.headers.get("authorization") ?? "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7) : null;
  if (!token) return new Response("Sign in.", { status: 401 });
  let auth: ReturnType<typeof adminAuth>;
  try { auth = adminAuth(); } catch (e) { return new Response(`The server isn't configured: ${e instanceof Error ? e.message : "Firebase Admin"}`, { status: 500 }); }
  try { await auth.verifyIdToken(token); } catch { return new Response("Your session expired. Sign in again.", { status: 401 }); }

  const body = await req.json().catch(() => null) as { boards?: { name?: string; url?: string }[]; include?: string[]; exclude?: string[] } | null;
  const entries = (body?.boards ?? []).filter((b) => typeof b?.url === "string" && b.url.trim()).slice(0, MAX_BOARDS);
  if (!entries.length) return new Response("No careers pages to scan. Add them under Target companies.", { status: 400 });
  const include = (body?.include ?? []).map((s) => String(s).trim()).filter(Boolean);
  const exclude = (body?.exclude ?? []).map((s) => String(s).trim()).filter(Boolean);

  const results: DiscoverBoard[] = new Array(entries.length);
  let next = 0;
  async function worker() {
    for (;;) {
      const i = next++; if (i >= entries.length) return;
      const e = entries[i]; const url = e.url!.trim(); const name = (e.name ?? "").trim() || hostOf(url);
      let board = detectBoard(url), note: string | undefined;
      if (!board) {
        const resolved = await resolveBoard(name, url);
        if (!resolved || "refused" in resolved) {
          results[i] = { name, url, ats: null, atsLabel: null, status: "unsupported", error: resolved ? `${resolved.refused} — open it by hand; a site that asks not to be read isn't read` : "not a feed we can read, nothing readable embedded on the page, and no board answers to the company's name", total: 0, matched: 0, jobs: [] };
          continue;
        }
        board = resolved.board; note = resolved.note;
      }
      try {
        const all = await readBoard(board);
        const kept = all.filter((j) => titlePasses(j.title, include, exclude)).sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? "")).slice(0, MAX_JOBS_PER_BOARD);
        results[i] = { name, url, ats: board.ats, atsLabel: ATS_LABEL[board.ats], status: "ok", note, total: all.length, matched: kept.length, jobs: kept };
      } catch (err) {
        results[i] = { name, url, ats: board.ats, atsLabel: ATS_LABEL[board.ats], status: "error", note, error: err instanceof FetchRefused ? err.message : err instanceof Error ? err.message : "couldn't read the board", total: 0, matched: 0, jobs: [] };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, entries.length) }, worker));
  const out: DiscoverResult = { boards: results, scannedAt: new Date().toISOString() };
  return Response.json(out, { headers: { "cache-control": "no-store" } });
}

function hostOf(url: string): string {
  try { return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, ""); } catch { return url; }
}
