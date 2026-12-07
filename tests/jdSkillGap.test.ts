import { test } from "node:test";
import assert from "node:assert/strict";
import { skillGapCheck, skillGapSummary } from "../lib/pipeline/jdSkillGap";

const CV = "# Jane Doe\n\n## Skills\nPython, SQL, [Docs](https://github.com/jane/terraform-modules)\n\n## Experience\n### Acme — Platform Engineer\n- Ran k8s clusters for 40 services\n";

test("jd-skill-gap: existing / supported by prose / gap, aliases folded, link targets not evidence", () => {
  const c = skillGapCheck("## Requirements\n- 5+ years with Python and Kubernetes\n- Experience with Terraform\n- Strong SQL", CV);
  assert.deepEqual(c.existing, ["Python", "SQL"]);
  assert.deepEqual(c.supportedByResume, ["Kubernetes"], "k8s in prose backs Kubernetes");
  assert.deepEqual(c.gap, ["Terraform"], "a link's URL is not evidence (#6606)");
  assert.equal(c.lowConfidence, null);
  assert.equal(c.noSkillsSection, false);
  const sum = skillGapSummary(c);
  assert.match(sum, /Real gaps \(not found anywhere\): Terraform/);
  assert.doesNotMatch(sum, /LOW CONFIDENCE/);
});

test("jd-skill-gap: an inconclusive run says so instead of reading as no gaps", () => {
  const empty = skillGapCheck("   ", CV);
  assert.equal(empty.lowConfidence?.reason, "empty-jd");
  const none = skillGapCheck("We are a friendly team who loves building things together.", CV);
  assert.equal(none.lowConfidence?.reason, "no-requirements-section");
  assert.match(skillGapSummary(none), /LOW CONFIDENCE[\s\S]*reason: no-requirements-section/);
  assert.equal(skillGapCheck("## Requirements\n- Python", "# Jane\n\n## Experience\n- Python scripts").noSkillsSection, true);
});
