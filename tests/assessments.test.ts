import { test } from "node:test";
import assert from "node:assert/strict";
import { assessmentRow, assessmentSummary, deadlineIso, deadlineLocal, editedAssessments, openAcross, submissionRow, takeHomesOf, withoutAssessment } from "../lib/pipeline/assessments";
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

test("correcting an entry: a skills test in place with its date, a take-home's rows as one so cleared fields stay cleared", () => {
  const app = base();
  const sql = assessmentRow(app, { platform: "HackerRank", subject: "SQL", score: "28" }, "2026-12-02");
  const excel = assessmentRow(app, { platform: "eSkill", subject: "Excel" }, "2026-12-03");
  const th = assessmentRow(app, { kind: "take-home", platform: "email", subject: "Case study", deadline: "2026-12-10T04:00:00Z", deliverable: "file" }, "2026-12-02");
  const sent = submissionRow(app, th, "2026-12-09", "sent the deck", "2026-12-09");
  const logged = { ...app, assessments: [sql, th, excel, sent] };

  const fixed = editedAssessments(logged, sql, { platform: "HackerRank", subject: "SQL", threshold: "70", score: "82" });
  assert.deepEqual(fixed.map((r) => r.subject), ["SQL", "Case study", "Excel", "Case study"]);
  assert.deepEqual([fixed[0].date, fixed[0].threshold, fixed[0].score], ["2026-12-02", 70, 82]);
  assert.throws(() => editedAssessments(logged, sql, { platform: "HackerRank", subject: "SQL", score: "lots" }), /must be a percentage/);

  const [current] = takeHomesOf(logged);
  const reopened = editedAssessments(logged, current, { platform: "email", subject: "Case study v2" });
  assert.deepEqual(reopened.map((r) => r.subject), ["SQL", "Case study v2", "Excel"]);
  assert.deepEqual([reopened[1].date, reopened[1].deadline, reopened[1].deliverable, reopened[1].submittedAt, reopened[1].proof], ["2026-12-02", null, null, null, null]);

  const demo = assessmentRow(app, { kind: "take-home", platform: "Loom", subject: "Demo" }, "2026-12-04");
  assert.throws(() => editedAssessments({ ...logged, assessments: [th, demo] }, demo, { platform: "Loom", subject: "case study" }), /already have a take-home/);
  assert.equal(deadlineLocal("2026-12-10T04:00:00Z", "Pacific/Auckland"), "2026-12-10T17:00");
  assert.equal(deadlineLocal(null, "UTC"), "");
});

test("deleting an entry: only that skills test; a take-home goes with its submission; a missing one is refused", () => {
  const app = base();
  const first = assessmentRow(app, { platform: "HackerRank", subject: "SQL", score: "40" }, "2026-12-02");
  const retake = assessmentRow(app, { platform: "HackerRank", subject: "SQL", score: "80" }, "2026-12-05");
  const th = assessmentRow(app, { kind: "take-home", platform: "email", subject: "Case study" }, "2026-12-02");
  const rows = [first, th, retake, submissionRow(app, th, "2026-12-09", "", "2026-12-09")];
  assert.deepEqual(withoutAssessment(rows, retake), [first, th, rows[3]]);
  assert.deepEqual(withoutAssessment(rows, takeHomesOf({ ...app, assessments: rows })[0]), [first, retake]);
  assert.throws(() => withoutAssessment([first], retake), /already gone/);
});
