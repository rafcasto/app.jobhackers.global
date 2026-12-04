import { test } from "node:test";
import assert from "node:assert/strict";
import { contextText, fitContext, stableStringify } from "../lib/modes/context";

const workbook = {
  "master-cv": { cv: "# Jane Smith\n\n## Experience\n### Acme — Auckland\n**Head of AI**\n2022 – now\n- Shipped the eval harness" },
  contact: { name: "Jane Smith", email: "jane@example.com" },
  "work-rights": { authorizedIn: "New Zealand\nAustralia", needsSponsorship: "No", rights: "NZ citizen" },
  salary: { range: "180,000 – 220,000", currency: "NZD", floor: "160,000", script: "" },
  headline: { headline: "Head of Applied AI" },
};

test("every section's fields reach the model — the key-array replacer bug", () => {
  const json = stableStringify(workbook);
  const parsed = JSON.parse(json);
  assert.equal(parsed["master-cv"].cv.startsWith("# Jane Smith"), true);
  assert.equal(parsed.contact.name, "Jane Smith");
  assert.equal(parsed["work-rights"].authorizedIn, "New Zealand\nAustralia");
  assert.equal(parsed.salary.floor, "160,000");
  // What the old code produced, for the record: only fields named like their section survived.
  const old = JSON.parse(JSON.stringify(workbook, Object.keys(workbook).sort(), 1));
  assert.deepEqual(old["master-cv"], {});
  assert.deepEqual(old.contact, {});
  assert.equal(old.headline.headline, "Head of Applied AI");
});

test("keys are sorted at every level, so the prompt is byte-stable across calls", () => {
  const a = stableStringify({ b: { y: 1, x: 2 }, a: [{ d: 1, c: 2 }] });
  const b = stableStringify({ a: [{ c: 2, d: 1 }], b: { x: 2, y: 1 } });
  assert.equal(a, b);
  assert.equal(a, '{\n "a": [\n  {\n   "c": 2,\n   "d": 1\n  }\n ],\n "b": {\n  "x": 2,\n  "y": 1\n }\n}');
});

test("an oversized context is shortened field by field, longest first, never cut mid-JSON", () => {
  const big = { ...workbook, "master-cv": { cv: "x".repeat(50_000) }, "story-bank": { stories: "y".repeat(30_000) } };
  const { json, trimmed } = fitContext(big, 40_000);
  assert.ok(json.length <= 40_000 + 200, `length ${json.length}`);
  assert.doesNotThrow(() => JSON.parse(json));
  assert.deepEqual(trimmed, ["master-cv.cv"]);
  assert.match(JSON.parse(json)["master-cv"].cv, /cut here for length/);
  assert.equal(JSON.parse(json).contact.name, "Jane Smith");
  assert.match(contextText(big, 40_000), /Fields shortened to fit: master-cv\.cv/);
});

test("a small context is untouched", () => {
  const { json, trimmed } = fitContext(workbook, 60_000);
  assert.deepEqual(trimmed, []);
  assert.deepEqual(JSON.parse(json), workbook);
});
