import { requireUser, isResponse } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { CONTRACT_VERSION, type TrackCompanyRequest, type TrackCompanyResponse } from "@/lib/extension/contract";
import { normalizeUrl } from "@/lib/posting/capture";
import { appendTracked } from "@/lib/extension/inbox";
import { trackedCompaniesText } from "@/lib/discover/starter";

export const runtime = "nodejs";
export const maxDuration = 15;

// "Track this company": the careers page the member is on joins Compass › Target companies › Tracked companies as a
// "Name — URL" line, which is what Discover scans. One line per company (a host, or host/company on a shared board —
// see `companyKey`); asking twice changes nothing.

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const body = (await req.json().catch(() => null)) as Partial<TrackCompanyRequest> | null;
  const url = normalizeUrl(typeof body?.url === "string" ? body.url.slice(0, 2000) : "");
  if (!url) return new Response("That isn't a web address we can track.", { status: 400 });
  const name = (typeof body?.name === "string" ? body.name : "").replace(/[\n\r]+/g, " ").trim().slice(0, 120);

  const db = adminDb();
  const ref = db.doc(`users/${user.uid}/workbook/sections`);
  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = (snap.data() as Record<string, Record<string, string> | undefined> | undefined)?.tracked?.companies;
      // Never saved: the member is still on the starter list, so the company joins it rather than replacing it.
      const r = appendTracked(trackedCompaniesText(current).text, name, url);
      if (r.added) tx.set(ref, { tracked: { companies: r.text } }, { merge: true });
      return r;
    });
    const out: TrackCompanyResponse = { v: CONTRACT_VERSION, added: result.added, line: result.line };
    console.info(JSON.stringify({ at: "extension.track", uid: user.uid, added: result.added, host: new URL(url).hostname }));
    return Response.json(out, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(`Couldn't update your tracked companies: ${e instanceof Error ? e.message : "unknown error"}`, { status: 500 });
  }
}
