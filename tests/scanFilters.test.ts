import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_MAX_AGE_DAYS, makeScanFilter, scanFilterConfig, scanFilterValues, type ScanJob } from "../lib/discover/scanFilters";
import type { Workbook } from "../lib/pipeline/types";

const NOW = Date.parse("2026-12-07T00:00:00Z");
const job = (location: string, title = "Product Manager", postedAt: string | null = "2026-12-01"): ScanJob => ({ title, url: "https://job-boards.greenhouse.io/acme/jobs/1", location, postedAt });

test("onboarding's mapping: countries under always_allow and allow, cities under allow, no places → no filter", () => {
  const wb: Workbook = { "scan-filters": { countries: "New Zealand\nAustralia", cities: "London", block: "", maxAgeDays: "30" } };
  assert.deepEqual(scanFilterConfig(wb).location_filter, { always_allow: ["New Zealand", "Australia"], allow: ["New Zealand", "Australia", "London"] });
  assert.equal(scanFilterConfig(wb).max_posting_age_days, 30);
  assert.equal(scanFilterConfig({ "scan-filters": { countries: "", cities: "", block: "", maxAgeDays: "" } }).location_filter, null);
});

test("Remote and Hybrid are not places: left out, and reported", () => {
  const c = scanFilterConfig({ "scan-filters": { countries: "Remote\nCanada", cities: "Hybrid", block: "", maxAgeDays: "" } });
  assert.deepEqual(c.location_filter, { always_allow: ["Canada"], allow: ["Canada"] });
  assert.deepEqual(c.notPlaces, ["Remote", "Hybrid"]);
});

test("never saved → Work rights countries and onboarding's 45 days; saved → the member's values", () => {
  const wb: Workbook = { "work-rights": { authorizedIn: "New Zealand\nAustralia" } };
  assert.equal(scanFilterValues(wb).defaults, true);
  assert.deepEqual(scanFilterConfig(wb), { location_filter: { always_allow: ["New Zealand", "Australia"], allow: ["New Zealand", "Australia"] }, max_posting_age_days: DEFAULT_MAX_AGE_DAYS, eligibility: true, notPlaces: [], defaults: true, salary_filter: null, workplace_filter: null, employment_type_filter: null, skip_tiers: [] });
  assert.equal(DEFAULT_MAX_AGE_DAYS, 45);
  assert.equal(scanFilterConfig({}).location_filter, null);
  assert.equal(scanFilterConfig({ "work-rights": { authorizedIn: "Germany" }, "scan-filters": { countries: "", cities: "", block: "", maxAgeDays: "0" } }).location_filter, null);
});

test("career-ops' location filter decides: a New Zealand member keeps NZ roles, drops Sydney and London", () => {
  const v = makeScanFilter(scanFilterConfig({ "work-rights": { authorizedIn: "New Zealand" }, "scan-filters": { countries: "New Zealand", cities: "Auckland", block: "", maxAgeDays: "45" } }), NOW);
  assert.equal(v(job("Auckland")), "pass");
  assert.equal(v(job("Wellington, New Zealand")), "pass");
  assert.equal(v(job("Sydney, Australia")), "location");
  assert.equal(v(job("London, UK")), "location");
  assert.equal(v(job("")), "pass", "no location → pass (don't penalize missing data)");
  assert.equal(v(job("Toronto", "Product Manager (Remote)")), "pass", "a Remote title rescues a role the allow list missed");
});

test("a US list reads City, ST as the US and an ISO code as its country", () => {
  const v = makeScanFilter(scanFilterConfig({ "scan-filters": { countries: "United States\nUSA", cities: "", block: "", maxAgeDays: "0" } }), NOW);
  assert.equal(v(job("Austin, TX")), "pass");
  assert.equal(v(job("Bengaluru, Karnataka, IN")), "location");
});

test("always_allow beats block; block drops what names only blocked places", () => {
  const v = makeScanFilter(scanFilterConfig({ "scan-filters": { countries: "Germany", cities: "", block: "India", maxAgeDays: "0" } }), NOW);
  assert.equal(v(job("Berlin, Germany or Bengaluru, India")), "pass");
  assert.equal(v(job("Bengaluru, India")), "location");
});

test("posting age: older than the limit is hidden, an undated posting is kept, 0 turns it off", () => {
  const v = makeScanFilter(scanFilterConfig({}), NOW);
  assert.equal(v(job("Anywhere", "PM", "2026-11-01")), "pass");
  assert.equal(v(job("Anywhere", "PM", "2026-09-01")), "age");
  assert.equal(v(job("Anywhere", "PM", null)), "pass");
  const off = makeScanFilter(scanFilterConfig({ "scan-filters": { countries: "", cities: "", block: "", maxAgeDays: "0" } }), NOW);
  assert.equal(off(job("Anywhere", "PM", "2020-01-01")), "pass");
});
