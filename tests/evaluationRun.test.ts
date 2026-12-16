import { test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLE_REPORT_MD } from "../lib/modes/careerops/upstream.generated";
import { STOP_NOTE_PREFIX, parseMachineSummary } from "../lib/pipeline/evaluation";
import { evaluatedNote, evaluatedRow, evaluationOutcome } from "../lib/pipeline/evaluationOutcome";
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
