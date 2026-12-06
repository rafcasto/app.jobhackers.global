import { test } from "node:test";
import assert from "node:assert/strict";
import { compactScan, STORED_JOBS_PER_BOARD } from "../lib/extension/discoverMap";
import type { DiscoverResult } from "../app/api/discover/route";

const job = (i: number) => ({ id: String(i), title: `Role ${i}`, url: `https://acme.example/jobs/${i}`, location: "", postedAt: null });

test("a kept scan trims each board to the document's budget and says so on the board", () => {
  const big: DiscoverResult = { scannedAt: "2026-12-06T07:00:00Z", boards: [
    { name: "Acme", url: "https://acme.example/careers", ats: "greenhouse", atsLabel: "Greenhouse", status: "ok", total: 400, matched: 200, jobs: Array.from({ length: 200 }, (_, i) => job(i)) },
    { name: "Small", url: "https://small.example/jobs", ats: "lever", atsLabel: "Lever", status: "ok", total: 3, matched: 3, jobs: [job(1), job(2), job(3)] },
  ] };
  const s = compactScan(big, "browser", "2026-12-06T07:01:00Z");
  assert.equal(s.engine, "browser");
  assert.equal(s.savedAt, "2026-12-06T07:01:00Z");
  assert.equal(s.truncated, 200 - STORED_JOBS_PER_BOARD);
  assert.equal(s.result.boards[0].jobs.length, STORED_JOBS_PER_BOARD);
  assert.match(s.result.boards[0].note ?? "", /50 more matching roles not kept/);
  assert.equal(s.result.boards[1].jobs.length, 3);
  assert.equal(s.result.boards[1].note, undefined);
  assert.equal(s.result.scannedAt, big.scannedAt);
  // The input is not mutated.
  assert.equal(big.boards[0].jobs.length, 200);
});
