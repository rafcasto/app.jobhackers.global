import { adminAuth } from "@/lib/firebase/admin";
import { FetchRefused, safeFetchJson } from "@/lib/server/safeFetch";
import { detectBoard, parseBoardJobs, ATS_LABEL, type Ats, type BoardJob } from "@/lib/posting/ats";

export const runtime = "nodejs";
export const maxDuration = 120;

// Discover — career-ops' zero-token scan (scan.mjs + providers/), on demand: every tracked company whose
// careers page sits on a public ATS feed is read, the titles are filtered by the member's own keywords
// (portals.yml title_filter), and what's left comes back for the member to put in the inbox. No AI, no
// storage here; the browser decides what to keep.

const MAX_BOARDS = 40;
const PARALLEL = 4;
const MAX_JOBS_PER_BOARD = 300;
const TIMEOUTS: Record<Ats, number> = { greenhouse: 20_000, ashby: 30_000, lever: 30_000, workable: 20_000, smartrecruiters: 20_000 };
const MAX_BYTES = 64 * 1024 * 1024;

export interface DiscoverBoard {
  name: string; url: string; ats: Ats | null; atsLabel: string | null;
  status: "ok" | "unsupported" | "error";
  error?: string;
  /** Open roles on the board, and how many passed the title filter. */
  total: number; matched: number;
  jobs: BoardJob[];
}
export interface DiscoverResult { boards: DiscoverBoard[]; scannedAt: string }

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** portals.yml title_filter: a positive list (any match keeps; empty keeps everything) and a negative list (any match drops). */
export function titlePasses(title: string, include: string[], exclude: string[]): boolean {
  const t = norm(title);
  if (exclude.some((k) => k && t.includes(norm(k)))) return false;
  return include.length === 0 || include.some((k) => k && t.includes(norm(k)));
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
      const e = entries[i]; const name = (e.name ?? "").trim() || hostOf(e.url!);
      const board = detectBoard(e.url!);
      if (!board) { results[i] = { name, url: e.url!, ats: null, atsLabel: null, status: "unsupported", total: 0, matched: 0, jobs: [] }; continue; }
      try {
        const { status, json } = await safeFetchJson(board.listUrl, { timeoutMs: TIMEOUTS[board.ats], maxBytes: MAX_BYTES });
        if (status !== 200) throw new Error(status === 404 ? "the board doesn't exist under that address" : `the board answered HTTP ${status}`);
        const all = parseBoardJobs(board, json);
        const kept = all.filter((j) => titlePasses(j.title, include, exclude)).sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? "")).slice(0, MAX_JOBS_PER_BOARD);
        results[i] = { name, url: e.url!, ats: board.ats, atsLabel: ATS_LABEL[board.ats], status: "ok", total: all.length, matched: kept.length, jobs: kept };
      } catch (err) {
        results[i] = { name, url: e.url!, ats: board.ats, atsLabel: ATS_LABEL[board.ats], status: "error", error: err instanceof FetchRefused ? err.message : err instanceof Error ? err.message : "couldn't read the board", total: 0, matched: 0, jobs: [] };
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
