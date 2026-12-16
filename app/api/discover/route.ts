import { adminAuth } from "@/lib/firebase/admin";
import { cleanTitleOverrides } from "@/lib/discover/titleOverrides";
import { runScan } from "@/lib/server/scan";

export const runtime = "nodejs";
export const maxDuration = 120;

export type { DiscoverBoard, DiscoverResult } from "@/lib/server/scan";

// Explore's scan (career-ops' scan.mjs): the member's careers pages and job boards, read on the server
// (lib/server/scan.ts — shared with the scheduled scan, app/api/cron/scan).
export async function POST(req: Request) {
  const authz = req.headers.get("authorization") ?? "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7) : null;
  if (!token) return new Response("Sign in.", { status: 401 });
  let auth: ReturnType<typeof adminAuth>;
  try { auth = adminAuth(); } catch (e) { return new Response(`The server isn't configured: ${e instanceof Error ? e.message : "Firebase Admin"}`, { status: 500 }); }
  try { await auth.verifyIdToken(token); } catch { return new Response("Your session expired. Sign in again.", { status: 401 }); }
  const body = await req.json().catch(() => null) as { boards?: { name?: string; url?: string }[]; jobBoards?: string[]; include?: string[]; exclude?: string[]; countries?: string[]; titleOverrides?: unknown } | null;
  const boards = body?.boards ?? [], jobBoards = body?.jobBoards ?? [];
  if (!boards.some((b) => typeof b?.url === "string" && b.url.trim()) && !jobBoards.length) return new Response("No careers pages or job boards to scan. Add them under Find jobs › Companies & boards.", { status: 400 });
  const out = await runScan({ boards, jobBoards, include: body?.include ?? [], exclude: body?.exclude ?? [], countries: Array.isArray(body?.countries) ? body.countries : [], titleOverrides: cleanTitleOverrides(body?.titleOverrides) });
  return Response.json(out, { headers: { "cache-control": "no-store" } });
}
