import { requireUser, isResponse } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { CONTRACT_VERSION, type MeResponse } from "@/lib/extension/contract";
import { parseTracked, urlKey } from "@/lib/extension/inbox";

export const runtime = "nodejs";
export const maxDuration = 15;

// What the popup needs about the member, in one read: title keywords (True North › Target roles), what is already
// on the tracker (so a page's roles can say so), and the tracked companies. Also marks the extension as seen.

const lines = (v: unknown) => (typeof v === "string" ? v.split("\n").map((l) => l.trim()).filter(Boolean) : []);

export async function GET(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const db = adminDb();
  try {
    const [workbook, apps] = await Promise.all([
      db.doc(`users/${user.uid}/workbook/sections`).get(),
      db.collection(`users/${user.uid}/applications`).select("url").get(),
    ]);
    const w = (workbook.data() ?? {}) as Record<string, Record<string, string> | undefined>;
    const tracker: MeResponse["tracker"] = [];
    for (const d of apps.docs) { const u = d.get("url"); if (typeof u === "string" && u.trim()) tracker.push({ key: urlKey(u), id: d.id }); }
    const out: MeResponse = {
      v: CONTRACT_VERSION, email: user.email,
      keywords: { include: lines(w.roles?.keywords), exclude: lines(w.roles?.exclude) },
      tracker: tracker.slice(0, 5000),
      trackedCompanies: parseTracked(w.tracked?.companies).filter((c) => c.url),
      watchlist: lines(w.watchlist?.urls),
    };
    if (user.claims.ext === true) await db.doc(`users/${user.uid}/extension/connection`).set({ lastSeenAt: Date.now() }, { merge: true }).catch(() => { /* a note, not a step */ });
    return Response.json(out, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(`Couldn't read your workbook: ${e instanceof Error ? e.message : "unknown error"}`, { status: 500 });
  }
}
