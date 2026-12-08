import { test } from "node:test";
import assert from "node:assert/strict";
import { assessmentRow, assessmentSummary, deadlineIso, openAcross, submissionRow, takeHomesOf } from "../lib/pipeline/assessments";
import type { Application } from "../lib/pipeline/types";

const base = (o: Partial<Application> = {}): Application => ({ id: "a", company: "Acme", role: "Analyst", state: "interview", stateAt: "2026-12-01", discoveredAt: "2026-12-01", reportNum: 7, ...o });

test("assessment-log.mjs: rows built and validated by upstream, take-homes folded, open ones by deadline with the 48 h warning", () => {
  const app = base();
  const test1 = assessmentRow(app, { platform: "HackerRank", subject: "SQL", threshold: "70", score: "82%" }, "2026-12-02");
  assert.deepEqual([test1.kind, test1.reportNum, test1.threshold, test1.score], ["skills-test", "7", 70, 82]);
  assert.throws(() => assessmentRow(app, { platform: "x", subject: "y", score: "lots" }, "2026-12-02"), /--score must be a percentage/);
  assert.throws(() => assessmentRow(app, { platform: "x", subject: "y", deadline: "2026-12-10T17:00:00Z" }, "2026-12-02"), /need --kind take-home/);
  assert.equal(deadlineIso("2026-12-10T17:00", "Pacific/Auckland"), "2026-12-10T04:00:00Z");
  const th = assessmentRow(app, { kind: "take-home", platform: "email", subject: "Case study", deadline: "2026-12-10T04:00:00Z", deliverable: "file" }, "2026-12-02");
  const other = base({ id: "b", company: "Globex", reportNum: 9, assessments: [assessmentRow(base({ id: "b", company: "Globex", reportNum: 9 }), { kind: "take-home", platform: "Loom", subject: "Demo", deadline: "2026-12-20T09:00:00Z" }, "2026-12-02")] });
  const withRows = { ...app, assessments: [test1, th] };
  const open = openAcross([withRows, other], "UTC", new Date("2026-12-09T08:00:00Z"));
  assert.deepEqual(open.map((o) => [o.app.id, o.subject, o.warn, o.overdue, o.hoursLeft]), [["a", "Case study", true, false, 20], ["b", "Demo", false, false, 265]]);
  const submitted = { ...withRows, assessments: [test1, th, submissionRow(withRows, th, "2026-12-09", "sent the deck", "2026-12-09")] };
  assert.deepEqual(takeHomesOf(submitted).map((t) => [t.submittedAt, t.proof, t.deadline]), [["2026-12-09", "sent the deck", "2026-12-10T04:00:00Z"]]);
  assert.equal(openAcross([submitted], "UTC", new Date("2026-12-09T08:00:00Z")).length, 0);
  assert.deepEqual(assessmentSummary(submitted).aggregates.byPlatform, { HackerRank: { count: 1, staleFlagged: 0, passed: 1, failed: 0, unknownOutcome: 0 } });
});
