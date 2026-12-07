import { test } from "node:test";
import assert from "node:assert/strict";
import { auditTitleFilter } from "../lib/discover/filterAudit";

test("filter-audit.mjs: hits, unique, dead, redundant, noisy, duplicates, unmatched — with the app's word matcher", () => {
  const rows = [
    { title: "Senior ML Engineer", score: 4.2 },
    { title: "Machine Learning Engineer", score: 3.9 },
    { title: "Platform Engineer", score: 2.0 },
    ...Array.from({ length: 5 }, (_, i) => ({ title: `Sales Engineer ${i}`, score: 1.5 })),
    { title: "Product Designer", score: 3 },
  ];
  const a = auditTitleFilter(["ML Engineer", "Engineer", "Machine Learning", "Quantum", "engineer"], rows);
  const row = (k: string) => a.rows.find((r) => r.keyword === k)!;
  assert.deepEqual(a.duplicates, ["engineer"], "same matcher, one keyword");
  assert.deepEqual([row("Engineer").hits, row("Engineer").unique], [8, 6]);
  assert.deepEqual([row("ML Engineer").hits, row("ML Engineer").unique], [2, 0], "ml = machine learning, so both ML rows; never alone");
  assert.deepEqual(a.dead, ["Quantum"]);
  assert.deepEqual(a.redundant.sort(), ["ML Engineer", "Machine Learning"].sort());
  assert.deepEqual(a.noisy.map((n) => n.keyword), ["Engineer"], "8 hits, average 2.08");
  assert.equal(a.unmatchedRows, 1);
});
