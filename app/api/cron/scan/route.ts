import { adminDb } from "@/lib/firebase/admin";
import { readMember } from "@/lib/server/triage";
import { runScan } from "@/lib/server/scan";
import { scoreRoles } from "@/lib/server/scoreRoles";
import { scanInputFor, scanRoles } from "@/lib/discover/scanInput";
import { searchProfileFor } from "@/lib/server/searchProfile";
import { toSearchArchetypes } from "@/lib/search/expand";
import { isDue, localNow } from "@/lib/discover/schedule";
import { SCORE_BATCH, SCORE_PER_SCAN } from "@/lib/discover/candidates";
import { compactScan } from "@/lib/extension/discoverMap";
import type { Profile } from "@/lib/pipeline/types";

export const runtime = "nodejs";
export const maxDuration = 300;

// career-ops' Scheduled scans, on the server: Vercel Cron calls this hourly (vercel.json). Every member who switched
// the daily scan on and whose local hour has come is scanned — the same scan Explore runs (lib/server/scan.ts) — the
// result kept so Explore reopens on it, and, when their triage is automatic, the new roles go through triage into the
// inbox (lib/server/scoreRoles.ts), capped as a scan you run yourself is. With manual triage they wait in Explore as
// Unscored. Members are processed one by one until the time budget runs out; the rest are due again next hour.
const BUDGET_MS = 240_000;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not allowed.", { status: 401 });
  const started = Date.now();
  const db = adminDb();
  const members = await db.collection("users").where("scanSchedule.enabled", "==", true).get();
  const ran: { uid: string; result: string }[] = [];
  for (const doc of members.docs) {
    if (Date.now() - started > BUDGET_MS) break;
    const profile = doc.data() as Profile;
    if (!isDue(profile.scanSchedule)) continue;
    const uid = doc.id;
    const local = localNow(profile.scanSchedule!.tz);
    let summary: string;
    try {
      const [{ workbook }, seen] = await Promise.all([readMember(uid), db.doc(`users/${uid}/discover/seen`).get()]);
      // Titles are matched against the member's archetypes, as on the page; a failure to read them leaves the Primary role.
      const sp = await searchProfileFor(uid, workbook, profile.email ?? null).catch(() => null);
      const input = scanInputFor(workbook, toSearchArchetypes(sp));
      if (!input.boards.length && !input.jobBoards.length) summary = "Nothing to scan — add tracked companies or job boards under True North › Target companies.";
      else {
        const result = await runScan(input);
        await db.doc(`users/${uid}/discover/lastScan`).set(compactScan(result, "server") as unknown as Record<string, unknown>);
        const roles = scanRoles(result, (seen.data()?.dismissed ?? {}) as Record<string, unknown>);
        const read = result.boards.filter((b) => b.status === "ok").length;
        if (profile.triageMode === "manual") summary = `Scanned ${read} of ${result.boards.length} portals: ${roles.length} matching roles wait in Find jobs, unscored.`;
        else {
          let inbox = 0, review = 0, scored = 0;
          for (let i = 0; i < roles.length && scored < SCORE_PER_SCAN && Date.now() - started < BUDGET_MS; i += SCORE_BATCH) {
            const out = await scoreRoles(uid, profile.email ?? null, roles.slice(i, i + SCORE_BATCH), local.date);
            scored += out.filter((r) => r.status !== "duplicate" && r.status !== "filtered").length;
            inbox += out.filter((r) => r.status === "inbox").length;
            review += out.filter((r) => r.status === "decide").length;
          }
          summary = `Scanned ${read} of ${result.boards.length} portals: ${inbox} new in your inbox, ${review} to review.`;
        }
      }
    } catch (e) { summary = `The scan didn't complete: ${e instanceof Error ? e.message : "unknown error"}.`; }
    await doc.ref.set({ scanSchedule: { lastRunDate: local.date, lastRunAt: new Date().toISOString(), lastResult: summary } }, { merge: true });
    ran.push({ uid, result: summary });
  }
  console.info(JSON.stringify({ at: "cron.scan", members: members.size, ran: ran.length, ms: Date.now() - started }));
  return Response.json({ ran: ran.length }, { headers: { "cache-control": "no-store" } });
}
