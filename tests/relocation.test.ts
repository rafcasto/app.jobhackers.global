import { test } from "node:test";
import assert from "node:assert/strict";
import { insertRelocation, relocationFor } from "../lib/pipeline/relocation";
import { finishReport, homeLocationOf } from "../lib/pipeline/evaluation";

const REPORT = `# Evaluation: Acme — Engineer

## G) Posting Legitimacy

Fine.

## Verdict (lead)

Apply.

## Risk Summary

| Signal | Status |
|--------|--------|
| Fixed-term contract | ✅ no fixed term disclosed |
| Relocation purchasing power | — not evaluated |
| Vacancy-status disclosure | — not evaluated |

## Machine Summary

\`\`\`yaml
risk_summary:
  fixed_term: "not_detected"
  relocation_purchasing_power: "not_evaluated"
\`\`\`
`;

test("Signal 17: Toronto → Vancouver at CAD 120k computes both sides with upstream's engine", () => {
  const r = relocationFor({ postingLocation: "Vancouver, BC", advertisedComp: "CAD 110,000-130,000", homeLocation: "Toronto, Ontario" });
  assert.ok(r && r.ok);
  if (!r || !r.ok) return;
  assert.equal(r.grossAnnual, 120000);
  assert.match(r.home.jurisdiction, /Ontario/);
  assert.match(r.dest.jurisdiction, /British Columbia/);
  assert.ok(Math.abs(r.home.takeHome - (120000 - r.home.totalTax)) < 0.01);
  const out = insertRelocation(REPORT, { postingLocation: "Vancouver, BC", advertisedComp: "CAD 110,000-130,000", homeLocation: "Toronto, Ontario" });
  assert.match(out, /> 📍 \*\*Relocation purchasing-power note:\*\* At CAD 120,000, modeled take-home in Ontario/);
  assert.ok(out.indexOf("📍") < out.indexOf("## Verdict (lead)"));
  assert.match(out, /^\| Relocation purchasing power \| ℹ️ Ontario, Canada ~CAD [\d,]+ vs British Columbia, Canada ~CAD [\d,]+ \|$/m);
  assert.match(out, /relocation_purchasing_power: "computed"/);
  assert.match(out, /\| Vacancy-status disclosure \| — not evaluated \|/);
});

test("Signal 17 gate and reasons: same province, USD, hourly, missing inputs, no table row", () => {
  assert.deepEqual(relocationFor({ postingLocation: "Ottawa, ON", advertisedComp: "CAD 120,000", homeLocation: "Toronto, Ontario" }), { ok: false, reason: "same-jurisdiction" });
  assert.deepEqual(relocationFor({ postingLocation: "Vancouver, BC", advertisedComp: "USD 120,000", homeLocation: "Toronto, Ontario" }), { ok: false, reason: "currency-mismatch" });
  assert.equal(relocationFor({ postingLocation: "Vancouver, BC", advertisedComp: "CAD 60/hour", homeLocation: "Toronto, Ontario" }), null);
  assert.equal(relocationFor({ postingLocation: null, advertisedComp: "CAD 120,000", homeLocation: "Toronto, Ontario" }), null);
  assert.equal(relocationFor({ postingLocation: "Vancouver, BC", advertisedComp: "CAD 120,000", homeLocation: null }), null);
  // Untouched for every reason but no-jurisdiction-match.
  assert.equal(insertRelocation(REPORT, { postingLocation: "Ottawa, ON", advertisedComp: "CAD 120,000", homeLocation: "Toronto" }), REPORT);
  const nm = insertRelocation(REPORT, { postingLocation: "Vancouver, BC", advertisedComp: "CAD 120,000", homeLocation: "Auckland, New Zealand" });
  assert.match(nm, /\| Relocation purchasing power \| — no jurisdiction match \|/);
  assert.match(nm, /relocation_purchasing_power: "no_jurisdiction_match"/);
});

test("homeLocationOf reads Location › City, then the contact location", () => {
  assert.equal(homeLocationOf({ location: { city: " Toronto, ON " } }), "Toronto, ON");
  assert.equal(homeLocationOf({ contact: { location: "Halifax, NS" } }), "Halifax, NS");
  assert.equal(homeLocationOf(null), null);
  assert.equal(typeof finishReport, "function");
});
