import { after } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { batchPath, batchStep, handOn } from "@/lib/server/evaluateBatch";
import type { EvaluationBatch } from "@/lib/pipeline/evaluationBatch";

export const runtime = "nodejs";
export const maxDuration = 300;

// The server batch's hand-off (lib/server/evaluateBatch.ts): the previous step calls this with CRON_SECRET once its row
// is done, so the next row runs in a request of its own. Not for members — they start, stop and resume through
// /api/evaluate/batch.
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not allowed.", { status: 401 });
  const body = (await req.json().catch(() => null)) as { uid?: unknown } | null;
  const uid = typeof body?.uid === "string" ? body.uid : "";
  if (!uid) return new Response("Which member?", { status: 400 });
  const batch = (await adminDb().doc(batchPath(uid)).get()).data() as EvaluationBatch | undefined;
  if (!batch) return new Response("No batch.", { status: 404 });
  after(async () => { if (await batchStep(uid, batch.email)) await handOn(batch.origin, uid); });
  return Response.json({ ok: true });
}
