import { test } from "node:test";
import assert from "node:assert/strict";
import { companySlug, documentsFrom, preparationFiles } from "../lib/pipeline/documents";
import { countDone, matchesCompany, normalizeProgress, parseTaskItems, pickForCompany, tickKey } from "../lib/pipeline/careerops/web/prep.mjs";
import type { Application } from "../lib/pipeline/types";

const app = (o: Partial<Application>): Application => ({ id: "x", company: "Acme", role: "PM", state: "applied", stateAt: "2026-10-01", discoveredAt: "2026-09-30", ...o });

test("documents: CVs and cover letters, titled as document-title.mjs, newest first", () => {
  const docs = documentsFrom([
    app({ id: "a", company: "Acme", role: "PM", cvPayload: "{}", cvPdfAt: "2026-12-01", cvPdfFormat: "letter", updatedAt: 10 }),
    app({ id: "b", company: "Globex", role: "Eng", coverLetter: "Dear…", updatedAt: 20 }),
    app({ id: "c", company: "Initech", role: "Ops", updatedAt: 30 }),
  ], "Ada Lovelace");
  assert.deepEqual(docs.map((d) => d.id), ["b:cover", "a:cv"]);
  assert.equal(docs[0].title, "Cover letter — Globex, Eng");
  assert.equal(docs[1].title, "Tailored CV — Acme, PM");
  assert.equal(docs[1].filename, "cv-ada-lovelace-acme-2026-12-01.pdf");
  assert.equal(docs[1].format, "letter");
});

test("preparation: drafts laid out as output/<company>/<role>/…, picked as upstream picks (prep.mjs)", () => {
  const files = preparationFiles([
    app({ id: "a1", company: "Acme Corp", role: "Product Manager", reportNum: 7, report: "# Report\n\n## Verdict (lead)\nApply.", interviewPrep: "- [ ] Read the 10-K\n- [x] STAR stories", cvPayload: "{}" }),
    app({ id: "a2", company: "Acme Corp", role: "Product Manager", research: "Notes" }),
    app({ id: "m", company: "Metabase", role: "Eng", report: "# R" }),
  ]);
  const p = files.map((f) => f.path);
  assert.ok(p.includes("output/acme-corp/007-product-manager/interview-prep.md"));
  assert.ok(p.includes("output/acme-corp/007-product-manager/cv-acme-corp.pdf"));
  assert.ok(p.includes("output/acme-corp/product-manager/company-research.md"));
  assert.equal(pickForCompany(p, "acme-corp"), "output/acme-corp/007-product-manager/interview-prep.md");
  assert.equal(pickForCompany(p, "metabase"), "output/metabase/eng/evaluation.md");
  assert.equal(pickForCompany(p, "meta"), null);
  assert.equal(matchesCompany("output/metabase/eng/evaluation.md", "meta"), false);
  assert.equal(companySlug("Café Zürich GmbH"), "cafe-zurich-gmbh");
});

test("preparation: a saved tick overrides the Markdown; progress is coerced, never thrown on", () => {
  const f = "output/acme/pm/interview-prep.md";
  const items = parseTaskItems("- [ ] Read the 10-K\n- [x] STAR stories\nplain line");
  assert.equal(items.length, 2);
  assert.equal(countDone(f, items, {}), 1);
  assert.equal(countDone(f, items, { [tickKey(f, "Read the 10-K")]: true, [tickKey(f, "STAR stories")]: false }), 1);
  assert.deepEqual(normalizeProgress(null), { ticks: {}, tasks: {} });
  assert.deepEqual(normalizeProgress({ ticks: { a: true, b: "yes" }, tasks: { acme: [{ id: "1", text: "x", done: true }, { bad: 1 }] } }), { ticks: { a: true }, tasks: { acme: [{ id: "1", text: "x", done: true }] } });
});
