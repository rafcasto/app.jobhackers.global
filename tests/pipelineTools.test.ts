import { test } from "node:test";
import assert from "node:assert/strict";
import { csvField, explicitSeniority, parseInboxSort, parseViews, titleSeniority, trackerCsv, trackerCsvFilename, upsertView, VIEW_LIMIT } from "../lib/pipeline/pipelineTools";
import type { Application } from "../lib/pipeline/types";

test("seniority.mjs: first explicit match wins; a plain title is mid", () => {
  assert.equal(explicitSeniority("Head of Applied AI"), "lead");
  assert.equal(explicitSeniority("Principal Engineer"), "staff");
  assert.equal(explicitSeniority("Sr. Data Scientist"), "senior");
  assert.equal(explicitSeniority("Junior/Mid Developer"), "junior");
  assert.equal(explicitSeniority("Software Engineer"), null);
  assert.equal(titleSeniority("Software Engineer"), "mid");
});

test("tracker CSV: upstream's columns, formula escape, BOM, empty optional columns dropped", () => {
  assert.equal(csvField("=SUM(A1)"), "'=SUM(A1)");
  assert.equal(csvField('He said "hi", then left'), '"He said ""hi"", then left"');
  const rows: Application[] = [{ id: "a1", company: "Acme", role: "Head, AI", score: 4.2, state: "applied", stateAt: "2026-11-02", discoveredAt: "2026-11-01", notes: "+1 referral" }];
  const csv = trackerCsv(rows);
  assert.ok(csv.startsWith("﻿id,date,company,role,score,status,pdf,report,notes\n"));
  assert.match(csv, /a1,2026-11-01,Acme,"Head, AI",4\.2,Applied,no,,'\+1 referral/);
  assert.equal(trackerCsvFilename("Tracked", new Date(2026, 11, 7)), "career-ops-tracked-2026-12-07.csv");
});

test("views: normalized, replaced by name, capped at eight; sort preference defaults to fit", () => {
  assert.deepEqual(parseViews('[{"name":" Hot ","min":"4","filter":"active"},{"name":""},{"x":1}]'), [{ name: "Hot", filter: "active", stage: null, q: "", min: 4 }]);
  let views = upsertView([], { name: "A", min: 3.5 })!;
  views = upsertView(views, { name: "a", min: 4 })!;
  assert.equal(views.length, 1); assert.equal(views[0].min, 4);
  const full = Array.from({ length: VIEW_LIMIT }, (_, i) => ({ name: `v${i}`, filter: "all", stage: null, q: "", min: null }));
  assert.equal(upsertView(full, { name: "ninth" }), null);
  assert.equal(parseInboxSort("newest"), "newest");
  assert.equal(parseInboxSort("weird"), "fit");
});

test("report number: #NNN label, upstream filename stem, tracker CSV id is the number once assigned", async () => {
  const { fmtReportNum, reportStem } = await import("../lib/pipeline/reportLabel");
  assert.equal(fmtReportNum(7), "#007");
  assert.equal(fmtReportNum(1234), "#1234");
  assert.equal(fmtReportNum(null), "");
  assert.equal(reportStem(42, "Café Ñandú, Inc.", "2026-12-07"), "042-cafe-nandu-inc-2026-12-07");
  const csv = trackerCsv([{ id: "doc1", reportNum: 3, company: "Acme", role: "PM", state: "evaluated", stateAt: "2026-12-01", discoveredAt: "2026-12-01", report: "# r" }, { id: "doc2", company: "Beta", role: "PM", state: "discovered", stateAt: "2026-12-01", discoveredAt: "2026-12-01" }]);
  const lines = csv.trim().split("\n");
  assert.ok(lines[1].startsWith("3,") && lines[1].includes("003-acme-2026-12-01.md"));
  assert.ok(lines[2].startsWith("doc2,"));
});
