import { test } from "node:test";
import assert from "node:assert/strict";
import { SEEK_PAGES, SEEK_SEARCHES_MAX, SEEK_SECTION, SEEK_SITES, isSeekPostingUrl, isSeekSearchUrl, parseSeekPage, seekFetchUrl, seekListing, seekSearchName, seekSearchUrl, seekSearches } from "../lib/discover/seekSearches";
import { captureFromHtml } from "../lib/posting/capture";
import { trimPageHtml } from "../lib/posting/html";
import { discoverResultFromScan } from "../lib/extension/discoverMap";
import { readPostings, type ReadDeps } from "../extension/src/background/readPostings";
import type { CaptureResult, ScanProgress } from "../lib/extension/contract";
import { scanInputFor } from "../lib/discover/scanInput";

// A member's workbook: roles (title filter, primary role), Targets › Location (one line per city, then per country), Posting age, and the SEEK section.
const wb = ({ keywords = "", role = "", countries = "", cities = "", age = "", seek = {} as Record<string, string> } = {}) =>
  ({ roles: { keywords, role }, location: { city: [cities, countries].filter(Boolean).join("\n") }, "scan-filters": { maxAgeDays: age }, [SEEK_SECTION]: seek });

test("no SEEK set-up: roles from the title filter, places from Targets › Location, age from the posting-age limit", () => {
  const r = seekSearches(wb({ keywords: "Data Analyst\nBI Developer", countries: "New Zealand", cities: "Wellington\nAuckland", age: "14" }));
  assert.equal(r.origin, "derived");
  assert.deepEqual(r.searches.map(seekSearchName), ["SEEK NZ · Data Analyst — Wellington", "SEEK NZ · Data Analyst — Auckland", "SEEK NZ · BI Developer — Wellington", "SEEK NZ · BI Developer — Auckland"]);
  assert.ok(r.searches.every((s) => s.daterange === 14));
  assert.equal(r.basis.keywordsFrom, "title filter");
});

test("a country with no city SEEK knows searches the whole country; Australia picks the AU site; both sites can run", () => {
  assert.deepEqual(seekSearches(wb({ keywords: "PM", countries: "New Zealand" })).searches, [{ site: "nz", keyword: "PM", location: "" }]);
  assert.deepEqual(seekSearches(wb({ keywords: "PM", countries: "Australia", cities: "Sydney" })).searches.map(seekSearchName), ["SEEK AU · PM — Sydney"]);
  assert.deepEqual(seekSearches(wb({ keywords: "PM", countries: "New Zealand\nAustralia" })).searches.map((s) => s.site), ["nz", "au"]);
  // A city alone is enough: Wellington is in New Zealand.
  assert.deepEqual(seekSearches(wb({ keywords: "PM", cities: "Wellington" })).searches.map(seekSearchName), ["SEEK NZ · PM — Wellington"]);
});

test("nothing runs for a member outside SEEK's countries, or with SEEK switched off", () => {
  assert.equal(seekSearches(wb({ keywords: "PM", countries: "Germany", cities: "Berlin" })).searches.length, 0);
  const off = seekSearches(wb({ keywords: "PM", countries: "New Zealand", seek: { enabled: "off" } }));
  assert.equal(off.off, true);
  assert.equal(off.searches.length, 0);
});

test("without a title filter, the primary role and the main-target archetypes are the keywords", () => {
  const r = seekSearches(wb({ role: "Head of Data", countries: "New Zealand" }), ["Analytics Lead", "head of data"]);
  assert.deepEqual(r.searches.map((s) => s.keyword), ["Head of Data", "Analytics Lead"]);
  assert.equal(r.basis.keywordsFrom, "target roles");
});

test("custom lines replace the derived searches, run on the site that knows their place, and a bad one is refused", () => {
  const r = seekSearches(wb({ keywords: "PM", countries: "New Zealand", seek: { searches: "data analyst — Sydney\nengineer\nx — Atlantis" } }));
  assert.equal(r.origin, "custom");
  assert.deepEqual(r.searches.map(seekSearchName), ["SEEK AU · data analyst — Sydney", "SEEK NZ · engineer"]);
  assert.equal(r.invalid.length, 1);
  assert.match(r.invalid[0].error, /Unknown SEEK NZ location "Atlantis"/);
});

