import { test } from "node:test";
import assert from "node:assert/strict";
import { companyCardPayload } from "../lib/pipeline/companyHistory";
import { radarStep, validateCapture } from "../lib/server/roleRadar";
import { pasteCopyFields } from "../lib/pipeline/careerops/web/apply-checklist.mjs";
import { prepQuestions, readMachineSummary, scoreLevers } from "../lib/pipeline/careerops/web/machine-summary.mjs";
import type { Application } from "../lib/pipeline/types";

const app = (o: Partial<Application>): Application => ({ id: "x", company: "Acme", role: "PM", state: "applied", stateAt: "2026-10-01", discoveredAt: "2026-09-30", ...o });

test("company evidence: silent after 28 days, responded, mixed, pending (company-history.mjs computeResponsiveness)", () => {
  const today = "2026-12-07";
  assert.equal(companyCardPayload([app({ appliedAt: "2026-11-20" })], [], "Acme", today).card!.responsiveness.label, "no-history");
  const silent = companyCardPayload([app({ appliedAt: "2026-10-01", reportNum: 4 })], [], "ACME", today).card!.responsiveness;
  assert.equal(silent.label, "silent-on-you");
  assert.equal(silent.facts[0].silentDays, 67);
  assert.equal(silent.facts[0].num, 4);
  assert.equal(companyCardPayload([app({ id: "a", appliedAt: "2026-10-01" }), app({ id: "b", state: "rejected", stateAt: "2026-11-01" })], [], "Acme", today).card!.responsiveness.label, "mixed");
  assert.equal(companyCardPayload([app({ state: "interview", stateAt: "2026-11-01" }), app({ id: "o", company: "Other", appliedAt: "2026-01-01" })], [], "Acme", today).card!.responsiveness.label, "responded-before");
});

const DESC = "Senior Product Manager at Acme. Remote within Canada. Salary CAD 150,000. You will lead discovery and delivery across two teams, and own the roadmap.\nRequirements: 5+ years of product experience.\n";

test("Role Change Radar: baseline from the saved posting, pasted check compared with upstream's comparison", async () => {
  const extract = async () => { throw new Error("no fetch in tests"); };
  const a = { url: "https://jobs.example.com/123456", company: "Acme", role: "Senior Product Manager", jd: DESC };
  const s0 = await radarStep(null, a, { action: "load" }, { extract });
  assert.equal(s0.baseline?.basis, "Earliest saved description");
  const changed = DESC.replace("Remote within Canada.", "Hybrid, 3 days in Toronto.").replace("Salary CAD 150,000. ", "");
  const s1 = await radarStep(s0, a, { action: "check", source: "paste", text: changed }, { extract, now: () => "2026-12-07T10:00:00.000Z" });
  assert.equal(s1.lastCheck?.status, "success");
  const c = s1.comparisons[0];
  assert.ok(c.changes.length >= 1);
  assert.ok(c.changes.some((x) => x.categories.includes("Work arrangement")));
  await assert.rejects(radarStep(s1, a, { action: "baseline", source: "paste", text: DESC }, { extract }), /preserved baseline already exists/);
  assert.throws(() => validateCapture({ text: "short" }), /Incomplete extraction/);
  assert.throws(() => validateCapture({ text: `${"x".repeat(120)} please verify you are human` }), /blocked/);
});

test("apply checklist: work history and education blocks from cv.md (pasteCopyFields, verbatim)", () => {
  const cv = "# Ada\n\n## Experience\n\n### Acme — PM\n2020–2024\n- Led discovery\n\n## Education\n\nBSc, Uni, 2015\n";
  const f = pasteCopyFields(null, cv);
  assert.ok(f.work.length >= 1);
  assert.match(f.education, /BSc/);
});

test("score levers and prep pack read the Machine Summary (machine-summary.mjs, yaml package)", () => {
  const rep = "## Machine Summary\n\n```yaml\nfinal_decision: apply\ntop_strengths: [\"Python\"]\nhard_stops: [\"No visa\"]\nsoft_gaps: [\"Go\"]\nrequirement_importance:\n  - requirement: Kubernetes\n    importance: high\n    match: missing\nconfidence_gaps: []\n```\n";
  const s = readMachineSummary(rep)!;
  const l = scoreLevers(s);
  assert.deepEqual(l.holding.map((x: { text: string }) => x.text), ["No visa"]);
  assert.match(prepQuestions(s)[0].question, /The role asks for Kubernetes\. How would you close that gap\?/);
});
