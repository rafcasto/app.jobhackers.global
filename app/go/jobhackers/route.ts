import { after } from "next/server";
import { isOutboundFrom, isPersonClick, outboundTarget } from "@/lib/access/outbound";
import { pruneOutbound, recordOutbound } from "@/lib/server/outbound";

export const runtime = "nodejs";

// The landing page's buttons to jobhackers.global. The visitor is sent on at once; the count is written afterwards, so
// a database problem never stands between them and the site.
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("from");
  const from = isOutboundFrom(raw) ? raw : null;
  if (from && req.method === "GET" && isPersonClick(req.headers)) {
    const headers = new Headers(req.headers);
    after(async () => {
      try { await recordOutbound(from, headers); await pruneOutbound(); }
      catch (e) { console.error(JSON.stringify({ at: "outbound", error: e instanceof Error ? e.message : String(e) })); }
    });
  }
  return new Response(null, { status: 302, headers: { location: outboundTarget(from), "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
}