test("a scan runs at most SEEK_SEARCHES_MAX searches and says how many wait", () => {
  const r = seekSearches(wb({ keywords: "a\nb\nc", countries: "New Zealand", cities: "Wellington\nAuckland" }));
  assert.equal(r.searches.length, SEEK_SEARCHES_MAX);
  assert.equal(r.dropped, 6 - SEEK_SEARCHES_MAX);
});

test("the scan input carries the searches, or null when there are none", () => {
  assert.equal(scanInputFor({}).seek, null);
  assert.deepEqual(scanInputFor(wb({ keywords: "data analyst", cities: "Wellington" })).seek, { searches: [{ site: "nz", keyword: "data analyst", location: "Wellington" }] });
});

test("names and URLs: upstream's SEO path, page 1", () => {
  const s = { site: "nz" as const, keyword: "Data Analyst", location: "Wellington", daterange: 7 };
  assert.equal(seekSearchName(s), "SEEK NZ · Data Analyst — Wellington");
  assert.equal(seekSearchUrl(s), "https://nz.seek.com/data-analyst-jobs/in-All-Wellington?daterange=7");
  assert.equal(seekSearchUrl({ site: "au", keyword: "pm", location: "Sydney" }), "https://au.seek.com/pm-jobs/in-Sydney-NSW");
});

test("a SEEK AU ad is fetched from au.seek.com; every other URL is left alone", () => {
  assert.equal(seekFetchUrl("https://www.seek.com.au/job/96368388"), "https://au.seek.com/job/96368388");
  assert.equal(seekFetchUrl("https://seek.com.au/job/96368388?ref=x"), "https://au.seek.com/job/96368388");
  assert.equal(seekFetchUrl("https://nz.seek.com/job/96365755"), "https://nz.seek.com/job/96365755");
  assert.equal(seekFetchUrl("https://www.seek.com.au/data-jobs"), "https://www.seek.com.au/data-jobs");
});

test("the vendored parser reads jobs out of window.SEEK_REDUX_DATA", () => {
  const data = { results: { results: { jobs: [
    { id: 1, title: "Data &amp; Insights Analyst", advertiser: { description: "Basketball New Zealand" }, locations: [{ label: "Wellington Central, Wellington", countryCode: "NZ" }], listingDate: "2026-12-08T01:00:00Z", workArrangements: { data: [{ label: { text: "Hybrid" } }] } },
    { id: 1, title: "dupe", advertiser: { description: "x" } },
  ] } } };
  const html = `<script>window.SEEK_REDUX_DATA = ${JSON.stringify(data).replace('"x"}', '"x", "y": undefined}')};</script>`;
  const [job, ...rest] = parseSeekPage(html, SEEK_SITES.nz);
  assert.equal(rest.length, 0);
  assert.deepEqual({ url: job.url, title: job.title, company: job.company, location: job.location, postedAt: job.postedAt, workArrangement: job.workArrangement },
    { url: "https://nz.seek.com/job/1", title: "Data & Insights Analyst", company: "Basketball New Zealand", location: "Wellington Central, Wellington, New Zealand", postedAt: "2026-12-08", workArrangement: "Hybrid" });
  assert.equal(parseSeekPage(html, SEEK_SITES.au)[0].url, "https://www.seek.com.au/job/1");
  assert.throws(() => parseSeekPage("<html>blocked</html>"), /SEEK_REDUX_DATA not found/);
});

// A results page as SEEK serves it: the jobs inline in window.SEEK_REDUX_DATA.
const redux = (jobs: object[]) => `<html><head><title>Data Analyst Jobs in Wellington - SEEK</title></head><body><a href="/job/9">x</a><script>window.SEEK_REDUX_DATA = ${JSON.stringify({ results: { results: { jobs } } })};</script></body></html>`;
const seekJob = (id: number, title: string) => ({ id, title, advertiser: { description: `Employer ${id}` }, locations: [{ label: "Wellington", countryCode: "NZ" }], listingDate: "2026-12-09T00:00:00Z" });

test("SEEK URLs: search pages and ads, on both sites, and nothing else", () => {
  assert.ok(isSeekSearchUrl("https://nz.seek.com/data-analyst-jobs/in-All-Wellington?page=2"));
  assert.ok(isSeekSearchUrl("https://au.seek.com/pm-jobs"));
  assert.ok(!isSeekSearchUrl("https://nz.seek.com/job/123"));
  assert.ok(!isSeekSearchUrl("https://evil.example/data-analyst-jobs"));
  assert.ok(isSeekPostingUrl("https://nz.seek.com/job/96365755"));
  assert.ok(isSeekPostingUrl("https://www.seek.com.au/job/96368388"));
  assert.ok(!isSeekPostingUrl("https://nz.seek.com/data-analyst-jobs"));
  assert.ok(!isSeekPostingUrl("https://seek.com.au.evil.example/job/1"));
});

