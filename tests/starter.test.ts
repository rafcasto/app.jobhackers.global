import { test } from "node:test";
import assert from "node:assert/strict";
import { SCAN_MAX_BOARDS, STARTER_COMPANIES, STARTER_TRACKED_TEXT, trackedCompaniesText } from "../lib/discover/starter";
import { detectBoard } from "../lib/posting/ats";
import { appendTracked, parseTracked } from "../lib/extension/inbox";

test("every starter company is a feed Discover reads directly, on the vendor it says", () => {
  for (const c of STARTER_COMPANIES) {
    const b = detectBoard(c.url);
    assert.ok(b, `${c.name}: ${c.url} is not a feed`);
    assert.equal(b.ats, c.ats, c.name);
  }
});

test("the starter list fits in one scan, with no company or board twice", () => {
  assert.ok(STARTER_COMPANIES.length <= SCAN_MAX_BOARDS);
  assert.equal(new Set(STARTER_COMPANIES.map((c) => c.name.toLowerCase())).size, STARTER_COMPANIES.length);
  assert.equal(new Set(STARTER_COMPANIES.map((c) => detectBoard(c.url)!.listUrl)).size, STARTER_COMPANIES.length);
});

test("the starter text parses back into the same names and URLs", () => {
  assert.deepEqual(parseTracked(STARTER_TRACKED_TEXT), STARTER_COMPANIES.map(({ name, url }) => ({ name, url })));
});

test("never saved → the starter list; saved, even empty → the member's own", () => {
  assert.deepEqual(trackedCompaniesText(undefined), { text: STARTER_TRACKED_TEXT, starter: true });
  assert.deepEqual(trackedCompaniesText(null), { text: STARTER_TRACKED_TEXT, starter: true });
  assert.deepEqual(trackedCompaniesText(""), { text: "", starter: false });
  assert.deepEqual(trackedCompaniesText("Acme — https://jobs.lever.co/acme"), { text: "Acme — https://jobs.lever.co/acme", starter: false });
});

test("the starter list leaves room for the Watchlist, never the member's own list", () => {
  assert.equal(parseTracked(trackedCompaniesText(undefined, { reserve: 3 }).text).length, Math.min(STARTER_COMPANIES.length, SCAN_MAX_BOARDS - 3));
  assert.equal(trackedCompaniesText(undefined, { reserve: SCAN_MAX_BOARDS + 5 }).text, "");
  assert.equal(trackedCompaniesText("Mine — https://jobs.lever.co/mine", { reserve: 39 }).text, "Mine — https://jobs.lever.co/mine");
});

test("tracking a company before saving the list adds it to the starter list instead of replacing it", () => {
  const r = appendTracked(trackedCompaniesText(undefined).text, "Acme", "https://jobs.lever.co/acme");
  assert.equal(r.added, true);
  assert.equal(parseTracked(r.text).length, STARTER_COMPANIES.length + 1);
  assert.equal(appendTracked(trackedCompaniesText(undefined).text, "Anthropic", "https://job-boards.greenhouse.io/anthropic").added, false);
});
