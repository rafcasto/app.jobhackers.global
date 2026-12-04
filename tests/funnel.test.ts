import { test } from "node:test";
import assert from "node:assert/strict";
import { conversionRates, discardTally, funnelCounts, highestRank, velocity } from "../lib/pipeline/funnel";
import type { Application, StatusEvent } from "../lib/pipeline/types";

const app = (id: string, state: Application["state"], extra: Partial<Application> = {}): Application => ({ id, company: "Acme", role: "Head of AI", state, stateAt: "2026-11-20", discoveredAt: "2026-11-01", ...extra });
const ev = (applicationId: string, from: StatusEvent["from"], to: StatusEvent["to"], at: string): StatusEvent => ({ id: `${applicationId}-${to}`, applicationId, from, to, at, source: "web" });

test("cumulative funnel: a row counts for every stage it ever reached, through the ledger", () => {
  const apps = [
    app("a", "rejected"),                                   // rejected after an interview — history below
    app("b", "applied", { appliedAt: "2026-11-10" }),
    app("c", "skip"),                                        // never enters
    app("d", "evaluated", { score: 4.2 }),
    app("e", "discovered"),
  ];
  const events = [ev("a", "applied", "interview", "2026-11-12"), ev("a", "interview", "rejected", "2026-11-20")];
  const c = funnelCounts(apps, events);
  assert.equal(c.ever.applied, 2);
  assert.equal(c.ever.responded, 1);   // a reached interview (rank 4), so it counts as responded; b is only applied
  assert.equal(c.ever.interview, 1);
  assert.equal(c.ever.offer, 0);
  assert.equal(c.exits.skip, 1);
  assert.equal(c.exits.rejected, 1);
  assert.equal(c.inbox, 1);
  assert.equal(c.evaluated, 1);
  assert.equal(c.bestFit, 1);
  assert.equal(c.smallSample, true);
});

test("a current Rejected with no ledger still proves a response", () => {
  assert.equal(highestRank(app("x", "rejected"), []), 2);
  assert.equal(highestRank(app("y", "skip"), [ev("y", "applied", "skip", "2026-11-02")]), 0);
});

test("rates are over everApplied, with the response benchmark", () => {
  const c = funnelCounts([app("a", "responded", { appliedAt: "2026-11-01" }), app("b", "applied", { appliedAt: "2026-11-01" })], []);
  const [response, interview, offer] = conversionRates(c);
  assert.equal(response.pct, 50);
  assert.equal(response.calibration, "above");
  assert.equal(interview.pct, 0);
  assert.equal(offer.benchmark, null);
});

test("velocity excludes the still-waiting and says so; needs three completed hops for a median", () => {
  const apps = [app("a", "responded"), app("b", "responded"), app("c", "responded"), app("d", "applied", { appliedAt: "2026-11-01" })];
  const events = [
    ev("a", "applied", "responded", "2026-11-10"), ev("b", "applied", "responded", "2026-11-12"), ev("c", "applied", "responded", "2026-11-20"),
    ev("a", null, "applied", "2026-11-01"), ev("b", null, "applied", "2026-11-01"), ev("c", null, "applied", "2026-11-01"),
  ];
  const [first] = velocity(apps, events);
  assert.equal(first.n, 3);
  assert.equal(first.median, 11);
  assert.equal(first.waiting, 1);
  assert.equal(first.insufficient, false);
});

test("discard tally counts canonical ids only and reports the rest", () => {
  const t = discardTally([app("a", "skip", { discardReason: "salary_too_low" }), app("b", "discarded", { discardReason: "posting_closed" }), app("c", "rejected"), app("d", "applied")]);
  assert.equal(t.total, 2);
  assert.equal(t.other, 1);
  assert.deepEqual(t.rows.map((r) => r.id).sort(), ["posting_closed", "salary_too_low"]);
});
