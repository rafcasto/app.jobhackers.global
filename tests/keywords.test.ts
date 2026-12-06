import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeCoverage, canonicalize, countOccurrences, expandTerms, extractKeywords, formatCoverageMarkdown, keywordCount, variantForms } from "../lib/pipeline/keywords";

test("boundary-aware counting: java is not inside javascript; symbols still match", () => {
  assert.equal(countOccurrences("java", "JavaScript and Java and java."), 2);
  assert.equal(countOccurrences("c++", "C++ then c++ (modern)"), 2);
  assert.equal(countOccurrences("ci/cd", "our CI/CD pipeline"), 1);
});

test("variants and synonyms: llm reaches LLMs, k8s reaches Kubernetes, scikit-learn reaches sklearn", () => {
  assert.deepEqual(variantForms("aws"), ["aws"]);
  assert.deepEqual(variantForms("llm"), ["llm", "llms"]);
  assert.ok(expandTerms("kubernetes").includes("k8s"));
  assert.ok(expandTerms("scikit-learn").includes("sklearn"));
  assert.ok(expandTerms("go").includes("golang"));
  assert.equal(canonicalize("k8s"), "Kubernetes");
  assert.equal(canonicalize("graphql"), "GraphQL");
  assert.equal(canonicalize("unknownthing"), "unknownthing");
  assert.equal(keywordCount("React.js", "React and ReactJS and react.js"), 3);
});

test("coverage counts a keyword present once it appears in any surface form", () => {
  const r = analyzeCoverage(["Python", "Kubernetes", "Terraform", "python"], "Shipped on k8s with Python.");
  assert.equal(r.total, 3);
  assert.deepEqual(r.present, ["Python", "Kubernetes"]);
  assert.deepEqual(r.missing, ["Terraform"]);
  assert.equal(r.coveragePct, 67);
  assert.match(formatCoverageMarkdown(r), /^## Keyword Coverage\n\n\*\*ATS coverage: 67%\*\* \(2\/3 keywords present\)/);
});

test("extractKeywords reads bullets, commas, one-per-line and fenced lists under the English heading, stopping at the next section", () => {
  const report = `## Keywords extracted\n- Python\n- Kubernetes, Terraform\n\`\`\`\nAirflow\n\`\`\`\n1. dbt.\n\n## Job Description (archived verbatim)\n- not a keyword\n`;
  assert.deepEqual(extractKeywords(report), ["Python", "Kubernetes", "Terraform", "Airflow", "dbt"]);
  assert.deepEqual(extractKeywords("## Extracted Keywords (18)\nSQL · Spark\n## Next"), ["SQL", "Spark"]);
  assert.deepEqual(extractKeywords("# No section"), []);
});
