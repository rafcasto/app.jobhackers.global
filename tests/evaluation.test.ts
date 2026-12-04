import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMachineSummary } from "../lib/pipeline/evaluation";

const report = (yaml: string) => `# Head of AI — Acme\n\n## Scores\n…\n\n## Machine Summary\n\`\`\`yaml\n${yaml}\n\`\`\`\n`;

test("reads the Machine Summary, rounding the score to one decimal", () => {
  const s = parseMachineSummary(report(`company: "Acme"\nrole: "Head of AI"\nscore: 4.25\nfinal_decision: "Apply"\narchetype: "AI Platform Lead"\nseniority: "Head"\nremote: "hybrid"\nrisk_level: "Low"\nhard_stop: false\ndiscard_reasons: []`));
  assert.ok(s);
  assert.equal(s.company, "Acme");
  assert.equal(s.score, 4.3);
  assert.equal(s.hard_stop, false);
  assert.deepEqual(s.discard_reasons, []);
});

test("discard reasons: inline list, block list, a note after a colon, non-canonical ids kept apart", () => {
  const inline = parseMachineSummary(report(`company: "Acme"\nscore: 2.1\nhard_stop: true\ndiscard_reasons: [salary_too_low, "geo_restriction: relocation required", vibes]`));
  assert.deepEqual(inline?.discard_reasons, ["salary_too_low", "geo_restriction"]);
  assert.deepEqual(inline?.other_reasons, ["vibes"]);
  const block = parseMachineSummary(report(`company: "Acme"\nscore: 2.1\ndiscard_reasons:\n  - hybrid_required\n  - Seniority Mismatch\nrisk_level: "High"`));
  assert.deepEqual(block?.discard_reasons, ["hybrid_required", "seniority_mismatch"]);
  assert.equal(block?.risk_level, "High");
});

test("no Machine Summary → null; a bad score → null score", () => {
  assert.equal(parseMachineSummary("# Nothing here"), null);
  assert.equal(parseMachineSummary(report(`score: n/a`))?.score, null);
});
