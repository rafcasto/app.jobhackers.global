import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isResponse } from "@/lib/server/auth";
import { runScan } from "@/lib/server/scan";
import { searchProfileFor } from "@/lib/server/searchProfile";
import { toSearchArchetypes } from "@/lib/search/expand";
import { titleMatchFor } from "@/lib/discover/scanInput";
import type { Workbook } from "@/lib/pipeline/types";

export const runtime = "nodejs";
export const maxDuration = 120;

export type { DiscoverBoard, DiscoverResult } from "@/lib/server/scan";

// Explore's scan (career-ops' scan.mjs): the member's careers pages and job boards, read on the server
// (lib/server/scan.ts — shared with the scheduled scan, app/api/cron/scan). Titles are matched against the member's
// archetypes, read here from their own profile — never a keyword list the page sends.
export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const body = await req.json().catch(() => null) as { boards?: { name?: string; url?: string }[]; jobBoards?: string[]; countries?: string[] } | null;
  const boards = body?.boards ?? [], jobBoards = body?.jobBoards ?? [];
  if (!boards.some((b) => typeof b?.url === "string" && b.url.trim()) && !jobBoards.length) return new Response("No careers pages or job boards to scan. Add them under True North › Target companies.", { status: 400 });
  const workbook = ((await adminDb().doc(`users/${user.uid}/workbook/sections`).get().catch(() => null))?.data() ?? {}) as Workbook;
  // The archetypes as read (cached; re-read once when Target roles changed). A failure leaves the Primary role to match.
  const profile = await searchProfileFor(user.uid, workbook, user.email).catch(() => null);
  const out = await runScan({ boards, jobBoards, ...titleMatchFor(workbook, toSearchArchetypes(profile)), countries: Array.isArray(body?.countries) ? body.countries : [] });
  return Response.json(out, { headers: { "cache-control": "no-store" } });
}
