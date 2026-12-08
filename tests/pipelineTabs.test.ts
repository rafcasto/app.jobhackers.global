import { test } from "node:test";
import assert from "node:assert/strict";
import { TABS, hiddenOnTab, hiddenRows, rowsOnTab, tabCounts, tabFromParam } from "../lib/pipeline/pipelineTabs";
import type { Application } from "../lib/pipeline/types";

const row = (id: string, state: Application["state"], closed = false) => ({ id, state, notes: "", liveness: closed ? { result: "closed" as const, code: "", evidence: "", checkedAt: "" } : null });

test("pipeline tabs: upstream's strip, ALL leaves out DISCARDED / SKIP / closed postings, Show adds them back", () => {
  assert.deepEqual(TABS, ["INBOX", "ALL", "EVALUATED", "SPECULATIVE", "APPLIED", "RESPONDED", "ASSESSMENT", "INTERVIEW", "OFFER", "HIRED", "REJECTED", "DISCARDED", "SKIP"]);
  const apps = [row("a", "evaluated"), row("b", "evaluated", true), row("c", "applied", true), row("d", "skip"), row("e", "discarded"), row("f", "rejected")];
  const hidden = hiddenRows(apps);
  assert.deepEqual(hidden, { b: "closed" }, "an applied row is a record, never hidden as closed");
  assert.deepEqual(rowsOnTab(apps, "ALL", hidden, false).map((a) => a.id), ["a", "c", "f"]);
  assert.deepEqual(rowsOnTab(apps, "ALL", hidden, true).map((a) => a.id), ["a", "b", "c", "d", "e", "f"]);
  assert.deepEqual(rowsOnTab(apps, "EVALUATED", hidden, false).map((a) => a.id), ["a"]);
  assert.equal(hiddenOnTab(apps, "ALL", hidden), 3);
  assert.equal(hiddenOnTab(apps, "EVALUATED", hidden), 1);
  assert.equal(hiddenOnTab(apps, "SKIP", hidden), 0, "SKIP and DISCARDED list every row");
  const counts = tabCounts(apps, 7, hidden, false);
  assert.deepEqual([counts.INBOX, counts.ALL, counts.EVALUATED, counts.SKIP, counts.OFFER], [7, 3, 1, 1, 0]);
  assert.deepEqual([tabFromParam("tracked"), tabFromParam("inbox"), tabFromParam("skip"), tabFromParam(null)], ["ALL", "INBOX", "SKIP", "INBOX"]);
});
