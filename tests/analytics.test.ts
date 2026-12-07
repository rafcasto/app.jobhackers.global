import { test } from "node:test";
import assert from "node:assert/strict";
import { bestDecidedSegment, classifyOutcome, locationOf, sankey, scoreThresholdFrom, segments, statsMetrics, usdPayMax, vendorRates, worstDecidedSegment } from "../lib/pipeline/analytics";
import type { Application, StatusEvent } from "../lib/pipeline/types";
import type { ApplicationState } from "../lib/pipeline/stages";

const app = (id: string, state: ApplicationState, over: Partial<Application> = {}): Application => ({ id, company: `C${id}`, role: "Senior ML Engineer", state, stateAt: "2026-11-01", discoveredAt: "2026-10-01", ...over });

test("pay: only USD figures, the top of the range", () => {
  assert.equal(usdPayMax("$180,000 – $220,000"), 220000);
  assert.equal(usdPayMax("USD 150k-190k"), 190000);
  assert.equal(usdPayMax("NZD 180,000"), null);
  assert.equal(usdPayMax("not stated"), null);
});

test("location: the scan's note, else the posting's Location line", () => {
  assert.equal(locationOf(app("1", "evaluated", { notes: "Location: Toronto, ON" })), "Toronto, ON");
  assert.equal(locationOf(app("2", "evaluated", { jd: "Head of AI — Acme\nLocation: Munich\n\nAbout" })), "Munich");
});

test("upstream's metrics on the app's rows: archetypes, work modes, fit tiers, pay", () => {
  const rows = [
    app("1", "applied", { score: 4.6, summary: { archetype: "AI Platform / LLMOps", seniority: "", remote: "full", risk_level: "", final_decision: "", hard_stop: false, advertised_comp: "$200k" } }),
    app("2", "evaluated", { score: 3.2, summary: { archetype: "Applied AI engineer", seniority: "", remote: "hybrid", risk_level: "", final_decision: "", hard_stop: false } }),
    app("3", "discovered", { score: 4.9 }),
  ];
  const { metrics, insights } = statsMetrics(rows);
  assert.equal(metrics.archetypes.length, 2);
  assert.deepEqual(metrics.workModes.map((w: { label: string }) => w.label).sort(), ["Hybrid", "Remote"]);
  assert.equal(metrics.pay.count, 1);
  assert.equal(metrics.qualityTiers.reduce((n: number, t: { count: number }) => n + t.count, 0), 2); // the inbox row is left out
  assert.ok(insights.some((s) => s.startsWith("Primary archetype is")));
});

test("Sankey: tracked rows only; a rejection after an interview counts as one", () => {
  const rows = [app("a", "rejected"), app("b", "applied"), app("c", "discovered")];
  const events: StatusEvent[] = [{ id: "e1", applicationId: "a", from: "applied", to: "interview", at: "2026-11-02", source: "web" }, { id: "e2", applicationId: "a", from: "interview", to: "rejected", at: "2026-11-05", source: "web" }];
  const { graph } = sankey(rows, events);
  assert.equal(graph.total, 2);
  const rejectedAfter = graph.nodes.find((n: { id: string }) => n.id === "rejectedInterview");
  assert.equal(rejectedAfter?.value, 1);
});

test("analyze-patterns: outcome classes, the threshold rule, decided segments, vendor rates with a floor", () => {
  assert.equal(classifyOutcome("hired"), "positive");
  assert.equal(classifyOutcome("applied"), "awaiting");
  assert.equal(scoreThresholdFrom([4.2, 4.5], [3.1]).recommended, null); // two positives are not a threshold
  assert.equal(scoreThresholdFrom([4.2, 4.5, 4.8], [3.1]).recommended, 4.2);
  assert.equal(scoreThresholdFrom([4.2, 4.5, 4.8], [4.9]).recommended, null); // nothing shows lower scores fail
  const segs = segments([app("1", "interview"), app("2", "rejected"), app("3", "rejected", { summary: { archetype: "Data analytics", seniority: "", remote: "", risk_level: "", final_decision: "", hard_stop: false } }), app("4", "rejected", { summary: { archetype: "Data analytics", seniority: "", remote: "", risk_level: "", final_decision: "", hard_stop: false } })]);
  assert.equal(bestDecidedSegment(segs)?.label, "Unclassified");
  assert.equal(worstDecidedSegment(segs)?.label, "Data & Analytics");
  const v = vendorRates([app("1", "interview", { url: "https://boards.greenhouse.io/acme/jobs/1" }), app("2", "applied", { url: "https://jobs.lever.co/x/1" }), app("3", "evaluated", { url: "https://boards.greenhouse.io/acme/jobs/2" })]);
  assert.equal(v.submitted, 2); assert.equal(v.identified, 2);
  assert.ok(v.rows.every((r) => r.advanceRate === null)); // under 8 per vendor, no rate is claimed
});
