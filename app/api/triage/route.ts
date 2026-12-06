import { requireUser, isResponse } from "@/lib/server/auth";
import { triageMany, triageRow } from "@/lib/server/triage";

export const runtime = "nodejs";
export const maxDuration = 120;

// The first pass, on demand: Discover's Inbox button calls it with the row it just wrote; a row's sheet calls it to
// run the pass again. The extension's and the share sheet's inbox adds run it from /api/extension/inbox instead.
// Body: { ids: string[], force?: boolean }. Answers once every row has its line (or its error).

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const body = (await req.json().catch(() => null)) as { ids?: unknown; force?: unknown } | null;
  const ids = (Array.isArray(body?.ids) ? body.ids : []).filter((x): x is string => typeof x === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(x)).slice(0, 50);
  if (!ids.length) return new Response("Which rows? Send { ids: [...] }.", { status: 400 });
  const force = body?.force === true;
  const results = force ? await Promise.all(ids.map((id) => triageRow(user.uid, user.email, id, { force: true }))) : await triageMany(user.uid, user.email, ids);
  console.info(JSON.stringify({ at: "triage", uid: user.uid, rows: ids.length, done: results.filter((r) => r.triage).length, failed: results.filter((r) => r.error).length }));
  return Response.json({ results }, { headers: { "cache-control": "no-store" } });
}
