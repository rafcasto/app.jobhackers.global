import { test } from "node:test";
import assert from "node:assert/strict";
import { RUN_LIMIT_MS, NOTICE_DAYS } from "../lib/pipeline/evaluationRunState";
import { VERSION_CAP, addVersion, draftNotices, draftStatus, isBackgroundDraft, versionsOf } from "../lib/pipeline/draftRunState";

test("versions: every run is kept newest first, the same text once, the oldest dropped past the cap", () => {
  assert.deepEqual(versionsOf(null, ""), []);
  // A draft saved before versions existed reads as version 1.
  const legacy = versionsOf(undefined, "old draft");
  assert.deepEqual(legacy, [{ n: 1, at: 0, text: "old draft" }]);
  const two = addVersion(legacy, "new draft", 50);
  assert.deepEqual(two.map((v) => [v.n, v.text]), [[2, "new draft"], [1, "old draft"]]);
  assert.equal(addVersion(two, "old draft", 60).length, 2);
  assert.equal(addVersion(two, "   ", 60).length, 2);
  let many = two;
  for (let i = 0; i < VERSION_CAP + 2; i++) many = addVersion(many, `draft ${i}`, 100 + i);
  assert.equal(many.length, VERSION_CAP);
  // Numbers are never reused, even after the oldest are dropped.
  assert.equal(many[0].n, VERSION_CAP + 4);
  assert.equal(versionsOf(many, "anything").length, VERSION_CAP);
});

test("the slow drafts run on the server; a run past the time limit reads as cut off", () => {
  assert.equal(isBackgroundDraft("research") && isBackgroundDraft("tailoredCv") && isBackgroundDraft("coverLetter"), true);
  assert.equal(isBackgroundDraft("answers") || isBackgroundDraft("toString"), false);
  const now = 1_000_000_000;
  assert.equal(draftStatus(null, now), null);
  assert.equal(draftStatus({ status: "running", startedAt: now - 1_000 }, now), "running");
  assert.equal(draftStatus({ status: "running", startedAt: now - RUN_LIMIT_MS - 1 }, now), "error");
});

test("the bell: a draft stays until the member opens it", () => {
  const now = 2_000_000_000, min = 60_000;
  const run = (status: "running" | "done" | "error", ago: number, viewedAt: number | null = null) => ({ id: "r", status, startedAt: now - ago - min, updatedAt: now - ago, viewedAt });
  const notices = draftNotices([
    { id: "a", company: "Acme", role: "Eng", draftRuns: { research: run("done", 5 * min), tailoredCv: run("running", 0), coverLetter: run("done", 9 * min, now - min) } },
    { id: "b", company: "Beta", role: "Eng", draftRuns: { research: run("error", 2 * min), coverLetter: run("done", (NOTICE_DAYS + 1) * 24 * 60 * min) } },
    { id: "c", company: "Gamma", role: "Eng", draftRuns: null },
  ], now);
  assert.deepEqual(notices.map((n) => `${n.id}:${n.key}:${n.kind}`).sort(), ["a:research:ready", "a:tailoredCv:running", "b:research:error"]);
});
