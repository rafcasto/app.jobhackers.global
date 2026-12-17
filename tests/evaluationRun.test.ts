import { test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLE_REPORT_MD } from "../lib/modes/careerops/upstream.generated";
import { STOP_NOTE_PREFIX, parseMachineSummary } from "../lib/pipeline/evaluation";
import { evaluatedNote, evaluatedRow, evaluationOutcome, named } from "../lib/pipeline/evaluationOutcome";
import { evaluationAsk } from "../lib/pipeline/evaluationAsk";
import { RUN_LIMIT_MS, effectiveStatus, isRunning, runBadge } from "../lib/pipeline/evaluationRunState";

const JD = "Senior Engineer — Acme AI\nBuild things.";

test("a gate waits for the member; a stopped or empty answer is an error, never a report", () => {
  const gate = evaluationOutcome("## Gate\nDealbreaker: on-site 5 days.\nneeds_confirmation: dealbreaker \"5 days on site\"", { jd: JD, workbook: {} });
  assert.equal(gate.kind, "gate");
  const cut = evaluationOutcome(`${SAMPLE_REPORT_MD.slice(0, 2000)}${STOP_NOTE_PREFIX}max_tokens — the cap_`, { jd: JD, workbook: {} });
  assert.equal(cut.kind, "error");
  assert.match(cut.kind === "error" ? cut.message : "", /stopped before finishing: max_tokens/);
  assert.equal(evaluationOutcome("", { jd: JD, workbook: {} }).kind, "error");
});

test("the sample report saves itself, with the JD archived; one without a Machine Summary waits for review", () => {
  const out = evaluationOutcome(SAMPLE_REPORT_MD, { jd: JD, workbook: {} });
  assert.ok(out.kind === "done" || out.kind === "review", out.kind);
  if (out.kind === "done") assert.ok(out.text.includes("Build things."));
  const noSummary = evaluationOutcome(SAMPLE_REPORT_MD.replace(/## Machine Summary[\s\S]*$/, ""), { jd: JD, workbook: {} });
  assert.equal(noSummary.kind, "review");
});

test("an inbox row moves to Evaluated (or Skip on a hard stop); a row further along keeps its state", () => {
  const s = parseMachineSummary(SAMPLE_REPORT_MD)!;
  assert.ok(s, "the sample has a Machine Summary");
  const base = { report: "r", url: "u", jd: JD, liveness: null, sections: null, today: "2026-12-17" };
  const fresh = evaluatedRow({ ...s, hard_stop: false }, { ...base, row: { state: "discovered", company: "Unknown company", role: "Unknown role" } });
  assert.equal(fresh.to, "evaluated");
  assert.equal(fresh.patch.state, "evaluated");
  assert.equal(evaluatedRow({ ...s, hard_stop: true }, { ...base, row: { state: "discovered", company: "", role: "" } }).to, "skip");
  const later = evaluatedRow(s, { ...base, row: { state: "applied", company: "Acme", role: "Eng" } });
  assert.equal(later.to, "applied");
  assert.equal("state" in later.patch, false);
  assert.match(evaluatedNote(s, true), /^Re-evaluated /);
});

test("a run past the time limit reads as cut off; badges say what is waiting", () => {
  const now = 10_000_000;
  const fresh = { id: "r", status: "running" as const, startedAt: now - 60_000, updatedAt: now - 1_000 };
  assert.equal(effectiveStatus(fresh, now), "running");
  assert.equal(isRunning(fresh, now), true);
  const stale = { ...fresh, startedAt: now - RUN_LIMIT_MS - 1 };
  assert.equal(effectiveStatus(stale, now), "error");
  assert.equal(isRunning(stale, now), false);
  assert.equal(runBadge(fresh, now), "Evaluating…");
  assert.equal(runBadge({ ...fresh, status: "gate" }, now), "Needs your answer");
  assert.equal(runBadge({ ...fresh, status: "done" }, now), null);
  assert.equal(runBadge({ ...fresh, status: "error", updatedAt: now - 2 * 86_400_000 }, now), null);
  assert.equal(runBadge(null, now), null);
});

test("batch: active while running or stopping; stalled when nothing moved past one row's limit; tally by kind", async () => {
  const { batchActive, batchStalled, batchTally } = await import("../lib/pipeline/evaluationBatch");
  const now = 50_000_000;
  assert.equal(batchActive({ status: "running" }), true);
  assert.equal(batchActive({ status: "stopping" }), true);
  assert.equal(batchActive({ status: "done" }), false);
  assert.equal(batchActive(null), false);
  assert.equal(batchStalled({ status: "running", updatedAt: now - 60_000 }, now), false);
  assert.equal(batchStalled({ status: "running", updatedAt: now - RUN_LIMIT_MS - 61_000 }, now), true);
  assert.equal(batchStalled({ status: "done", updatedAt: 0 }, now), false);
  assert.equal(batchTally([
    { label: "a", result: { kind: "evaluated", score: 4, decision: "APPLY" } },
    { label: "b", result: { kind: "evaluated", score: 3, decision: "SKIP" } },
    { label: "c", result: { kind: "needs-answer", note: "agency" } },
    { label: "d", result: { kind: "error", message: "x" } },
  ]), "2 scored, 1 need your answer, 1 failed");
});

test("the message helpers are pure and shared: the server batch builds the same ask as the sheet", async () => {
  const ask = evaluationAsk({ today: "2026-12-17", url: "https://x.io/j/1", jd: "The posting.", priors: [], history: [] });
  assert.match(ask, /^Today: 2026-12-17\nPosting URL: https:\/\/x\.io\/j\/1/);
  assert.ok(ask.endsWith("The posting."));
});

test("a summary that doesn't know the employer leaves the row's name alone", () => {
  for (const v of ["?", " ? ", "Unknown", "unknown company", "N/A", "Not stated", "—", "Confidential", "", undefined]) assert.equal(named(v), "", String(v));
  for (const v of ["Xero", "Trade Me", "Fisher & Paykel"]) assert.equal(named(v), v);
});

test("the company the member types reaches the evaluation, over the row's placeholder", () => {
  const ask = evaluationAsk({ today: "2026-12-17", url: "", jd: "Senior QA Specialist\n\nWe test things.", priors: [], history: [], entered: { company: "Xero", role: "", source: "referral" } });
  assert.match(ask, /Company, as the member gave it: Xero/);
  assert.match(ask, /Source the member gave: referral/);
  assert.doesNotMatch(ask, /Role, as the member gave it/);
  const none = evaluationAsk({ today: "2026-12-17", url: "", jd: "x", priors: [], history: [], existing: { company: "Unknown company", role: "Unknown role" } as never });
  assert.doesNotMatch(none, /as the member gave it/);
});
