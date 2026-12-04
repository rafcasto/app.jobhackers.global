import { test } from "node:test";
import assert from "node:assert/strict";
import { bandForScore, funnelRank, isBestFit, isDiscardReason, stageOf, STATES, FUNNEL_STAGES, DISCARD_REASONS } from "../lib/pipeline/stages";

test("score bands follow career-ops' score-action table", () => {
  assert.equal(bandForScore(4.5), "strong_apply");
  assert.equal(bandForScore(4.0), "apply");
  assert.equal(bandForScore(3.9), "maybe");
  assert.equal(bandForScore(2.9), "skip");
  assert.equal(bandForScore(null), null);
  assert.equal(bandForScore(5.1), null);
  assert.equal(isBestFit(4.0), true);
  assert.equal(isBestFit(3.99), false);
});

test("the eleven canonical states plus the inbox", () => {
  assert.equal(STATES.length, 12);
  assert.ok(STATES.includes("discovered") && STATES.includes("hired") && STATES.includes("skip"));
});

test("funnel ranks match funnel-stages.mjs — a rejection proves a response", () => {
  assert.deepEqual(FUNNEL_STAGES.map(funnelRank), [1, 2, 3, 4, 5, 6]);
  assert.equal(funnelRank("rejected"), 2);
  assert.equal(funnelRank("evaluated"), 0);
  assert.equal(funnelRank("skip"), 0);
  assert.equal(funnelRank("discovered"), 0);
});

test("states group under stages; exits have none", () => {
  assert.equal(stageOf("speculative"), "evaluated");
  assert.equal(stageOf("assessment"), "assessment");
  assert.equal(stageOf("rejected"), null);
});

test("discard reasons are the eight canonical ids", () => {
  assert.equal(DISCARD_REASONS.length, 8);
  assert.ok(isDiscardReason("posting_closed"));
  assert.ok(!isDiscardReason("red-flags"));
});
