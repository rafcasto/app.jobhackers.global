import { requireUser, isResponse } from "@/lib/server/auth";
import { findFeed, readBoard, PROVIDER_TIMEOUT } from "@/lib/server/boardRead";
import { isSeekSearchUrl } from "@/lib/discover/seekSearches";
import { readerFor, readWith, type Reader } from "@/lib/server/careerops/readers";
import { FetchRefused } from "@/lib/server/safeFetch";
import { boardFromListUrl, detectBoard, ATS_LABEL, type Board, type BoardJob } from "@/lib/posting/ats";
import { cleanArchetypes, matchTitle, type SearchArchetype } from "@/lib/search/archetypes";
import { API_READ_MAX_JOBS, CONTRACT_VERSION, SCAN_DEFAULTS, type ApiReadBoard, type ApiReadResponse, type ApiReadResult, type CaptureBoard, type CaptureJob } from "@/lib/extension/contract";

export const runtime = "nodejs";
export const maxDuration = 300;

// The public feeds behind the extension's scan. The rule: a board the app can read through an API is never scraped.
// Every board is resolved here first — a career-ops provider or one of our six ATS readers by its URL, else the board
// its careers page embeds, else a board that answers to the company's name — read through its JSON API, and handed
// back whole. Only a board with no feed anywhere is answered "skip", for the extension to read in a tab.

const PARALLEL = 6;
const MAX_BOARDS = SCAN_DEFAULTS.maxBoards + 20; // a scan's boards, plus a few embedded boards found on the way

type Feed = { kind: "provider"; reader: Reader; careersUrl: string } | { kind: "ats"; board: Board; note?: string };

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const full = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);
const captureBoard = (b: Board): CaptureBoard => ({ ats: b.ats, label: ATS_LABEL[b.ats], slug: b.slug, listUrl: b.listUrl });

/** The feed that would read this board, or null. An embedded board is named by its API address, rebuilt from the vendor's host and slug. */
async function feedFor(b: ApiReadBoard): Promise<Feed | null> {
  if (b.board) { const board = boardFromListUrl(str(b.board.listUrl, 2000)); return board ? { kind: "ats", board } : null; }
  const careersUrl = full(b.url);
  const reader = readerFor({ name: b.name, careers_url: careersUrl });
  if (reader && !("error" in reader)) return { kind: "provider", reader, careersUrl };
  const board = detectBoard(careersUrl);
  if (board && board.ats !== "page") return { kind: "ats", board };
  const found = await findFeed(b.name, careersUrl);
  return found ? { kind: "ats", board: found.board, note: found.note } : null;
}

function result(all: BoardJob[], label: string, board: CaptureBoard | null, provider: string | undefined, include: string[], exclude: string[], archetypes: SearchArchetype[]): ApiReadResult {
  const jobs: CaptureJob[] = all.map((j) => { const m = matchTitle(j.title, include, exclude, archetypes); return { ...j, matches: m.matches, ...(m.archetype ? { archetype: m.archetype, fit: m.fit } : {}) }; });
  jobs.sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""));
  return { status: "ok", label, ...(provider ? { provider } : {}), board, total: jobs.length, matched: jobs.filter((j) => j.matches).length, jobs: jobs.slice(0, API_READ_MAX_JOBS) };
}

async function readOne(b: ApiReadBoard, include: string[], exclude: string[], archetypes: SearchArchetype[]): Promise<ApiReadResult> {
  const feed = await feedFor(b);
  if (!feed) return { status: "skip" };
  if (feed.kind === "provider") {
    try {
      const all = await readWith(feed.reader, { name: b.name, careers_url: feed.careersUrl }, PROVIDER_TIMEOUT);
      return result(all, feed.reader.label, null, feed.reader.id, include, exclude, archetypes);
    } catch (err) {
      // The provider failed; one of our own readers may still know the board (as /api/discover falls back).
      const board = detectBoard(feed.careersUrl);
      if (!board || board.ats === "page") return { status: "error", label: feed.reader.label, error: `${feed.reader.label}: ${err instanceof Error ? err.message : "couldn't read the board"}` };
      return readAts(board, include, exclude, archetypes);
    }
  }
  return readAts(feed.board, include, exclude, archetypes, feed.note);
}

async function readAts(board: Board, include: string[], exclude: string[], archetypes: SearchArchetype[], note?: string): Promise<ApiReadResult> {
  const label = ATS_LABEL[board.ats];
  try { const r = result(await readBoard(board), label, captureBoard(board), undefined, include, exclude, archetypes); return note && r.status === "ok" ? { ...r, note } : r; }
  catch (err) { return { status: "error", label, error: err instanceof FetchRefused || err instanceof Error ? err.message : "couldn't read the board" }; }
}

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const body = (await req.json().catch(() => null)) as { boards?: unknown; include?: unknown; exclude?: unknown; archetypes?: unknown } | null;
  if (!body || !Array.isArray(body.boards)) return new Response("Send { boards, include, exclude }.", { status: 400 });
  const list = (v: unknown) => (Array.isArray(v) ? v.map((s) => String(s).trim()).filter(Boolean).slice(0, 50) : []);
  const include = list(body.include), exclude = list(body.exclude), archetypes = cleanArchetypes(body.archetypes);
  const boards: ApiReadBoard[] = body.boards.slice(0, MAX_BOARDS).map((raw) => {
    const r = (raw ?? {}) as Partial<ApiReadBoard>;
    const b = r.board && typeof r.board === "object" && typeof r.board.listUrl === "string" ? r.board : undefined;
    return { name: str(r.name, 200), url: str(r.url, 2000), ...(b ? { board: b } : {}) };
  });

  const results: ApiReadResult[] = new Array(boards.length);
  let next = 0;
  async function worker() {
    for (;;) {
      const i = next++; if (i >= boards.length) return;
      const b = boards[i];
      // A SEEK search has no feed, and SEEK challenges our servers: straight to the tab, nothing fetched here.
      results[i] = (!b.url && !b.board) || (!b.board && isSeekSearchUrl(full(b.url))) ? { status: "skip" } : await readOne(b, include, exclude, archetypes);
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, boards.length) }, worker));
  const read = results.filter((r) => r.status === "ok").length;
  if (read) console.info(JSON.stringify({ at: "extension.read-boards", uid: user.uid, boards: boards.length, read }));
  const out: ApiReadResponse = { v: CONTRACT_VERSION, results };
  return Response.json(out, { headers: { "cache-control": "no-store" } });
}
