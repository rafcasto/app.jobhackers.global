import { test } from "node:test";
import assert from "node:assert/strict";
import { TITLE_OVERRIDES_SECTION, cleanTitleOverrides, makeTitleWidener, parseTitleOverrides, titleOverridesFrom } from "../lib/discover/titleOverrides";
import { discoverResultFromScan } from "../lib/extension/discoverMap";
import { scanInputFor } from "../lib/discover/scanInput";
import type { ScanProgress } from "../lib/extension/contract";

test("one rule per line: companies, a colon, extra titles; other lines are reported", () => {
  const r = parseTitleOverrides("University of Auckland, AUT: Administrator, Coordinator\nno colon here\n: Admin\nAcme:");
  assert.deepEqual(r.overrides, [{ companies: ["University of Auckland", "AUT"], positive_extra: ["Administrator", "Coordinator"] }]);
  assert.deepEqual(r.invalid, ["no colon here", ": Admin", "Acme:"]);
  assert.deepEqual(titleOverridesFrom({}), []);
  assert.deepEqual(scanInputFor({ [TITLE_OVERRIDES_SECTION]: { overrides: "AUT: Coordinator" } }).titleOverrides, [{ companies: ["AUT"], positive_extra: ["Coordinator"] }]);
});

test("the widener: only the named companies, case and punctuation aside; negatives still win", () => {
  const w = makeTitleWidener([{ companies: ["University of Auckland"], positive_extra: ["Coordinator"] }], ["Intern"])!;
  assert.equal(w("Programme Coordinator", "university-of-auckland"), true);
  assert.equal(w("Programme Coordinator", "Acme"), false);
  assert.equal(w("Coordinator Intern", "University of Auckland"), false);
  assert.equal(w("Programme Coordinator", undefined, "UNIVERSITY OF AUCKLAND"), true);
  assert.equal(makeTitleWidener([], []), null);
});

test("a request body's rules are cleaned, never thrown on", () => {
  assert.deepEqual(cleanTitleOverrides([{ companies: ["AUT", 3], positive_extra: ["Admin"] }, { companies: [] }, null, "x"]), [{ companies: ["AUT"], positive_extra: ["Admin"] }]);
  assert.deepEqual(cleanTitleOverrides("nope"), []);
});

test("an extension scan keeps the jobs an override widens, and counts them as matched", () => {
  const job = (id: string, title: string, matches: boolean) => ({ id, title, url: `https://x.example/${id}`, location: "", postedAt: null, matches });
  const p = { id: "s", startedAt: "2026-12-11T00:00:00Z", finishedAt: "2026-12-11T00:01:00Z", needsPermission: [],
    boards: [{ name: "AUT", url: "https://aut.example/jobs", status: "ok", pages: 1, total: 3, matched: 1, jobs: [job("1", "Data Analyst", true), job("2", "Faculty Coordinator", false), job("3", "Chef", false)] }] } as unknown as ScanProgress;
  assert.deepEqual(discoverResultFromScan(p).boards[0].jobs.map((j) => j.id), ["1"]);
  const widened = discoverResultFromScan(p, makeTitleWidener([{ companies: ["AUT"], positive_extra: ["Coordinator"] }], [])).boards[0];
  assert.deepEqual(widened.jobs.map((j) => j.id), ["1", "2"]);
  assert.equal(widened.matched, 2);
});
