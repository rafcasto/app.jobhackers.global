import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_MAX_AGE_DAYS, makeScanFilter, scanFilterConfig, scanFilterValues, targetDefaults, tiersBelow, type ScanJob } from "../lib/discover/scanFilters";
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
  assert.deepEqual(scanFilterConfig(wb), { location_filter: { always_allow: ["New Zealand", "Australia"], allow: ["New Zealand", "Australia"] }, max_posting_age_days: DEFAULT_MAX_AGE_DAYS, eligibility: true, notPlaces: [], defaults: true, salary_filter: null, workplace_filter: null, employment_type_filter: null, skip_tiers: [], fromTargets: { countries: true, cities: false, skip_tiers: false } });
  assert.equal(DEFAULT_MAX_AGE_DAYS, 45);
  assert.equal(scanFilterConfig({}).location_filter, null);
  // Saved but empty still follows Targets — the Authorized in list is never frozen into a copy.
  assert.deepEqual(scanFilterConfig({ "work-rights": { authorizedIn: "Germany" }, "scan-filters": { countries: "", cities: "", block: "", maxAgeDays: "0" } }).location_filter, { always_allow: ["Germany"], allow: ["Germany"] });
  // "Anywhere" turns the place limit off, and isn't reported as a non-place.
  const any = scanFilterConfig({ "work-rights": { authorizedIn: "Germany" }, location: { city: "Berlin" }, "scan-filters": { countries: "Anywhere", cities: "", block: "", maxAgeDays: "0" } });
  assert.equal(any.location_filter, null);
  assert.deepEqual(any.notPlaces, []);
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

test("empty fields follow Targets live: countries, the city (only with countries), the levels below yours", () => {
  const wb: Workbook = { "work-rights": { authorizedIn: "New Zealand" }, location: { city: "Auckland, New Zealand" }, seniority: { seniority: "Head of" }, "scan-filters": { countries: "", cities: "", block: "", maxAgeDays: "" } };
  const c = scanFilterConfig(wb);
  assert.deepEqual(c.location_filter, { always_allow: ["New Zealand"], allow: ["New Zealand", "Auckland"] });
  assert.deepEqual(c.skip_tiers, ["intern", "entry"]);
  assert.deepEqual(c.fromTargets, { countries: true, cities: true, skip_tiers: true });
  // Edit Targets and the filter follows — nothing to retype.
  assert.deepEqual(scanFilterConfig({ ...wb, "work-rights": { authorizedIn: "Australia" } }).location_filter?.always_allow, ["Australia"]);
  // A city alone never narrows a search that had no place limit.
  assert.equal(scanFilterConfig({ location: { city: "Auckland" } }).location_filter, null);
  // Narrative's Candidate location stands in for an empty Targets city.
  assert.deepEqual(scanFilterConfig({ "work-rights": { authorizedIn: "Spain" }, contact: { location: "Madrid, Spain" } }).location_filter?.allow, ["Spain", "Madrid"]);
});

test("what the member writes wins; None skips nothing", () => {
  const wb: Workbook = { "work-rights": { authorizedIn: "New Zealand" }, location: { city: "Auckland" }, seniority: { seniority: "Senior" }, "scan-filters": { countries: "Canada", cities: "Toronto", block: "", maxAgeDays: "" }, "job-filters": { skipTiers: "None" } };
  const c = scanFilterConfig(wb);
  assert.deepEqual(c.location_filter, { always_allow: ["Canada"], allow: ["Canada", "Toronto"] });
  assert.deepEqual(c.skip_tiers, []);
  assert.deepEqual(c.fromTargets, { countries: false, cities: false, skip_tiers: false });
  assert.deepEqual(scanFilterConfig({ ...wb, "job-filters": { skipTiers: "Intern" } }).skip_tiers, ["intern"]);
});

test("levels below: never mid, nothing on a level with no level word", () => {
  assert.deepEqual(tiersBelow("Head of"), ["intern", "entry"]);
  assert.deepEqual(tiersBelow("Lead"), ["intern", "entry"]);
  assert.deepEqual(tiersBelow("Mid-level"), ["intern"]);
  assert.deepEqual(tiersBelow("Manager"), []);
  assert.deepEqual(tiersBelow("Junior"), []);
  assert.deepEqual(tiersBelow(""), []);
});

test("targetDefaults names what an empty field uses and where it comes from", () => {
  const d = targetDefaults({ "work-rights": { authorizedIn: "New Zealand\nRemote" }, location: { city: "Wellington, NZ" }, seniority: { seniority: "Senior" }, salary: { floor: "160,000", currency: "NZD" } });
  assert.deepEqual(d["scan-filters"].countries, { value: "New Zealand", from: "Targets › Visa status › Authorized in" });
  assert.equal(d["scan-filters"].cities.value, "Wellington");
  assert.equal(d["job-filters"].skipTiers.value, "Intern\nEntry");
  assert.equal(d["job-filters"].salaryMin.value, "160,000 NZD");
});
