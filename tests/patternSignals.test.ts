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
