import { test } from "node:test";
import assert from "node:assert/strict";
import { runScan, freshJobs, originOf, type ScanDriver, type PageSnapshot } from "../extension/src/background/scan";
import type { CaptureRequest, CaptureResult, CaptureJob, ScanProgress } from "../lib/extension/contract";
import { CONTRACT_VERSION } from "../lib/extension/contract";

// A scripted browser: each URL is a page; each page classifies to a fixed result. The driver records what it did.
type Script = Record<string, CaptureResult | Error>;
const job = (title: string, url: string, matches = true, postedAt: string | null = null): CaptureJob => ({ id: url, title, url, location: "", postedAt, matches });
const base = (url: string) => ({ v: CONTRACT_VERSION, url, capturedAt: "2026-12-04T09:00:00Z" } as const);
const listing = (url: string, jobs: CaptureJob[], next: string | null = null): CaptureResult => ({ ...base(url), kind: "listing", board: null, jobs, total: jobs.length, matched: jobs.filter((j) => j.matches).length, next, title: "Open roles" });
const none = (url: string, listingUrl?: string): CaptureResult => ({ ...base(url), kind: "none", reason: "too little text", title: "Careers", ...(listingUrl ? { listingUrl, listingLabel: "Search jobs" } : {}) });
const posting = (url: string, title: string): CaptureResult => ({ ...base(url), kind: "posting", confidence: "high", posting: { url, finalUrl: url, method: "html", title, company: "Acme", location: "Auckland", postedAt: "2026-12-01", closesAt: null, text: "x".repeat(500), liveness: { result: "active", code: "apply_control", evidence: "" } } });

function fake(script: Script, opts: { denied?: string[]; grant?: boolean } = {}) {
  const log: string[] = [];
  let open = 0, peak = 0, nextTab = 1;
  const granted = new Set<string>();
  const driver: ScanDriver = {
    hasPermission: async (o) => !(opts.denied ?? []).includes(o) || granted.has(o),
    requestPermission: opts.grant === undefined ? undefined : async (o) => { log.push(`ask ${o}`); if (opts.grant) granted.add(o); return !!opts.grant; },
    openTab: async () => { open++; peak = Math.max(peak, open); const id = nextTab++; log.push(`open #${id}`); return id; },
    closeTab: async (id) => { open--; log.push(`close #${id}`); },
    goTo: async (id, url): Promise<PageSnapshot> => { log.push(`goto #${id} ${url}`); const s = script[url]; if (s instanceof Error) throw s; if (!s) throw new Error(`no page at ${url}`); return { url, html: `<html>${url}</html>`, title: "t" }; },
    capture: async (req: CaptureRequest) => { log.push(`capture ${req.url}`); const s = script[req.url]; if (s instanceof Error) throw s; return s as CaptureResult; },
    sleep: async () => { log.push("sleep"); },
    now: () => 1_765_000_000_000,
  };
  return { driver, log, peak: () => peak, open: () => open };
}

test("a board is read page by page, following next, deduping across pages, stopping at the page limit", async () => {
  const f = fake({
    "https://acme.com/jobs": listing("https://acme.com/jobs", [job("Engineer", "https://acme.com/jobs/1"), job("Designer", "https://acme.com/jobs/2", false)], "https://acme.com/jobs?page=2"),
    "https://acme.com/jobs?page=2": listing("https://acme.com/jobs?page=2", [job("Engineer", "https://acme.com/jobs/1/"), job("Head of AI", "https://acme.com/jobs/3", true, "2026-12-03")], "https://acme.com/jobs?page=3"),
    "https://acme.com/jobs?page=3": listing("https://acme.com/jobs?page=3", [job("Analyst", "https://acme.com/jobs/4")], "https://acme.com/jobs?page=4"),
  });
  const p = await runScan({ boards: [{ name: "Acme", url: "acme.com/jobs" }], include: [], exclude: [], maxPages: 3 }, f.driver, { pausePerPageMs: 0 });
  const b = p.boards[0];
  assert.equal(b.status, "ok");
  assert.equal(b.pages, 3);
  assert.equal(b.total, 4); // /jobs/1 and /jobs/1/ are one job
  assert.equal(b.matched, 3);
  assert.equal(b.jobs[0].title, "Head of AI"); // newest first
  assert.equal(b.finalUrl, "https://acme.com/jobs?page=3");
  assert.match(b.note ?? "", /3 pages/); assert.match(b.note ?? "", /page limit/);
  assert.equal(f.open(), 0); // the tab was closed
  assert.ok(p.finishedAt);
  assert.deepEqual(f.log.filter((l) => l.startsWith("goto")).length, 3);
});

test("a careers home that lists nothing hops once to its 'Search jobs' link", async () => {
  const f = fake({
    "https://careers.asb.example/home": none("https://careers.asb.example/home", "https://careers.asb.example/search"),
    "https://careers.asb.example/search": listing("https://careers.asb.example/search", [job("Data Risk Manager", "https://careers.asb.example/jobdetails/1")]),
  });
  const p = await runScan({ boards: [{ name: "ASB", url: "https://careers.asb.example/home" }], include: [], exclude: [] }, f.driver, { pausePerPageMs: 0 });
  assert.equal(p.boards[0].status, "ok"); assert.equal(p.boards[0].total, 1); assert.equal(p.boards[0].pages, 2);
  assert.match(p.boards[0].note ?? "", /Search jobs/);
  // …but never hops from a later page, and a hopless 'none' just stops.
  const g = fake({ "https://x.example/": none("https://x.example/") });
  const q = await runScan({ boards: [{ name: "X", url: "https://x.example/" }], include: [], exclude: [] }, g.driver);
  assert.equal(q.boards[0].status, "ok"); assert.equal(q.boards[0].total, 0); assert.match(q.boards[0].note ?? "", /no postings read/);
});

