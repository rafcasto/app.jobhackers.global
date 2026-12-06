import { test } from "node:test";
import assert from "node:assert/strict";
import { tidyReport } from "../lib/pipeline/reportMarkdown";

const TABLE = [
  "## B) Match with CV",
  "",
  "| Requirement | Importance | Match | JD signal | Evidence / gap |",
  "|---|---|---|---|---|",
  "| ML platform | critical (structural) | ✅ Strong | Opening | \"Led ML team\" |",
  "| LLM serving | high (structural) | ⚠️ Partial | Duties | Some |",
  "| Kubernetes | meaningful | ❌ Missing | Nice to have | None |",
].join("\n");

test("Importance cells show the level alone", () => {
  const out = tidyReport(TABLE);
  assert.match(out, /\| ML platform \| critical \| ✅ Strong \|/);
  assert.match(out, /\| LLM serving \| high \| ⚠️ Partial \|/);
  assert.match(out, /\| Kubernetes \| meaningful \|/);
  assert.doesNotMatch(out, /structural/);
});

test("the lower-importance note becomes the table's last row", () => {
  const out = tidyReport(`${TABLE}\n\n\`+7 lower-importance requirements not listed\`\n\n## C) Next`);
  const lines = out.split("\n");
  const last = lines.findIndex((l) => l.startsWith("| +7 more requirements"));
  assert.ok(last > 0, out);
  assert.equal(lines[last], "| +7 more requirements | lower | — | — | Not assessed in detail |");
  assert.equal(lines[last - 1].startsWith("| Kubernetes"), true);
  assert.doesNotMatch(out, /not listed/);
  assert.match(out, /## C\) Next/);
});

test("a listed note keeps its names", () => {
  const out = tidyReport(`${TABLE}\n*Lower-importance requirements not listed: Go, Rust*`);
  assert.match(out, /\| Go, Rust \| lower \|/);
});

test("tables without an Importance column are left alone", () => {
  const md = "| A | B |\n|---|---|\n| x (y) | z |\n\nlower-importance aside";
  assert.equal(tidyReport(md), md);
});