test("capture reads a rendered SEEK results page with upstream's parser, employers included, and pages to SEEK_PAGES", () => {
  const url = "https://nz.seek.com/data-analyst-jobs/in-All-Wellington";
  const r = captureFromHtml({ url, html: redux([seekJob(1, "Data Analyst"), seekJob(2, "Sales Lead")]), include: ["analyst"] });
  assert.equal(r.kind, "listing");
  if (r.kind !== "listing") return;
  assert.deepEqual(r.jobs.map((j) => [j.url, j.company, j.matches]), [["https://nz.seek.com/job/1", "Employer 1", true], ["https://nz.seek.com/job/2", "Employer 2", false]]);
  assert.equal(r.next, `${url}?page=2`);
  const last = seekListing(`${url}?page=${SEEK_PAGES}`, redux([seekJob(3, "x")]))!;
  assert.equal(last.next, null);
  assert.equal(seekListing(`${url}?page=2`, redux([]))!.next, null);
  // A challenge page, or a changed layout: not read as SEEK, so the usual reading applies.
  assert.equal(seekListing(url, "<html>Just a moment…</html>"), null);
});

test("trimming a page too large to send keeps SEEK's data script", () => {
  const html = redux([seekJob(1, "Data Analyst")]) + `<script>var big = "${"x".repeat(5000)}";</script>`;
  const out = trimPageHtml(html, 3000);
  assert.ok(out.includes("window.SEEK_REDUX_DATA"));
  assert.ok(!out.includes("xxxxxxxx"));
});

test("a scan's SEEK board keeps each job's employer and says where it was read", () => {
  const p: ScanProgress = { id: "s", startedAt: "2026-12-11T00:00:00Z", finishedAt: "2026-12-11T00:01:00Z", needsPermission: [], boards: [
    { name: "SEEK NZ · data analyst — Wellington", url: "https://nz.seek.com/data-analyst-jobs/in-All-Wellington", status: "ok", pages: 1, finalUrl: null, board: null, total: 1, matched: 1, jobs: [{ id: "u", title: "Data Analyst", url: "https://nz.seek.com/job/1", location: "Wellington", postedAt: null, company: "Employer 1", matches: true }] },
  ] };
  const [b] = discoverResultFromScan(p).boards;
  assert.equal(b.atsLabel, "SEEK, read in your browser");
  assert.equal(b.jobs[0].company, "Employer 1");
});

test("read-postings: reads allowed ads in the browser, AU from au.seek.com, and reports every failure per URL", async () => {
  const text = "About the role. ".repeat(30);
  const fetched: string[] = [];
  const deps: ReadDeps = {
    hasPermission: async (o) => o !== "https://nz.seek.com",
    fetchHtml: async (u) => { fetched.push(u); if (u.endsWith("/500")) throw new Error("the site answered 403"); return "<html></html>"; },
    capture: async (req): Promise<CaptureResult> => ({ v: 1, url: req.url, capturedAt: "", kind: "posting", confidence: "medium", posting: { url: req.url, finalUrl: req.url, method: "html", title: "PM", company: "Tinybeans", location: "Sydney NSW", postedAt: null, closesAt: null, text: req.url.endsWith("/2") ? "short" : text, liveness: { result: "uncertain", code: "no_apply_control", evidence: "" } } as never }),
  };
  const out = await readPostings(["https://www.seek.com.au/job/1", "https://au.seek.com/job/2", "https://nz.seek.com/job/3", "https://au.seek.com/job/500", "http://au.seek.com/job/4"], deps);
  assert.deepEqual(fetched, ["https://au.seek.com/job/1", "https://au.seek.com/job/2", "https://au.seek.com/job/500"]);
  assert.equal(out[0].ok, true);
  assert.ok(out[0].ok && out[0].text.startsWith("PM — Tinybeans\nLocation: Sydney NSW\n\nAbout the role."));
  assert.equal(out[0].url, "https://www.seek.com.au/job/1");
  assert.deepEqual(out.slice(1).map((x) => x.ok ? "ok" : x.error), ["the ad gave no description to read", "needs your OK to read nz.seek.com", "the site answered 403", "not an https address"]);
});
