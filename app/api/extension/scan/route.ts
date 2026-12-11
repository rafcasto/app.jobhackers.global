import { requireUser, isResponse } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import type { ScanProgress } from "@/lib/extension/contract";
import { compactScan, discoverResultFromScan, STORED_SCAN_DOC } from "@/lib/extension/discoverMap";
import { makeTitleWidener, titleOverridesFrom } from "@/lib/discover/titleOverrides";
import type { Workbook } from "@/lib/pipeline/types";

export const runtime = "nodejs";
export const maxDuration = 15;

// A scan the extension finished — on the member's click or the daily alarm — kept as the member's latest Discover
// result (users/{uid}/discover/lastScan), so the roles it found are waiting on the Discover page, not only behind a
// badge. The same document the server scan writes from the page; the engine field says which read the boards.

const MAX_BYTES = 900 * 1024;

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES * 2) return new Response("That scan is too large to keep.", { status: 413 });
  const body = (await req.json().catch(() => null)) as Partial<ScanProgress> | null;
  if (!body || !Array.isArray(body.boards) || typeof body.startedAt !== "string") return new Response("Send the finished scan.", { status: 400 });
  if (!body.finishedAt) return new Response("Only a finished scan is kept.", { status: 400 });
  const progress: ScanProgress = { id: String(body.id ?? ""), startedAt: body.startedAt, finishedAt: body.finishedAt, boards: body.boards.slice(0, 60), needsPermission: Array.isArray(body.needsPermission) ? body.needsPermission.slice(0, 60) : [] };
  // Portals › Title filter overrides widen what is kept, as on the page.
  const workbook = ((await adminDb().doc(`users/${user.uid}/workbook/sections`).get().catch(() => null))?.data() ?? {}) as Workbook;
  const exclude = (workbook.roles?.exclude ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const stored = compactScan(discoverResultFromScan(progress, makeTitleWidener(titleOverridesFrom(workbook), exclude)), "browser");
  try {
    await adminDb().doc(`users/${user.uid}/${STORED_SCAN_DOC}`).set(stored);
    console.info(JSON.stringify({ at: "extension.scan", uid: user.uid, boards: stored.result.boards.length, jobs: stored.result.boards.reduce((n, b) => n + b.jobs.length, 0), truncated: stored.truncated }));
    return Response.json({ ok: true, savedAt: stored.savedAt }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(`Couldn't keep the scan: ${e instanceof Error ? e.message : "unknown error"}`, { status: 500 });
  }
}
