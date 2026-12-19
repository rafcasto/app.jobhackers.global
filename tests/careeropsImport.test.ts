import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToMarkdown } from "../lib/intake/docxMarkdown";
import { readFileSync } from "node:fs";
import { guessKind, verbatimProposals, findTarget, findImportTarget } from "../lib/intake/targets";
import { YamlImportError, profileYmlValues, yamlProposals } from "../lib/intake/yamlImport";
import { PROFILE_KEY_LEGEND } from "../lib/modes/context";
import { SECTION_SOURCES } from "../lib/pipeline/sourceChanges";
import { findSection } from "../lib/compass/sections";

test("a .docx of a Markdown file comes back as Markdown: headings, emphasis, links, nested lists, tables", () => {
  const html = `<h1><a id="_x1"></a>Rafael &amp; Co</h1><p>Built <strong>by interview</strong>. <strong>Provenance: </strong>user-stated</p>`
    + `<h2>Experience</h2><h3>IDEXX — Auckland</h3><ul><li><strong>Test layer:</strong> Playwright<ul><li>Xray <em>daily</em></li></ul></li><li>Grafana</li></ul>`
    + `<ol><li>One</li><li>Two</li></ol><p><a href="mailto:a@b.co">a@b.co</a> <a href="https://x.io">site</a></p>`
    + `<table><thead><tr><th><p><strong>Archetype</strong></p></th><th><p>Titles</p></th></tr><tr><th><p>QE Lead</p></th><th><p>QA Lead · Test | Lead</p><p>More</p></th></tr></thead></table>`;
  assert.equal(htmlToMarkdown(html), [
    "# Rafael & Co",
    "Built **by interview**. **Provenance:** user-stated",
    "## Experience",
    "### IDEXX — Auckland",
    "- **Test layer:** Playwright\n  - Xray *daily*\n- Grafana",
    "1. One\n2. Two",
    "[a@b.co](mailto:a@b.co) [site](https://x.io)",
    "| **Archetype** | Titles |\n| --- | --- |\n| QE Lead | QA Lead · Test \\| Lead More |",
  ].join("\n\n"));
});

test("adjacent bold runs merge, and empty markup leaves nothing behind", () => {
  assert.equal(htmlToMarkdown("<p><strong>Monthly</strong><strong> to weekly</strong></p><p><strong> </strong></p><p></p>"), "**Monthly to weekly**");
});

test("career-ops' own file names are recognised before the generic kinds", () => {
  assert.equal(guessKind("02. cv.md.docx"), "careerops-cv");
  assert.equal(guessKind("03. article-digest.md.docx"), "careerops-digest");
  assert.equal(guessKind("01. Rafael_Archetypes_and_Proof_Points.md.docx"), "careerops-profile");
  assert.equal(guessKind("_profile.md"), "careerops-profile");
  assert.equal(guessKind("Jane_CV_2026.pdf"), "cv");
  assert.equal(guessKind("LinkedIn Profile.pdf"), "linkedin");
  assert.equal(guessKind("profile.yml"), "careerops-profile-yml");
  assert.equal(guessKind("portals.yaml"), "careerops-portals");
});

test("cv.md and article-digest.md are copied word for word; _profile.md is left to the model", () => {
  const sources = [
    { name: "cv.md", kind: "careerops-cv" as const, text: "# Jane\n\n## Experience\n" },
    { name: "digest-a.md", kind: "careerops-digest" as const, text: "## Project A\n- cut X 40%" },
    { name: "digest-b.md", kind: "careerops-digest" as const, text: "## Project B\n- 3x faster" },
    { name: "_profile.md", kind: "careerops-profile" as const, text: "| Archetype | Proof |" },
  ];
  const out = verbatimProposals(sources, {});
  assert.deepEqual(out.map((p) => `${p.section}.${p.field}`), ["master-cv.cv", "digest.digest"]);
  assert.equal(out[0].value, "# Jane\n\n## Experience");
  assert.equal(out[1].value, "## Project A\n- cut X 40%\n\n## Project B\n- 3x faster");
  assert.equal(out[1].source, "digest-a.md + digest-b.md");
  assert.ok(out.every((p) => p.confidence === "high" && findTarget(p.section, p.field)), "every copy lands on a real intake field");
  // Nothing to propose when the field already holds exactly that text.
  assert.deepEqual(verbatimProposals(sources, { digest: { digest: out[1].value } }).map((p) => p.section), ["master-cv"]);
});

test("the digest is a section of its own, read by the modes as article-digest.md", () => {
  assert.equal(findSection("digest")?.page, "article-digest");
  assert.match(PROFILE_KEY_LEGEND, /digest\.digest = article-digest\.md/);
  assert.deepEqual(SECTION_SOURCES.digest, ["article-digest.md"]);
});

test("profile.yml and portals.yml: every template key lands on a real field, high confidence, no model", () => {
  const dir = new URL("../public/templates/", import.meta.url);
  const out = yamlProposals([
    { name: "profile.yml", kind: "careerops-profile-yml", text: readFileSync(new URL("profile.yml", dir), "utf8") },
    { name: "portals.yml", kind: "careerops-portals", text: readFileSync(new URL("portals.yml", dir), "utf8") },
  ], {});
  assert.ok(out.length > 30);
  for (const p of out) assert.ok(findImportTarget(p.section, p.field), `${p.section}.${p.field} is not an import field`);
  assert.ok(out.every((p) => p.confidence === "high"));
  const v = Object.fromEntries(out.map((p) => [`${p.section}.${p.field}`, p.value]));
  assert.match(v["roles.archetypes"], /^AI Platform Lead, Head, my main target: roles like Head of ML Platform/);
  assert.equal(v["proof.proof"], "Eval harness — cut model regressions 40% — github.com/janesmith/eval-harness");
  assert.equal(v["tracked.companies"].split("\n").length, 2, "enabled: false is skipped");
  assert.equal(v["job-filters.workplace"], "Remote\nHybrid");
  assert.equal(v["work-rights.needsSponsorship"], "No");
  // A field already holding that value proposes nothing.
  assert.ok(!yamlProposals([{ name: "profile.yml", kind: "careerops-profile-yml", text: "candidate:\n  full_name: Jane" }], { contact: { name: "Jane" } }).length);
});

test("archetypes as a text block are kept as written; a bad YAML file names its line", () => {
  const block = "target_roles:\n  archetypes: |\n    AI Platform Lead: main target. Titles: Head of ML, Staff MLE.\n    Backup: Solutions Architect.\n";
  assert.equal(profileYmlValues(block)["roles.archetypes"], "AI Platform Lead: main target. Titles: Head of ML, Staff MLE.\nBackup: Solutions Architect.");
  assert.throws(() => yamlProposals([{ name: "profile.yml", kind: "careerops-profile-yml", text: "narrative:\n  headline: a: b: c\n" }], {}), (e: Error) => e instanceof YamlImportError && /line 2/.test(e.message));
});
