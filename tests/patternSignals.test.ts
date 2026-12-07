import { test } from "node:test";
import assert from "node:assert/strict";
import { patternSignals, weeklyActivity } from "../lib/pipeline/patternSignals";
import { extractBlockerType, extractTechMentions } from "../lib/analytics/careerops/patterns-report.mjs";
import type { Application, StatusEvent } from "../lib/pipeline/types";

const report = (archetype: string, hard: string[]) => `# Eval\n\n## Machine Summary\n\n\`\`\`yaml\narchetype: "${archetype}"\nscore: 3.1\nhard_stops:\n${hard.map((h) => `  - "${h}"`).join("\n") || "  []"}\n\`\`\`\n`;
const app = (i: number, o: Partial<Application>): Application => ({ id: `a${i}`, company: `Co${i}`, role: "Software Engineer", state: "applied", stateAt: "2026-11-10", discoveredAt: "2026-11-02", ...o });

test("report signals: analyze-patterns' blockers, tech gaps, discard reasons, role-family rate over the rows", () => {
  const apps = [
    app(1, { state: "rejected", report: report("Platform", ["Requires 5 years of Kubernetes", "US-only residency"]) }),
    app(2, { state: "rejected", report: report("Platform", ["Kubernetes and Terraform in production"]) }),
    app(3, { state: "interview", report: report("Platform", []) }),
    app(4, { state: "applied" }),
    app(5, { state: "applied", role: "Data Analyst" }),
    app(6, { state: "discarded", discardReason: "geo_restriction", report: report("Data", ["On-site in Berlin"]) }),
  ];
  const events: StatusEvent[] = [
    { id: "e1", applicationId: "a1", from: "applied", to: "interview", at: "2026-11-05", source: "web" },
    { id: "e2", applicationId: "a1", from: "interview", to: "rejected", at: "2026-11-09", source: "web" },
  ];
  const s = patternSignals(apps, events);
  assert.ok(s.ready);
  if (!s.ready) return;
  assert.equal(s.techStackGaps[0].skill, "Kubernetes");
  assert.equal(s.techStackGaps[0].frequency, 2);
  assert.ok(s.blockerAnalysis.some((b) => b.blocker === "geo-restriction"));
  assert.equal(s.discardReasonStats[0].reason, "geo_restriction");
  assert.equal(s.roleFamily.basis, "ledger");
  const platform = s.roleFamily.families.find((f) => f.family === "Platform")!;
  assert.equal(platform.interviews, 2, "a rejection after an interview still counts (the ledger)");
  assert.equal(platform.ci95Pct, null, "no interval under 20 applications");
  assert.ok(s.roleFamily.families.some((f) => f.family === "Data and reporting"));
  const few = patternSignals(apps.slice(0, 3), []);
  assert.ok(!few.ready && few.message.startsWith("Not enough data: 3/5"));
});

test("upstream's tech and blocker readers; weekly activity in ISO weeks", () => {
  assert.deepEqual(extractTechMentions("Strong C++ and Go-based services; ready to go on-site"), ["C++", "Go"]);
  assert.equal(extractBlockerType({ description: "Visa sponsorship not offered", severity: "hard stop" }), "geo-restriction");
  assert.equal(extractBlockerType({ description: "Python", severity: "nice to have" }), null);
  const w = weeklyActivity([app(1, { discoveredAt: "2026-11-02" }), app(2, { discoveredAt: "2026-11-03" }), app(3, { discoveredAt: "2026-11-10" })]);
  assert.deepEqual(w.map((x) => [x.week, x.count]), [["2026-W45", 2], ["2026-W46", 1]]);
});

const reportWith = (yaml: string) => `# Eval\n\n## Machine Summary\n\n\`\`\`yaml\narchetype: "Platform"\nscore: 3.4\n${yaml}\n\`\`\`\n`;
const summary = (via: string | null) => ({ archetype: "Platform", seniority: "", remote: "", risk_level: "", final_decision: "", hard_stop: false, via });

test("predicted discard reasons (#2785): canonical ids counted by spelling, the rest listed apart, coverage honest", () => {
  const apps = [
    app(1, { state: "rejected", discardReason: "salary_too_low", report: reportWith("discard_reasons:\n  - Salary Too Low\n  - \"geo_restriction: relocation required\"") }),
    app(2, { state: "applied", report: reportWith("discard_reasons:\n  - salary-too-low\n  - visa sponsorship") }),
    app(3, { state: "interview", report: reportWith("discard_reasons: []") }),
    app(4, { state: "applied", report: reportWith("hard_stops: []") }),
    app(5, { state: "applied" }),
  ];
  const s = patternSignals(apps, []);
  assert.ok(s.ready);
  if (!s.ready) return;
  assert.equal(s.predicted.base, 3, "an explicit [] is prediction data; a missing field is not");
  assert.deepEqual(s.predicted.stats.map((r) => [r.reason, r.frequency, r.percentage]), [["salary_too_low", 2, 67], ["geo_restriction", 1, 33]]);
  assert.deepEqual(s.predicted.other.reasons, [{ reason: "visa sponsorship", frequency: 1 }]);
  assert.equal(s.predicted.other.vocabularyLoaded, true);
  assert.equal(s.predicted.coverage.entriesWithReports, 4);
  assert.equal(s.predicted.coverage.entriesWithPredictions, 2);
  assert.equal(s.predicted.coverage.entriesWithBothSources, 1);
});

test("via channels (#1596): agency vs direct from the report's via, unknown without a report, top agency recommended", () => {
  const apps: Application[] = [];
  for (let i = 0; i < 8; i++) apps.push(app(i, { state: i < 6 ? "interview" : "rejected", summary: summary(i % 2 ? "HAYS " : "Hays") }));
  apps.push(app(8, { state: "rejected", summary: summary("Randstad") }));
  for (let i = 9; i < 13; i++) apps.push(app(i, { state: "rejected", summary: summary(null) }));
  apps.push(app(13, { state: "applied" }), app(14, { state: "discarded", summary: summary("Hays") }));
  const s = patternSignals(apps, []);
  assert.ok(s.ready);
  if (!s.ready) return;
  const v = s.via;
  assert.equal(v.agencySubmitted, 9);
  assert.equal(v.directSubmitted, 4);
  assert.equal(v.unknownVia, 1, "a submitted row with no report is in neither channel");
  assert.equal(v.directAdvanceRate, 0);
  const hays = v.breakdown.find((a) => a.agency === "Hays")!;
  assert.deepEqual([hays.total, hays.advanced, hays.advanceRate, hays.sufficientSample], [8, 6, 75, true], "case and spacing merge; discarded is not submitted");
  assert.equal(v.breakdown.find((a) => a.agency === "Randstad")!.sufficientSample, false);
  assert.equal(v.overallAdvanceRate, 43);
  assert.equal(v.topAgency?.agency, "Hays");
});
