import { test } from "node:test";
import assert from "node:assert/strict";
import type { Application, StatusEvent } from "../lib/pipeline/types";

const app = (id: string, o: Partial<Application>): Application => ({ id, company: `Co ${id}`, role: "Engineer", state: "evaluated", stateAt: "2026-11-01", discoveredAt: "2026-11-01", ...o });

test("reeval-candidates.mjs: listed when a source changed on a later day than the latest evaluation date", async () => {
  const { reevalCandidates, rowEvaluationDate, SECTION_SOURCES } = await import("../lib/pipeline/sourceChanges");
  const apps = [
    app("a", { report: "# Evaluation\n\n**Date:** 2026-11-03\n**URL:** x\n\n---\n" }),
    app("b", { notes: "Re-eval 2026-11-20 (3.8→4.1)" }),
    app("c", {}),
    app("d", { state: "applied" }),
  ];
  const events: StatusEvent[] = [{ id: "e", applicationId: "c", from: "discovered", to: "evaluated", at: "2026-11-15", source: "web" }];
  assert.deepEqual(rowEvaluationDate(apps[0], []), { evaluated: "2026-11-03", evaluatedFrom: ["report-header"] });
  const r = reevalCandidates(apps, events, { "cv.md": "2026-11-15", "config/profile.yml": "2026-11-10" });
  assert.deepEqual(r.candidates.map((c) => [c.app.id, c.evaluated, c.changedSince.map((x) => x.source)]), [["a", "2026-11-03", ["cv.md", "config/profile.yml"]]]);
  assert.equal(r.rowsChecked, 3, "upstream's default status: Evaluated");
  assert.deepEqual(r.latestSourceChange, { source: "cv.md", changed: "2026-11-15" });
  assert.equal(reevalCandidates(apps, events, { "cv.md": "2026-11-16" }).candidates.length, 2, "c was evaluated on the 15th: a change the 16th lists it; b re-evaluated the 20th does not");
  assert.equal(reevalCandidates(apps, events, null).candidates.length, 0, "no recorded change: nothing listed");
  assert.deepEqual(SECTION_SOURCES["master-cv"], ["cv.md"]);
  assert.equal(SECTION_SOURCES["tracked"], undefined, "portals are not a primary source");
});
