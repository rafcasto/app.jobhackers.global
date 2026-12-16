import { test } from "node:test";
import assert from "node:assert/strict";
import { nextStepFor } from "../lib/pipeline/nextStep";
import { APPLY_MIN } from "../lib/pipeline/stages";

const row = (o: Partial<Parameters<typeof nextStepFor>[0]>) => ({ state: "evaluated" as const, report: undefined, score: undefined, tailoredCv: undefined, interviewPrep: undefined, ...o });

test("inbox and exits have no next step", () => {
  assert.equal(nextStepFor(row({ state: "discovered" })), null);
  for (const s of ["rejected", "discarded", "skip"] as const) assert.equal(nextStepFor(row({ state: s })), null);
});

test("evaluated rows follow the application page's rule", () => {
  assert.equal(nextStepFor(row({})), "Next: evaluate it");
  assert.match(nextStepFor(row({ report: "r", score: APPLY_MIN - 0.5 }))!, /skip/);
  assert.equal(nextStepFor(row({ report: "r", score: APPLY_MIN + 0.2 })), "Next: tailor your CV");
  assert.equal(nextStepFor(row({ report: "r", score: APPLY_MIN + 0.2, tailoredCv: "cv" })), "Next: apply");
});

test("later stages", () => {
  assert.match(nextStepFor(row({ state: "applied" }))!, /follow up/);
  assert.equal(nextStepFor(row({ state: "interview" })), "Next: prep for the interview");
  assert.equal(nextStepFor(row({ state: "interview", interviewPrep: "x" })), "Next: practise a round");
});
