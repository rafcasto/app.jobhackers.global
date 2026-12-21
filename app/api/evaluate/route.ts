import { after } from "next/server";
import { anthropicConfigured } from "@/lib/anthropic/client";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isResponse } from "@/lib/server/auth";
import { executeEvaluation, startRun } from "@/lib/server/evaluate";
import { evaluateRowOnServer } from "@/lib/server/evaluateBatch";
import { isEvaluating, isRunning, type EvaluationRun, type RowEvaluationRun } from "@/lib/pipeline/evaluationRunState";
import type { BatchResult } from "@/lib/pipeline/evaluateRun";
import { parseEvaluationOptions } from "@/lib/modes/evaluatePrompt";
import type { Application } from "@/lib/pipeline/types";
import { gambitMessage, isPitch } from "@/lib/pipeline/pitch";

export const runtime = "nodejs";
// The run happens after the response (after()), inside this same limit — lib/pipeline/evaluationRunState.ts RUN_LIMIT_MS
// reads a run still "running" past it as cut off.
export const maxDuration = 300;

// Start an evaluation on the server and answer at once: the member may close the tab. Body: the member's message to the
// mode (built by the sheet), the posting, today, the liveness read, the focused sections (or none), and either the row
// to evaluate (`applicationId`) or the new row to create for a posting not yet on the tracker (`newRow`). Answers
// { runId, applicationId }; the browser follows `users/{uid}/evaluationRuns/{runId}`.
//
// `background: true` with an `applicationId` (Triage's Evaluate): no message from the browser — the server evaluates the
// row end to end as career-ops' batch does one row (lib/server/evaluateBatch.ts evaluateRowOnServer: fetch and liveness,
// the evaluation, the unattended gate defaults). Answers { applicationId, queued: true } at once; the row carries
// `evaluationQueuedAt` until its run starts, then `evaluationRun` as always. The bell reads the outcome off the row.

interface Body {
  message?: unknown; url?: unknown; jd?: unknown; today?: unknown; liveness?: unknown; sections?: unknown; autoPipeline?: unknown;
  background?: unknown;
  applicationId?: unknown; newRow?: { company?: unknown; role?: unknown; source?: unknown; market?: unknown };
}
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  if (!anthropicConfigured()) return new Response("The engine isn't configured yet (ANTHROPIC_API_KEY).", { status: 503 });
  const body = (await req.json().catch(() => null)) as Body | null;
  const message = str(body?.message, 400_000), jd = str(body?.jd, 300_000).trim(), url = str(body?.url, 2_000).trim();
  const today = typeof body?.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : new Date().toISOString().slice(0, 10);
  let sections: string[] | null = null;
  if (body?.sections != null) {
    if (!parseEvaluationOptions(body.sections).ok) return new Response("Choose valid evaluation sections before scoring.", { status: 400 });
    sections = (body.sections as string[]).slice();
  }
  const lv = body?.liveness as Application["liveness"] | null | undefined;
  const liveness = lv && typeof lv === "object" && typeof lv.result === "string" ? { result: lv.result, code: str(lv.code, 200), evidence: str(lv.evidence, 1_000), checkedAt: str(lv.checkedAt, 10) || today } as Application["liveness"] : null;

  const db = adminDb();
  const base = `users/${user.uid}`;
  let applicationId = typeof body?.applicationId === "string" ? body.applicationId : "";
  const now = Date.now();
  if (applicationId && body?.background === true) {
    const rowRef = db.doc(`${base}/applications/${applicationId}`);
    const snap = await rowRef.get();
    if (!snap.exists) return new Response("That row no longer exists.", { status: 404 });
    if (isEvaluating(snap.data() as Application, now)) return new Response("This row is already being evaluated. It updates when that run finishes.", { status: 409 });
    await rowRef.set({ evaluationQueuedAt: now }, { merge: true });
    const id = applicationId;
    after(async () => {
      let result: BatchResult;
      try { result = await evaluateRowOnServer(user.uid, user.email, id, { today, sections }); }
      catch (e) { result = { kind: "error", message: e instanceof Error ? e.message : "The evaluation didn't complete." }; }
      // An outcome reached before any run started (no posting text, a closed posting) gets a run of its own, so the row
      // stops reading as queued and the bell can say what happened.
      const row = (await rowRef.get()).data() as Application | undefined;
      const started = !!row?.evaluationRun && row.evaluationRun.startedAt >= now;
      if (!row || started || (result.kind !== "error" && result.kind !== "closed")) { await rowRef.update({ evaluationQueuedAt: null }).catch(() => {}); return; }
      const at = Date.now();
      const run: EvaluationRun = result.kind === "error"
        ? { status: "error", applicationId: id, startedAt: now, updatedAt: at, text: "", error: result.message }
        : { status: "done", applicationId: id, startedAt: now, updatedAt: at, text: `Posting closed — ${result.evidence}`, saved: false, to: "discarded" };
      const ref = await db.collection(`${base}/evaluationRuns`).add(run);
      await rowRef.set({ evaluationQueuedAt: null, evaluationRun: { id: ref.id, status: run.status, startedAt: now, updatedAt: at, viewedAt: null } satisfies RowEvaluationRun }, { merge: true });
    });
    return Response.json({ applicationId, queued: true });
  }
  if (applicationId) {
    const snap = await db.doc(`${base}/applications/${applicationId}`).get();
    if (!snap.exists) return new Response("That row no longer exists.", { status: 404 });
    const row = snap.data() as Application;
    if (isRunning(row.evaluationRun as RowEvaluationRun | undefined, now)) return new Response("This row is already being evaluated. It updates when that run finishes.", { status: 409 });
    // A pitch (no posting): career-ops' gambit is its evaluation, with the company and the role idea from the row.
    if (isPitch(row)) {
      const pitchMessage = gambitMessage(row, today);
      const runId = await startRun(user.uid, applicationId, { url: "", jd: "", sections: null, autoPipeline: false });
      after(() => executeEvaluation(user.uid, user.email, runId, applicationId, { message: pitchMessage, url: "", jd: "", today, liveness: null, sections: null, mode: "gambit" }).then(() => undefined));
      return Response.json({ runId, applicationId });
    }
  }
  if (!message.trim() || !jd) return new Response("Paste or fetch the posting first.", { status: 400 });
  if (!applicationId) {
    // A posting not yet on the tracker gets its row now, in the inbox, so the run — and a question it may ask — has a home.
    // createdAt is required: the browser lists rows with orderBy("createdAt"), which leaves out a document without it.
    const ref = await db.collection(`${base}/applications`).add({
      company: str(body?.newRow?.company, 200) || "Unknown company", role: str(body?.newRow?.role, 200) || "Unknown role",
      url, jd, liveness, source: str(body?.newRow?.source, 200) || "pasted",
      ...(body?.newRow?.market === "visible" || body?.newRow?.market === "hidden" ? { market: body.newRow.market } : {}), industry: "", score: null,
      state: "discovered", stateAt: today, discoveredAt: today, appliedAt: null, discardReason: null, notes: "", createdAt: now, updatedAt: now,
    });
    applicationId = ref.id;
    await db.collection(`${base}/statusEvents`).add({ applicationId, from: null, to: "discovered", at: today, source: "mode", note: "Added for evaluation", createdAt: now });
  }

  const runId = await startRun(user.uid, applicationId, { url, jd, sections, autoPipeline: body?.autoPipeline === true });
  after(() => executeEvaluation(user.uid, user.email, runId, applicationId, { message, url, jd, today, liveness, sections }).then(() => undefined));
  return Response.json({ runId, applicationId });
}
