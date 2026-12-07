import { test } from "node:test";
import assert from "node:assert/strict";
import { computeCalibration, journalOf, ledgerReached, OUTCOME_MAP, type OutcomeEntry, type OutcomeType } from "../lib/pipeline/calibrate";
import type { Application, StatusEvent } from "../lib/pipeline/types";
import type { ApplicationState } from "../lib/pipeline/stages";

// calibrate.mjs's own self-test cases, on the app's data.
const mk = (id: string, score: number | null, state: ApplicationState, outcome?: OutcomeType): Application => ({
  id, company: `C${id}`, role: "R", score, state, stateAt: "2026-11-01", discoveredAt: "2026-10-01",
  outcomes: outcome ? [{ at: "2026-11-20", type: outcome }] : undefined,
});

test("journal: the last entry wins; feedback is collected verbatim", () => {
  const outcomes: OutcomeEntry[] = [{ at: "2026-08-01", type: "interview_progress", stage: "phone screen" }, { at: "2026-08-20", type: "rejected", stage: "onsite", feedback: "Strong system design, gaps in Go depth" }];
  const j = journalOf({ ...mk("7", 4, "rejected"), outcomes });
  assert.equal(j.latestType, "rejected");
  assert.deepEqual(j.feedback, ["Strong system design, gaps in Go depth"]);
});

test("separating; in-flight excluded; an offer counts only on the offer tier", () => {
  const sep = computeCalibration([mk("1", 4.6, "hired", "hired"), mk("2", 4.7, "interview", "interview_only"), mk("3", 3.2, "discarded", "no_response"), mk("4", 3.1, "rejected", "rejected"), mk("5", 4.0, "responded")], [], { minBandN: 2 });
  assert.equal(sep.verdict.kind, "separating");
  assert.equal(sep.resolved, 4); assert.equal(sep.inFlight, 1);
  assert.equal(sep.bands.find((b) => b.band === ">=4.5")!.offers, 1);
});

test("inverted when the low band converts better", () => {
  const inv = computeCalibration([mk("1", 4.6, "applied", "no_response"), mk("2", 4.7, "applied", "rejected"), mk("3", 3.2, "applied", "hired"), mk("4", 3.1, "applied", "interview_only")], [], { minBandN: 2 });
  assert.equal(inv.verdict.kind, "inverted");
});

test("floor honesty: one resolved outcome withholds every rate", () => {
  const thin = computeCalibration([mk("1", 4.6, "hired", "hired")], [], { minBandN: 5 });
  assert.ok(thin.bands.every((b) => b.interviewRate === null));
  assert.equal(thin.verdict.kind, "insufficient");
});

test("the ledger resolves a row that passed through Interview even if it now reads Rejected; unscored rows are counted apart", () => {
  const events: StatusEvent[] = [{ id: "e1", applicationId: "1", from: "applied", to: "interview", at: "2026-11-05", source: "web" }, { id: "e2", applicationId: "1", from: "interview", to: "rejected", at: "2026-11-09", source: "web" }];
  assert.deepEqual(ledgerReached(events).get("1"), { reachedInterview: true, reachedOffer: false });
  const c = computeCalibration([mk("1", 4.2, "rejected"), mk("2", null, "interview"), mk("3", 4.0, "evaluated")], events, { minBandN: 1 });
  assert.equal(c.resolved, 1); assert.equal(c.unscored, 1);
  assert.equal(c.bands.find((b) => b.band === "4.0-4.4")!.interviews, 1);
});

test("outcome.md's tracker mapping", () => {
  assert.equal(OUTCOME_MAP.offer_declined.state, "discarded");
  assert.equal(OUTCOME_MAP.no_response.state, "discarded");
  assert.equal(OUTCOME_MAP.interview_progress.state, "interview");
});

test("compare: ids capped at three; Block A's field rows aligned by label", async () => {
  const { compareIds, summaryFields, alignedRows } = await import("../lib/pipeline/compare");
  assert.deepEqual(compareIds("a, b,a,c,d"), ["a", "b", "c"]);
  const report = "# Evaluation: Acme\n\n```\n| x | y |\n|---|---|\n| no | no |\n```\n\n## A) Role Summary\n\n| Field | Value |\n|---|---|\n| **Archetype** | AI Platform |\n| Remote | Full |\n\n| a | b | c |\n|---|---|---|\n";
  assert.deepEqual(summaryFields(report), [{ label: "Archetype", value: "AI Platform" }, { label: "Remote", value: "Full" }]);
  const rows = alignedRows([{ ...mk("1", 4, "evaluated"), report }, { ...mk("2", 3, "evaluated"), report: "| Field | Value |\n|---|---|\n| Comp | 200k |\n" }]);
  assert.deepEqual(rows.map((r) => r.label), ["Archetype", "Remote", "Comp"]);
  assert.deepEqual(rows[2].values, ["—", "200k"]);
});

test("kit: upstream's JSON extraction, bounded fields, a missing score stays null", async () => {
  const { parseKit, answersMarkdown } = await import("../lib/pipeline/kit");
  const k = parseKit('Here you go:\n```json\n{"company":"Acme","role":"Head of AI","matchScore":7,"gaps":["Go"],"answers":[{"question":"Why us?","answer":"Because.","needsConfirmation":true}],"coverLetter":"Dear","tailoredCvMarkdown":"# CV","outreach":{"linkedinRecruiterNote":"Hi"}}\n```')!;
  assert.equal(k.company, "Acme"); assert.equal(k.matchScore, 5); assert.equal(k.outreach.linkedinRecruiterNote, "Hi"); assert.equal(k.outreach.postApplicationEmail, "");
  assert.equal(parseKit('{"company":"B"}')!.matchScore, null);
  assert.equal(parseKit("no json here"), null);
  assert.match(answersMarkdown("Acme", "Head of AI", k.answers), /### 1\. Why us\?\n> Because\.\n\n_Needs your confirmation\._/);
});
