import { after } from "next/server";
import { anthropicConfigured } from "@/lib/anthropic/client";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isResponse } from "@/lib/server/auth";
import { batchPath, batchStep, handOn } from "@/lib/server/evaluateBatch";
import { BATCH_MAX, batchActive, batchStalled, type EvaluationBatch } from "@/lib/pipeline/evaluationBatch";
import { parseEvaluationOptions } from "@/lib/modes/evaluatePrompt";

export const runtime = "nodejs";
// Each step — one row — runs after the response, inside this limit; the next row gets a fresh request (continue/).
export const maxDuration = 300;

// The member's side of the server batch. Body:
//   { rows: [{ id, label }], today, sections }  start a batch (one at a time per member)
//   { action: "stop" }                          finish the row in hand, then stop
//   { action: "resume" }                        a stalled batch (its hand-off never arrived) goes on from where it was
// Answers at once; the browser follows users/{uid}/settings/evaluationBatch.

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const body = (await req.json().catch(() => null)) as { rows?: unknown; today?: unknown; sections?: unknown; action?: unknown } | null;
  const db = adminDb();
  const ref = db.doc(batchPath(user.uid));
  const current = (await ref.get()).data() as EvaluationBatch | undefined;
  const origin = new URL(req.url).origin;

  if (body?.action === "stop") {
    if (!batchActive(current)) return Response.json({ ok: true });
    // A stalled batch has no step left to notice the Stop: close it here.
    await ref.set({ status: batchStalled(current) ? "stopped" : "stopping", updatedAt: Date.now() }, { merge: true });
    return Response.json({ ok: true });
  }
  if (body?.action === "resume") {
    if (!current || !batchStalled(current)) return new Response("Nothing to resume.", { status: 409 });
    await ref.set({ status: "running", origin, updatedAt: Date.now() }, { merge: true });
    after(async () => { if (await batchStep(user.uid, user.email)) await handOn(origin, user.uid); });
    return Response.json({ ok: true });
  }

  if (!anthropicConfigured()) return new Response("The engine isn't configured yet (ANTHROPIC_API_KEY).", { status: 503 });
  if (!process.env.CRON_SECRET) return new Response("Batch evaluation runs on the server and needs CRON_SECRET set, so each row can hand on to the next.", { status: 503 });
  if (batchActive(current) && !batchStalled(current)) return new Response("A batch is already running. Stop it first, or wait for it to finish.", { status: 409 });
  const rows = (Array.isArray(body?.rows) ? body.rows : [])
    .filter((r): r is { id: string; label: unknown } => !!r && typeof (r as { id?: unknown }).id === "string")
    .slice(0, BATCH_MAX).map((r) => ({ id: r.id, label: typeof r.label === "string" ? r.label.slice(0, 200) : r.id }));
  if (rows.length === 0) return new Response("Pick the rows to evaluate.", { status: 400 });
  let sections: string[] | null = null;
  if (body?.sections != null) {
    if (!parseEvaluationOptions(body.sections).ok) return new Response("Choose valid evaluation sections before scoring.", { status: 400 });
    sections = (body.sections as string[]).slice();
  }
  const today = typeof body?.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : new Date().toISOString().slice(0, 10);
  const now = Date.now();
  const batch: EvaluationBatch = { status: "running", rows, index: 0, results: [], current: null, today, sections, origin, email: user.email, startedAt: now, updatedAt: now };
  await ref.set(batch);
  after(async () => { if (await batchStep(user.uid, user.email)) await handOn(origin, user.uid); });
  return Response.json({ ok: true, rows: rows.length });
}
