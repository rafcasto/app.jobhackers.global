// career-ops' batch, on the server: evaluate inbox rows one after another, headless, with nobody watching. The batch is
// one document per member (`users/{uid}/settings/evaluationBatch`, lib/pipeline/evaluationBatch.ts); each step evaluates
// one row inside its own request — the 300 s limit is per row, not per batch — then hands the batch on by calling
// /api/evaluate/batch/continue with CRON_SECRET. The member may close the page; Stop takes effect before the next row.

import { adminDb } from "../firebase/admin";
import { fetchPosting } from "./postingFetch";
import { executeEvaluation, startRun } from "./evaluate";
import { evaluationAsk, priorRows } from "../pipeline/evaluationAsk";
import { gambitMessage, isPitch } from "../pipeline/pitch";
import { priorContactLines } from "../pipeline/evaluation";
import { isRunning } from "../pipeline/evaluationRunState";
import { BATCH_DOC, type BatchRow, type EvaluationBatch } from "../pipeline/evaluationBatch";
import type { BatchResult } from "../pipeline/evaluateRun";
import type { PostingFetch } from "../posting/posting";
import type { Application } from "../pipeline/types";

export const batchPath = (uid: string) => `users/${uid}/${BATCH_DOC}`;

/** One inbox row, end to end: fetch and liveness, the evaluation, career-ops' unattended gate defaults. */
export async function evaluateRowOnServer(uid: string, email: string | null, appId: string, o: { today: string; sections: string[] | null }): Promise<BatchResult> {
  const db = adminDb();
  const rowRef = db.doc(`users/${uid}/applications/${appId}`);
  const snap = await rowRef.get();
  if (!snap.exists) return { kind: "error", message: "The row no longer exists." };
  const app = { id: snap.id, ...(snap.data() as Omit<Application, "id">) } as Application;
  if (isRunning(app.evaluationRun)) return { kind: "error", message: "Already being evaluated." };
  // A pitch has no posting to fetch: career-ops' gambit runs as its evaluation, unattended.
  if (isPitch(app)) {
    const runId = await startRun(uid, appId, { url: "", jd: "", sections: null, autoPipeline: false });
    return executeEvaluation(uid, email, runId, appId, { message: gambitMessage(app, o.today), url: "", jd: "", today: o.today, liveness: null, sections: null, mode: "gambit" }, { headless: true });
  }

  let jd = (app.jd ?? "").trim();
  let fetched: PostingFetch | null = null;
  if (app.url) {
    try {
      fetched = await fetchPosting(app.url);
      if (!jd && fetched.text.trim()) jd = [fetched.title && fetched.company ? `${fetched.title} — ${fetched.company}` : fetched.title, fetched.location ? `Location: ${fetched.location}` : "", "", fetched.text].filter((l, i) => i === 2 || l).join("\n").trim();
    } catch { /* the row's own text, if it has some, is still evaluated */ }
  }
  const liveness = fetched ? { result: fetched.liveness.result, code: fetched.liveness.code, evidence: fetched.liveness.evidence, checkedAt: o.today } : app.liveness ?? null;
  if (fetched?.liveness.result === "closed") {
    const note = `Posting closed — ${fetched.liveness.evidence}`;
    await db.collection(`users/${uid}/statusEvents`).add({ applicationId: appId, from: app.state, to: "discarded", at: o.today, source: "mode", note, createdAt: Date.now() });
    await rowRef.set({ state: "discarded", stateAt: o.today, discardReason: "posting_closed", liveness, ...(jd ? { jd } : {}), updatedAt: Date.now() }, { merge: true });
    return { kind: "closed", evidence: fetched.liveness.evidence };
  }
  if (!jd) return { kind: "error", message: "No posting text on the row, and the URL gave none — open it and paste the posting." };

  const all = (await db.collection(`users/${uid}/applications`).select("company", "role", "url", "state", "stateAt", "appliedAt").get()).docs.map((d) => ({ id: d.id, ...d.data() }) as Application);
  const priors = priorRows(all, { url: app.url ?? "", company: app.company, role: app.role, excludeId: appId });
  const history = priorContactLines(all, app.company, o.today, appId);
  const message = evaluationAsk({ today: o.today, url: app.url ?? "", jd, fetched, existing: app, priors, history });
  const runId = await startRun(uid, appId, { url: app.url ?? "", jd, sections: o.sections, autoPipeline: false });
  return executeEvaluation(uid, email, runId, appId, { message, url: app.url ?? "", jd, today: o.today, liveness, sections: o.sections }, { headless: true });
}

/**
 * One step: the next row, then the hand-off. A batch asked to stop stops here; one with nothing left is done. Returns
 * whether there is more to do — the caller hands on.
 */
export async function batchStep(uid: string, email: string | null): Promise<boolean> {
  const db = adminDb();
  const ref = db.doc(batchPath(uid));
  const batch = (await ref.get()).data() as EvaluationBatch | undefined;
  if (!batch || (batch.status !== "running" && batch.status !== "stopping")) return false;
  if (batch.status === "stopping" || batch.index >= batch.rows.length) {
    await ref.set({ status: batch.status === "stopping" ? "stopped" : "done", current: null, updatedAt: Date.now() }, { merge: true });
    return false;
  }
  const row: BatchRow = batch.rows[batch.index];
  await ref.set({ current: row.label, updatedAt: Date.now() }, { merge: true });
  let result: BatchResult;
  try { result = await evaluateRowOnServer(uid, email, row.id, { today: batch.today, sections: batch.sections }); }
  catch (e) { result = { kind: "error", message: e instanceof Error ? e.message : "The evaluation didn't complete." }; }
  // Read again: Stop may have been pressed while this row ran.
  const after = (await ref.get()).data() as EvaluationBatch | undefined;
  const index = batch.index + 1;
  const stopping = after?.status === "stopping";
  const finished = index >= batch.rows.length || stopping;
  await ref.set({ index, results: [...(after?.results ?? batch.results), { label: row.label, result }], current: null, status: finished ? (stopping ? "stopped" : "done") : "running", updatedAt: Date.now() }, { merge: true });
  return !finished;
}

/** Hand the batch on to a fresh request, so the next row gets its own time limit. */
export async function handOn(origin: string, uid: string): Promise<boolean> {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  try {
    const res = await fetch(`${origin}/api/evaluate/batch/continue`, { method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, body: JSON.stringify({ uid }) });
    return res.ok;
  } catch { return false; }
}
