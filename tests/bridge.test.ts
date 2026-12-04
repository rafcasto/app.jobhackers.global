import { test } from "node:test";
import assert from "node:assert/strict";
import { BRIDGE_HELLO, BRIDGE_REPLY, BRIDGE_REQUEST, CONTRACT_VERSION, isBridgeHello, isBridgeReply, isBridgeRequest, type ScanProgress } from "../lib/extension/contract";
import { discoverResultFromScan, scanSummary } from "../lib/extension/discoverMap";

test("bridge envelopes are accepted only when whole, versioned, and of an allowed type", () => {
  assert.ok(isBridgeRequest({ type: BRIDGE_REQUEST, v: CONTRACT_VERSION, id: "a1", request: { type: "ping" } }));
  assert.ok(isBridgeRequest({ type: BRIDGE_REQUEST, v: CONTRACT_VERSION, id: "a1", request: { type: "scan", request: { boards: [], include: [], exclude: [] } } }));
  assert.ok(!isBridgeRequest({ type: BRIDGE_REQUEST, v: CONTRACT_VERSION, id: "a1", request: { type: "inbox" } })); // not over the bridge
  assert.ok(!isBridgeRequest({ type: BRIDGE_REQUEST, v: CONTRACT_VERSION, id: "a1", request: { type: "connected" } }));
  assert.ok(!isBridgeRequest({ type: BRIDGE_REQUEST, v: 2, id: "a1", request: { type: "ping" } }));
  assert.ok(!isBridgeRequest({ type: BRIDGE_REQUEST, v: CONTRACT_VERSION, id: "", request: { type: "ping" } }));
  assert.ok(isBridgeReply({ type: BRIDGE_REPLY, v: CONTRACT_VERSION, id: "a1", reply: { ok: true, value: null } }));
  assert.ok(isBridgeReply({ type: BRIDGE_REPLY, v: CONTRACT_VERSION, id: "a1", reply: { ok: false, error: "x" } }));
  assert.ok(!isBridgeReply({ type: BRIDGE_REPLY, v: CONTRACT_VERSION, id: "a1", reply: "yes" }));
  assert.ok(isBridgeHello({ type: BRIDGE_HELLO, v: CONTRACT_VERSION, version: "0.1.0" }));
  assert.ok(!isBridgeHello({ type: BRIDGE_HELLO, v: CONTRACT_VERSION }));
  assert.ok(!isBridgeHello(null));
});

const progress: ScanProgress = {
  id: "s1", startedAt: "2026-12-04T09:00:00Z", finishedAt: null, needsPermission: ["https://c.example"],
  boards: [
    { name: "A", url: "https://a.example/jobs", status: "ok", pages: 2, finalUrl: "https://a.example/jobs?page=2", board: { ats: "lever", label: "Lever", slug: "a", listUrl: "x" }, total: 3, matched: 2, note: "2 pages",
      jobs: [{ id: "1", title: "Engineer", url: "https://a.example/jobs/1", location: "Auckland", postedAt: "2026-12-01", matches: true }, { id: "2", title: "Designer", url: "https://a.example/jobs/2", location: "", postedAt: null, matches: false }, { id: "3", title: "Head of AI", url: "https://a.example/jobs/3", location: "", postedAt: "2026-12-03", matches: true }] },
    { name: "B", url: "https://b.example/careers", status: "error", pages: 1, finalUrl: null, board: null, total: 0, matched: 0, jobs: [], error: "the page took too long to load" },
    { name: "C", url: "https://c.example/jobs", status: "permission", pages: 0, finalUrl: null, board: null, total: 0, matched: 0, jobs: [], error: "needs your OK to read c.example" },
    { name: "D", url: "https://d.example/jobs", status: "reading", pages: 0, finalUrl: null, board: null, total: 0, matched: 0, jobs: [] },
  ],
};

test("a scan's progress becomes the result Discover renders: matched jobs only, statuses mapped, engine named", () => {
  const r = discoverResultFromScan(progress);
  assert.equal(r.scannedAt, "2026-12-04T09:00:00Z");
  const [a, b, c, d] = r.boards;
  assert.equal(a.status, "ok"); assert.equal(a.ats, "lever"); assert.equal(a.atsLabel, "Lever, read in your browser"); assert.equal(a.total, 3); assert.equal(a.matched, 2);
  assert.deepEqual(a.jobs.map((j) => j.title), ["Engineer", "Head of AI"]);
  assert.ok(!("matches" in a.jobs[0]));
  assert.equal(b.status, "error"); assert.match(b.error ?? "", /too long/); assert.equal(b.atsLabel, "your browser");
  assert.equal(c.status, "unsupported"); assert.match(c.error ?? "", /My boards/);
  assert.equal(d.status, "error"); assert.equal(d.error, "reading…");
  assert.deepEqual(scanSummary(progress), { done: 3, total: 4, reading: ["D"] });
  const done = discoverResultFromScan({ ...progress, finishedAt: "2026-12-04T09:05:00Z" });
  assert.equal(done.scannedAt, "2026-12-04T09:05:00Z");
});
