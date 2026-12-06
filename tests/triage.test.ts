import { test } from "node:test";
import assert from "node:assert/strict";
import { applyPriorityOverride, briefMissing, inaccessibleLine, parseTriageLine, triageBrief } from "../lib/pipeline/triage";
import { triageVerdict } from "../lib/pipeline/stages";

test("verdict bands are career-ops': PASS ≥ 3.5, MARGINAL from the Maybe floor, FAIL below 3.0; a raised pass line widens MARGINAL", () => {
  assert.equal(triageVerdict(3.5), "PASS");
  assert.equal(triageVerdict(3.4), "MARGINAL");
  assert.equal(triageVerdict(3.0), "MARGINAL");
  assert.equal(triageVerdict(2.9), "FAIL");
  assert.equal(triageVerdict(3.6, 4.0), "MARGINAL");
  assert.equal(triageVerdict(null), null);
});

test("the TRIAGE line is read from the last line that carries it; the verdict is re-derived from the score", () => {
  const r = parseTriageLine("Thinking aloud…\nTRIAGE: PASS | Acme Corp | Senior Program Manager | 4.3/5 | Remote, comp clears floor, archetype direct match");
  assert.ok(r);
  assert.equal(r.verdict, "PASS");
  assert.equal(r.company, "Acme Corp");
  assert.equal(r.role, "Senior Program Manager");
  assert.equal(r.score, 4.3);
  // A model that writes PASS at 3.2 is corrected to the band the number sits in.
  assert.equal(parseTriageLine("TRIAGE: PASS | Initech | Sr PM | 3.2/5 | borderline")?.verdict, "MARGINAL");
  assert.equal(parseTriageLine("TRIAGE: SKIP | Umbrella | Program Manager | 0/5 | Posting redirected — expired")?.verdict, "SKIP");
  assert.equal(parseTriageLine("No line here."), null);
  // Markdown around the line — a fence, bold, a bullet — is not the line.
  assert.equal(parseTriageLine("```\nTRIAGE: FAIL | Hooli | VP | 2.0/5 | off-archetype\n```")?.verdict, "FAIL");
  assert.equal(parseTriageLine("**TRIAGE: PASS | Acme | Head of AI | 4.1/5 | direct hit**")?.score, 4.1);
  assert.equal(parseTriageLine("- TRIAGE: MARGINAL | Acme | PM | 3.2 / 5 | comp unknown")?.reason, "comp unknown");
});

test("the Priority Override List forces PASS, matching on the company half of a Compass line", () => {
  const r = parseTriageLine("TRIAGE: FAIL | Globex | Staff Engineer | 2.0/5 | Hard DQ: hands-on coding")!;
  const o = applyPriorityOverride(r, "Globex Corporation", ["Globex — warm intro from Sam", "Initech"]);
  assert.equal(o.verdict, "PASS");
  assert.equal(o.override, "priority");
  assert.match(o.reason, /^Priority company — Hard DQ/);
  assert.equal(applyPriorityOverride(r, "Hooli", ["Initech"]).verdict, "FAIL");
});

test("an inaccessible posting is SKIP 0/5 without a model call", () => {
  const r = inaccessibleLine("Acme", "", "the site put up a bot wall");
  assert.equal(r.verdict, "SKIP");
  assert.equal(r.score, 0);
  assert.match(r.line, /^TRIAGE: SKIP \| Acme \| Unknown \| 0\/5 \| Posting inaccessible or expired — the site put up a bot wall$/);
});

test("the brief is built from the Compass in _brief.md's shape; target roles are the one thing it can't run without", () => {
  assert.deepEqual(briefMissing({}), ["True North › Target roles"]);
  assert.deepEqual(briefMissing({ roles: { role: "Head of AI" } }), []);
  const brief = triageBrief({
    contact: { name: "Rafael" }, seniority: { seniority: "Head of" }, roles: { role: "Applied AI", archetypes: "Platform leads", exclude: "Sales" },
    location: { city: "Auckland", timezone: "NZST", policy: "Fully remote 5 · hybrid 4" }, "work-rights": { authorizedIn: "New Zealand\nAustralia", needsSponsorship: "No" },
    proof: { proof: "Eval harness — cut regressions 40%" }, salary: { range: "180,000 – 220,000", currency: "NZD", floor: "160,000" },
    boundaries: { never: "5 days on site", redFlags: "founder-mode", blacklist: "Umbrella — ethics" }, priority: { companies: "Globex — warm intro" },
  }, [{ name: "AI Platform Lead", fit: "primary", level: "Head", buying: "someone who runs AI in production", titles: ["Head of ML Platform", "AI Infrastructure Lead"] }]);
  assert.match(brief, /^# Rafael — Triage Brief/);
  assert.match(brief, /Head of Applied AI\. Based in Auckland \(NZST\)/);
  assert.match(brief, /\*\*AI Platform Lead\*\* \(Head\) — main target \| someone who runs AI in production \| Head of ML Platform, AI Infrastructure Lead/);
  assert.match(brief, /Hard floor: 160,000 NZD/);
  assert.match(brief, /- 5 days on site/);
  assert.match(brief, /Do-not-apply company: Umbrella — ethics/);
  assert.match(brief, /## Priority Override List[^\n]*\n- Globex — warm intro/);
  assert.match(brief, /\| ≥ 3\.5 \| \*\*PASS\*\*/);
  assert.match(brief, /\| 3\.0 – 3\.4 \| \*\*MARGINAL\*\*/);
  assert.match(brief, /Fully remote 5 · hybrid 4/);
});
