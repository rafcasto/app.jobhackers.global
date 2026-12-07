import { test } from "node:test";
import assert from "node:assert/strict";
import * as S from "../lib/pipeline/cvStudio";

test("CV studio: upstream's Jaccard similarity and greedy pairing", () => {
  assert.equal(S.similarity("Cut model regressions 40%", "cut model regressions 40%"), 1);
  assert.equal(S.similarity("", "anything"), 0);
  const a = S.alignBullets(["Built eval harness that cut regressions 40%", "Led a team of 6"], ["Built an eval harness, regressions fell 40%", "Hired and led 6 engineers", "Ran on-call"]);
  assert.equal(a.pairs[0], 0);
  assert.ok(a.unused.includes(2));
});

test("CV studio: cv.md's summary and experience bullets are read", () => {
  const base = S.parseBaseCv("## Summary\nApplied AI lead.\n\n## Experience\n### Acme — Auckland\n**Head of AI**\n- Built an eval harness, regressions fell 40%\n- Ran on-call\n- Wrote the hiring loop\n- Mentored four\n\n## Education\n- BSc\n");
  assert.equal(base.summary, "Applied AI lead.");
  assert.equal(base.entries.length, 1);
  assert.equal(base.entries[0].company, "Acme");
  assert.equal(base.entries[0].bullets.length, 4);
});

const base = S.parseBaseCv("## Summary\nApplied AI lead.\n\n## Experience\n### Acme — Auckland\n- Built an eval harness, regressions fell 40%\n- Ran on-call\n- Wrote the hiring loop\n- Mentored four\n");
const payload = {
  summary: "Applied AI lead.",
  experience: [{ company: "Acme", role: "Head of AI", bullets: ["Built eval harness that cut regressions 40%", "Ran on-call", "Shipped a brand new thing", "Mentored four engineers"] }],
  projects: [{ name: "A" }, { name: "B" }, { name: "C" }],
};

test("CV studio: same / edited / new per bullet", () => {
  const doc = S.buildStudioDoc(payload, base, "h");
  const bs = doc.sections.find((s) => s.id === "experience")!.items[0].bullets;
  assert.deepEqual(bs.map((b) => b.change), ["edited", "same", "new", "edited"]);
  assert.equal(doc.sections.find((s) => s.id === "summary")!.items[0].bullets[0].change, "same");
  assert.deepEqual(doc.sections.find((s) => s.id === "experience")!.items[0].restorable, ["Wrote the hiring loop"]);
});

test("CV studio: the one-page preset, the conservative tone, and the member's choices applied to the payload", () => {
  const doc = S.buildStudioDoc(payload, base, "h");
  const one = S.applyEdits(payload, doc, { ...S.emptyEdits("h"), preset: { length: "one-page", tone: "tailored" } });
  assert.equal(one.experience![0].bullets!.length, 3);
  assert.equal(one.projects!.length, 2);
  const cons = S.applyEdits(payload, doc, { ...S.emptyEdits("h"), preset: { length: "full", tone: "conservative" } });
  assert.equal(cons.experience![0].bullets![0], "Built an eval harness, regressions fell 40%");
  const custom = S.applyEdits(payload, doc, { ...S.emptyEdits("h"), use: { e0b2: { kind: "custom", text: "Mine" } }, hidden: ["e0b1"], restored: { e0: [0] } });
  assert.deepEqual(custom.experience![0].bullets, ["Built eval harness that cut regressions 40%", "Mine", "Mentored four engineers", "Wrote the hiring loop"]);
  assert.equal(payload.experience[0].bullets.length, 4); // the source payload is never mutated
});

test("CV studio: edits bound to another payload are dropped", () => {
  assert.deepEqual(S.editsFor({ ...S.emptyEdits("old"), hidden: ["x"] }, "new").hidden, []);
  assert.deepEqual(S.editsFor({ ...S.emptyEdits("same"), hidden: ["x"] }, "same").hidden, ["x"]);
  assert.notEqual(S.sourceHash('{"a":1}'), S.sourceHash('{"a":2}'));
});

test("CV Studio coverage: the report's keywords the printed CV carries, and what edits removed (coverage-meter)", async () => {
  const { buildStudioDoc, emptyEdits, parseBaseCv, sourceHash, studioCoverage, unsupportedFigures } = await import("../lib/pipeline/cvStudio");
  const payload = { lang: "en", candidate: { name: "A" }, summary: "Platform engineer", experience: [{ company: "Acme", role: "Eng", bullets: ["Built Kubernetes platform", "Ran Python services"] }] } as unknown as Parameters<typeof buildStudioDoc>[0];
  const text = JSON.stringify(payload);
  const doc = buildStudioDoc(payload, parseBaseCv(""), sourceHash(text));
  const edits = emptyEdits(sourceHash(text));
  const c0 = studioCoverage(["Kubernetes", "Python", "Terraform"], payload, doc, edits);
  assert.deepEqual(c0.present, ["Kubernetes", "Python"]);
  assert.deepEqual(c0.missing, ["Terraform"]);
  assert.equal(c0.pct, 67);
  const bid = doc.sections.find((s) => s.id === "experience")!.items[0].bullets[0].id;
  const c1 = studioCoverage(["Kubernetes", "Python", "Terraform"], payload, doc, { ...edits, hidden: [bid] });
  assert.deepEqual(c1.dropped, ["Kubernetes"]);
  assert.deepEqual(unsupportedFigures("Cut latency 40% for 3 teams", "Cut latency by 40 % across teams"), ["3"]);
  assert.deepEqual(unsupportedFigures("Cut costs by $1,200", "saved $1200"), []);
});

test("CV Studio rewrite: upstream's prompt and parser, vendored verbatim", async () => {
  const { buildRewritePrompt, parseRewrite } = await import("../lib/pipeline/careerops/cv-rewrite.mjs");
  const prompt = buildRewritePrompt({ instruction: "Shorter", base: "Led a team", tailored: "Led a team of engineers", keywords: ["Python"] });
  assert.match(prompt, /^Rewrite one bullet of a CV\. Reply with one JSON object and nothing else\./);
  assert.equal(parseRewrite('echo {"bullet": "<the rewritten bullet>"} then {"bullet": "Led engineers"}'), "Led engineers");
});
