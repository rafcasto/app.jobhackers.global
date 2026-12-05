import { test } from "node:test";
import assert from "node:assert/strict";
import { isConnectMessage, CONNECT_MESSAGE_TYPE, CONTRACT_VERSION, STATE_RE } from "../lib/extension/contract";
import { safeNextPath } from "../lib/nextPath";

test("a connect message is accepted only with every field the extension needs", () => {
  const ok = { type: CONNECT_MESSAGE_TYPE, v: CONTRACT_VERSION, state: "abcdefghijklmnop", customToken: "eyJ…", uid: "u1", email: "a@b.c" };
  assert.ok(isConnectMessage(ok));
  assert.ok(isConnectMessage({ ...ok, email: null }));
  assert.ok(!isConnectMessage({ ...ok, v: 2 }));
  assert.ok(!isConnectMessage({ ...ok, type: "other" }));
  assert.ok(!isConnectMessage({ ...ok, customToken: "" }));
  assert.ok(!isConnectMessage({ ...ok, state: "" }));
  assert.ok(!isConnectMessage(null));
  assert.ok(!isConnectMessage("string"));
});

test("the one-time state is a URL-safe nonce of a sensible length", () => {
  assert.ok(STATE_RE.test("Ab3_-".repeat(4)));
  assert.ok(!STATE_RE.test("short"));
  assert.ok(!STATE_RE.test("x".repeat(129)));
  assert.ok(!STATE_RE.test("has space here and more and more"));
  assert.ok(!STATE_RE.test("has/slash/here/and/more/and/more"));
});

test("?next= goes only to our own paths", () => {
  assert.equal(safeNextPath("/extension/connect?state=abc"), "/extension/connect?state=abc");
  assert.equal(safeNextPath("/settings"), "/settings");
  assert.equal(safeNextPath("//evil.example/x"), "/today");
  assert.equal(safeNextPath("https://evil.example"), "/today");
  assert.equal(safeNextPath("/javascript:alert(1)"), "/today");
  assert.equal(safeNextPath("/a b"), "/today");
  assert.equal(safeNextPath("/x\\y"), "/today");
  assert.equal(safeNextPath(null), "/today");
  assert.equal(safeNextPath(undefined, "/x"), "/x");
});

// ---- inbox helpers ----
import { appendTracked, applicationFromItem, companyFromHost, companyKey, eventForCapture, isIsoDay, parseTracked, urlKey } from "../lib/extension/inbox";

test("one key per posting: case, www, hash, tracking params and trailing slashes don't make two", () => {
  const k = urlKey("https://www.Acme.com/jobs/123/");
  assert.equal(k, "acme.com/jobs/123");
  assert.equal(urlKey("https://acme.com/jobs/123?utm_source=li&gh_src=abc#apply"), k);
  assert.equal(urlKey("acme.com/jobs/123"), k);
  assert.notEqual(urlKey("https://acme.com/jobs/123?page=2"), k); // a real parameter stays
  assert.equal(urlKey("https://boards.greenhouse.io/acme/jobs/1?gh_jid=1"), "boards.greenhouse.io/acme/jobs/1");
});

test("a company name falls out of a careers host when the page gave none", () => {
  assert.equal(companyFromHost("https://careers.acme.com/jobs/1"), "Acme");
  assert.equal(companyFromHost("https://www.trade-me.co.nz/careers"), "Trade Me");
  assert.equal(companyFromHost("https://acme.wd3.myworkdayjobs.com/External"), "Myworkdayjobs"); // the honest answer; the member renames it
  assert.equal(companyFromHost("nonsense"), "Nonsense");
});

test("an inbox item becomes the row Discover would write — discovered, today, with text and verdict when it was a posting", () => {
  const row = applicationFromItem({ url: "https://careers.acme.com/jobs/1", title: "Head of AI", location: "Auckland", postedAt: "2026-12-01", text: "Lead the team.", liveness: { result: "active", code: "apply_control", evidence: "the page shows an apply control" } }, "2026-12-04", 1700000000000);
  assert.equal(row.company, "Acme");
  assert.equal(row.state, "discovered");
  assert.equal(row.stateAt, "2026-12-04");
  assert.equal(row.discoveredAt, "2026-12-01");
  assert.equal(row.source, "extension");
  assert.equal(row.notes, "Location: Auckland");
  assert.equal(row.jd, "Head of AI — Acme\nLocation: Auckland\n\nLead the team.");
  assert.equal(row.liveness?.result, "active");
  assert.equal(row.liveness?.checkedAt, new Date(1700000000000).toISOString());
  const bare = applicationFromItem({ url: "https://acme.com/jobs/2", title: "Designer", company: "Acme Ltd" }, "2026-12-04");
  assert.equal(bare.company, "Acme Ltd");
  assert.equal(bare.discoveredAt, "2026-12-04");
  assert.ok(!("jd" in bare) && !("liveness" in bare)); // Firestore refuses undefined; the keys are simply absent
  const ev = eventForCapture("app1", "https://www.acme.com/jobs/2", "2026-12-04");
  assert.equal(ev.to, "discovered"); assert.equal(ev.source, "extension"); assert.equal(ev.note, "Captured by the extension on acme.com");
});

