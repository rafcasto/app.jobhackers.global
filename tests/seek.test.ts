import { test } from "node:test";
import assert from "node:assert/strict";
import { SEEK_SEARCHES_MAX, SEEK_SECTION, SEEK_SITES, parseSeekPage, sanitizeSeekInput, seekFetchUrl, seekSearchName, seekSearchUrl, seekSearches } from "../lib/discover/seekSearches";
import { scanInputFor } from "../lib/discover/scanInput";

const wb = (searches: string, site = "", days = "") => ({ [SEEK_SECTION]: { searches, site, days } });

test("a SEEK line is keyword — location; the location is optional", () => {
  const r = seekSearches(wb("data analyst — Wellington\nproduct manager"));
  assert.equal(r.site, "nz");
  assert.deepEqual(r.searches, [{ keyword: "data analyst", location: "Wellington" }, { keyword: "product manager", location: "" }]);
  assert.deepEqual(r.invalid, []);
});

test("the site is NZ unless the member picks AU, and the days become upstream's daterange", () => {
  const r = seekSearches(wb("product manager — Sydney", "AU", "7"));
  assert.equal(r.site, "au");
  assert.deepEqual(r.searches, [{ keyword: "product manager", location: "Sydney", daterange: 7 }]);
  assert.equal(seekSearches(wb("x", "nonsense")).site, "nz");
  assert.equal(seekSearches(wb("x", "", "soon")).searches[0].daterange, undefined);
});

test("a location SEEK doesn't know is refused with upstream's message, never guessed", () => {
  const r = seekSearches(wb("data analyst — Atlantis\nengineer — Auckland"));
  assert.deepEqual(r.searches.map((s) => s.keyword), ["engineer"]);
  assert.equal(r.invalid.length, 1);
  assert.match(r.invalid[0].error, /Unknown SEEK NZ location "Atlantis"/);
  // Sydney is an AU place: on the NZ site it is unknown.
  assert.equal(seekSearches(wb("pm — Sydney")).invalid.length, 1);
});

test("a scan runs at most SEEK_SEARCHES_MAX searches and says how many wait", () => {
  const r = seekSearches(wb(Array.from({ length: SEEK_SEARCHES_MAX + 2 }, (_, i) => `role ${i}`).join("\n")));
  assert.equal(r.searches.length, SEEK_SEARCHES_MAX);
  assert.equal(r.dropped, 2);
});

test("the scan input carries the searches, or null when there are none", () => {
  assert.equal(scanInputFor({}).seek, null);
  assert.deepEqual(scanInputFor(wb("data analyst — Wellington")).seek, { site: "nz", searches: [{ keyword: "data analyst", location: "Wellington" }] });
});

test("names and URLs: upstream's SEO path, page 1", () => {
  const s = { keyword: "Data Analyst", location: "Wellington", daterange: 7 };
  assert.equal(seekSearchName("nz", s), "SEEK NZ · Data Analyst — Wellington");
  assert.equal(seekSearchUrl("nz", s), "https://nz.seek.com/data-analyst-jobs/in-All-Wellington?daterange=7");
  assert.equal(seekSearchUrl("au", { keyword: "pm", location: "Sydney" }), "https://au.seek.com/pm-jobs/in-Sydney-NSW");
});

test("the server only runs well-formed searches from a request body", () => {
  assert.equal(sanitizeSeekInput(null), null);
  assert.equal(sanitizeSeekInput({ site: "au", searches: [] }), null);
  assert.equal(sanitizeSeekInput({ searches: [{ keyword: "  " }, { keyword: 3 }] }), null);
  const many = Array.from({ length: 9 }, (_, i) => ({ keyword: `k${i}`, location: "Auckland", daterange: 14 }));
  const r = sanitizeSeekInput({ site: "evil.com/au", searches: many })!;
  assert.equal(r.site, "nz");
  assert.equal(r.searches.length, SEEK_SEARCHES_MAX);
  assert.deepEqual(r.searches[0], { keyword: "k0", location: "Auckland", daterange: 14 });
  assert.equal(sanitizeSeekInput({ site: "au", searches: [{ keyword: "x", daterange: -1 }] })!.searches[0].daterange, undefined);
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
