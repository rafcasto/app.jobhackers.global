import { isResponse } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";
import { outboundReport } from "@/lib/server/outbound";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const gate = await requireAdmin(req);
  if (isResponse(gate)) return gate;
  const days = Number(new URL(req.url).searchParams.get("days"));
  return Response.json(await outboundReport([7, 30, 90].includes(days) ? days : 30), { headers: { "cache-control": "no-store" } });
}