test("tracked companies: parse the Compass lines, append one per host, never twice", () => {
  const text = "Acme — https://careers.acme.com\nXero - xero.com/careers\nNo URL Co";
  assert.deepEqual(parseTracked(text), [{ name: "Acme", url: "https://careers.acme.com" }, { name: "Xero", url: "xero.com/careers" }, { name: "No URL Co", url: "" }]);
  const a = appendTracked(text, "Trade Me", "https://www.trademe.co.nz/careers/");
  assert.ok(a.added); assert.equal(a.line, "Trade Me — https://www.trademe.co.nz/careers/"); assert.ok(a.text.endsWith(`\n${a.line}`));
  const again = appendTracked(a.text, "", "https://trademe.co.nz/careers/jobs");
  assert.ok(!again.added); assert.equal(again.text, a.text);
  const first = appendTracked(undefined, "", "https://careers.acme.com/search");
  assert.ok(first.added); assert.equal(first.text, "Acme — https://careers.acme.com/search");
  assert.ok(isIsoDay("2026-12-04")); assert.ok(!isIsoDay("2026-13-40")); assert.ok(!isIsoDay("yesterday"));
});

test("a company's key is its host — or host/company on a board many companies share", () => {
  assert.equal(companyKey("https://careers.acme.com/search?q=x"), "careers.acme.com");
  assert.equal(companyKey("https://www.Acme.com/careers/"), "acme.com");
  assert.equal(companyKey("https://boards.greenhouse.io/acme"), "boards.greenhouse.io/acme");
  assert.equal(companyKey("https://boards.greenhouse.io/Acme/jobs/4012345?gh_jid=1"), "boards.greenhouse.io/acme");
  assert.equal(companyKey("https://boards.greenhouse.io/embed/job_board?for=acme"), "boards.greenhouse.io/acme");
  assert.equal(companyKey("https://jobs.lever.co/globex/1a2b3c4d-1111-2222-3333-444455556666"), "jobs.lever.co/globex");
  assert.equal(companyKey("https://jobs.ashbyhq.com/initech"), "jobs.ashbyhq.com/initech");
  assert.equal(companyKey("https://www.linkedin.com/company/initech/jobs/"), "linkedin.com/company/initech");
  assert.equal(companyKey("https://nz.indeed.com/cmp/Initech/jobs"), "nz.indeed.com"); // a regional host is the company's own key — not in the shared list
  assert.equal(companyKey("https://www.indeed.com/cmp/Initech/jobs"), "indeed.com/cmp/initech");
  assert.equal(companyKey("https://www.seek.co.nz/companies/initech-432"), "seek.co.nz/companies/initech-432");
  assert.equal(companyKey("https://jobs.lever.co/"), "jobs.lever.co"); // the board's front door, no company
  assert.equal(companyKey("nonsense url"), "");
});

test("two companies on the same job board are both tracked; the same company by another job path is not tracked twice", () => {
  const a = appendTracked(undefined, "Acme", "https://boards.greenhouse.io/acme");
  assert.ok(a.added);
  const b = appendTracked(a.text, "Globex", "https://boards.greenhouse.io/globex");
  assert.ok(b.added, "a second company on the same host is a different company");
  assert.equal(b.text, "Acme — https://boards.greenhouse.io/acme\nGlobex — https://boards.greenhouse.io/globex");
  const again = appendTracked(b.text, "Acme", "https://boards.greenhouse.io/acme/jobs/4012345?gh_src=abc");
  assert.ok(!again.added, "a job on an already tracked board is the same company");
  assert.equal(again.text, b.text);
  const lever = appendTracked(b.text, "", "https://jobs.lever.co/acme");
  assert.ok(lever.added, "the same company name on a different board is another board to scan");
  assert.equal(lever.line, "Lever — https://jobs.lever.co/acme"); // the honest host-derived name; the popup passes the board's slug when it has one
});

import { isConnected } from "../lib/extension/contract";
test("an extension connection counts as connected only when the last connect came after the last disconnect", () => {
  assert.ok(isConnected({ connectedAt: 10 }));
  assert.ok(!isConnected({ connectedAt: 10, revokedAt: 20 }));
  assert.ok(isConnected({ connectedAt: 30, revokedAt: 20 }));
  assert.ok(!isConnected(null));
  assert.ok(!isConnected(undefined));
});

import { sharedUrl } from "../lib/extension/share";
test("the share sheet's link is found wherever the browser put it", () => {
  assert.equal(sharedUrl({ url: "https://acme.com/jobs/1" }), "https://acme.com/jobs/1");
  assert.equal(sharedUrl({ url: "", text: "Head of AI at Acme https://acme.com/jobs/1." }), "https://acme.com/jobs/1");
  assert.equal(sharedUrl({ title: "See https://acme.com/jobs/2?x=1) now" }), "https://acme.com/jobs/2?x=1");
  assert.equal(sharedUrl({ text: "no link here" }), null);
  assert.equal(sharedUrl({}), null);
});

test("a row captured from the share sheet says so", () => {
  const row = applicationFromItem({ url: "https://acme.com/jobs/1", title: "Designer" }, "2026-12-04", 1, "share");
  assert.equal(row.source, "share sheet");
  assert.equal(eventForCapture("a", "https://acme.com/jobs/1", "2026-12-04", 1, "share").note, "Captured from the share sheet on acme.com");
  assert.equal(eventForCapture("a", "https://acme.com/jobs/1", "2026-12-04").note, "Captured by the extension on acme.com");
});

test("a page the server fetched carries its status into the verdict", () => {
  const r = captureFromHtmlFetched();
  assert.equal(r.kind, "posting"); if (r.kind !== "posting") return;
  assert.equal(r.posting.liveness.code, "http_404");
  assert.equal(r.posting.finalUrl, "https://acme.com/careers/jobs/999-final");
});
import { captureFromHtml as _cap } from "../lib/posting/capture";
function captureFromHtmlFetched() { return _cap({ url: "https://acme.com/careers/jobs/999", html: "<html><head><title>Not found | Acme</title></head><body><main><p>That role is gone.</p></main></body></html>", status: 404, finalUrl: "https://acme.com/careers/jobs/999-final" }); }