test("a board URL that is itself one posting yields that one job, title-filtered", async () => {
  const f = fake({ "https://acme.com/jobs/99": posting("https://acme.com/jobs/99", "Staff Engineer") });
  const p = await runScan({ boards: [{ name: "Acme", url: "https://acme.com/jobs/99" }], include: ["engineer"], exclude: ["staff"] }, f.driver);
  assert.equal(p.boards[0].total, 1); assert.equal(p.boards[0].matched, 0); assert.equal(p.boards[0].jobs[0].title, "Staff Engineer");
});

test("sites the extension may not read are reported, not scanned — and asked for when a click backs the scan", async () => {
  const script: Script = { "https://a.example/jobs": listing("https://a.example/jobs", [job("A", "https://a.example/jobs/1")]), "https://b.example/jobs": listing("https://b.example/jobs", [job("B", "https://b.example/jobs/1")]) };
  const boards = [{ name: "A", url: "https://a.example/jobs" }, { name: "B", url: "https://b.example/jobs" }];
  const quiet = fake(script, { denied: ["https://b.example"] });
  const p = await runScan({ boards, include: [], exclude: [] }, quiet.driver);
  assert.equal(p.boards[0].status, "ok"); assert.equal(p.boards[1].status, "permission"); assert.deepEqual(p.needsPermission, ["https://b.example"]);
  assert.ok(!quiet.log.some((l) => l.includes("b.example"))); // never opened
  const asked = fake(script, { denied: ["https://b.example"], grant: true });
  const q = await runScan({ boards, include: [], exclude: [] }, asked.driver);
  assert.equal(q.boards[1].status, "ok"); assert.deepEqual(q.needsPermission, []); assert.ok(asked.log.includes("ask https://b.example"));
  const refused = fake(script, { denied: ["https://b.example"], grant: false });
  const r = await runScan({ boards, include: [], exclude: [] }, refused.driver);
  assert.equal(r.boards[1].status, "permission");
});

test("a page that fails leaves the board in error with its tab closed; the others carry on; parallelism is capped", async () => {
  const f = fake({
    "https://a.example/jobs": new Error("the page took too long to load"),
    "https://b.example/jobs": listing("https://b.example/jobs", [job("B", "https://b.example/jobs/1")]),
    "https://c.example/jobs": listing("https://c.example/jobs", [job("C", "https://c.example/jobs/1")]),
  });
  const p = await runScan({ boards: [{ name: "A", url: "https://a.example/jobs" }, { name: "B", url: "https://b.example/jobs" }, { name: "C", url: "https://c.example/jobs" }], include: [], exclude: [] }, f.driver, { parallel: 2 });
  assert.equal(p.boards[0].status, "error"); assert.match(p.boards[0].error ?? "", /too long/);
  assert.equal(p.boards[1].status, "ok"); assert.equal(p.boards[2].status, "ok");
  assert.equal(f.open(), 0); assert.ok(f.peak() <= 2);
});

test("cancelling stops before the next board and marks the rest", async () => {
  const abort = new AbortController();
  const f = fake({ "https://a.example/jobs": listing("https://a.example/jobs", [job("A", "https://a.example/jobs/1")]), "https://b.example/jobs": listing("https://b.example/jobs", []) });
  let seen = 0;
  const p = await runScan({ boards: [{ name: "A", url: "https://a.example/jobs" }, { name: "B", url: "https://b.example/jobs" }], include: [], exclude: [] }, f.driver, { parallel: 1, signal: abort.signal, onProgress: (pr) => { if (pr.boards[0].status === "ok" && !seen++) abort.abort(); } });
  assert.equal(p.boards[0].status, "ok"); assert.equal(p.boards[1].status, "cancelled");
});

test("progress is reported as it happens, and fresh = matched, not on the tracker, newest first", async () => {
  const statuses: string[] = [];
  const f = fake({ "https://a.example/jobs": listing("https://a.example/jobs", [job("Old", "https://a.example/jobs/1", true, "2026-11-01"), job("New", "https://a.example/jobs/2", true, "2026-12-03"), job("Nope", "https://a.example/jobs/3", false), job("Seen", "https://www.a.example/jobs/4/", true, "2026-12-04")]) });
  const p: ScanProgress = await runScan({ boards: [{ name: "A", url: "https://a.example/jobs" }], include: [], exclude: [] }, f.driver, { onProgress: (pr) => statuses.push(pr.boards[0].status) });
  assert.deepEqual([...new Set(statuses)], ["queued", "opening", "reading", "ok"]);
  const fresh = freshJobs(p, new Set(["a.example/jobs/4"]));
  assert.deepEqual(fresh.map((x) => x.job.title), ["New", "Old"]);
  assert.equal(originOf("acme.com/jobs"), "https://acme.com"); assert.equal(originOf("not a url"), null);
});
