import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_MAX_AGE_DAYS, makeScanFilter, scanFilterConfig, scanFilterValues, targetDefaults, tiersBelow, type ScanJob } from "../lib/discover/scanFilters";
import type { Workbook } from "../lib/pipeline/types";

const NOW = Date.parse("2026-12-07T00:00:00Z");
const job = (location: string, title = "Product Manager", postedAt: string | null = "2026-12-01"): ScanJob => ({ title, url: "https://job-boards.greenhouse.io/acme/jobs/1", location, postedAt });

test("Targets › Location is the only source of places: each line's country under always_allow and allow, its city under allow", () => {
  const wb: Workbook = { location: { city: "Auckland, New Zealand\nSydney, Australia" }, "scan-filters": { maxAgeDays: "30" } };
  assert.deepEqual(scanFilterConfig(wb).location_filter, { always_allow: ["New Zealand", "Australia"], allow: ["New Zealand", "Australia", "Auckland", "Sydney"] });
  assert.equal(scanFilterConfig(wb).max_posting_age_days, 30);
  assert.equal(scanFilterConfig({}).location_filter, null);
  // A one-part line could be a country or a city: it goes in both lists, once.
  assert.deepEqual(scanFilterConfig({ location: { city: "Germany" } }).location_filter, { always_allow: ["Germany"], allow: ["Germany"] });
  // Narrative's Candidate location stands in for an empty Targets location.
  assert.deepEqual(scanFilterConfig({ contact: { location: "Madrid, Spain" } }).location_filter?.allow, ["Spain", "Madrid"]);
});

test("Remote and Hybrid are not places", () => {
  assert.deepEqual(scanFilterConfig({ location: { city: "Remote\nToronto, Canada\nHybrid" } }).location_filter, { always_allow: ["Canada"], allow: ["Canada", "Toronto"] });
  assert.equal(scanFilterConfig({ location: { city: "Remote" } }).location_filter, null);
});

test("nothing else sets places: Authorized in and old Location filter saves are ignored", () => {
  const wb: Workbook = { "work-rights": { authorizedIn: "Germany" }, "scan-filters": { countries: "Canada", cities: "Toronto", block: "India", blockHard: "Auckland", maxAgeDays: "" } };
  assert.equal(scanFilterConfig(wb).location_filter, null);
  assert.deepEqual(scanFilterConfig({ ...wb, location: { city: "Auckland, New Zealand" } }).location_filter, { always_allow: ["New Zealand"], allow: ["New Zealand", "Auckland"] });
});

test("never saved → onboarding's 45 days; saved → the member's age", () => {
  assert.equal(scanFilterValues({}).defaults, true);
  assert.deepEqual(scanFilterConfig({}), { location_filter: null, max_posting_age_days: DEFAULT_MAX_AGE_DAYS, defaults: true, salary_filter: null, workplace_filter: null, employment_type_filter: null, skip_tiers: [], fromTargets: { skip_tiers: false } });
  assert.equal(DEFAULT_MAX_AGE_DAYS, 45);
  assert.deepEqual(scanFilterValues({ "scan-filters": { maxAgeDays: "14", countries: "Canada" } }).saved, { maxAgeDays: "14" });
});

test("career-ops' location filter decides: a New Zealand member keeps NZ roles, drops Sydney and London", () => {
  const v = makeScanFilter(scanFilterConfig({ location: { city: "Auckland, New Zealand" }, "scan-filters": { maxAgeDays: "45" } }), NOW);
  assert.equal(v(job("Auckland")), "pass");
  assert.equal(v(job("Wellington, New Zealand")), "pass");
  assert.equal(v(job("Sydney, Australia")), "location");
  assert.equal(v(job("London, UK")), "location");
  assert.equal(v(job("")), "pass", "no location → pass (don't penalize missing data)");
  assert.equal(v(job("Toronto", "Product Manager (Remote)")), "pass", "a Remote title rescues a role the allow list missed");
});

test("a US location reads City, ST as the US and an ISO code as its country", () => {
  const v = makeScanFilter(scanFilterConfig({ location: { city: "Austin, United States" }, "scan-filters": { maxAgeDays: "0" } }), NOW);
  assert.equal(v(job("Denver, CO")), "pass");
  assert.equal(v(job("Bengaluru, Karnataka, IN")), "location");
});

test("posting age: older than the limit is hidden, an undated posting is kept, 0 turns it off", () => {
  const v = makeScanFilter(scanFilterConfig({}), NOW);
  assert.equal(v(job("Anywhere", "PM", "2026-11-01")), "pass");
  assert.equal(v(job("Anywhere", "PM", "2026-09-01")), "age");
  assert.equal(v(job("Anywhere", "PM", null)), "pass");
  const off = makeScanFilter(scanFilterConfig({ "scan-filters": { maxAgeDays: "0" } }), NOW);
  assert.equal(off(job("Anywhere", "PM", "2020-01-01")), "pass");
});

test("skip levels follow Targets live; what the member writes wins; None skips nothing", () => {
  const wb: Workbook = { seniority: { seniority: "Head of" } };
  assert.deepEqual(scanFilterConfig(wb).skip_tiers, ["intern", "entry"]);
  assert.deepEqual(scanFilterConfig(wb).fromTargets, { skip_tiers: true });
  assert.deepEqual(scanFilterConfig({ ...wb, "job-filters": { skipTiers: "None" } }).skip_tiers, []);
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
  const d = targetDefaults({ location: { city: "Wellington, NZ" }, seniority: { seniority: "Senior" }, salary: { floor: "160,000", currency: "NZD" } });
  assert.equal(d["scan-filters"], undefined);
  assert.equal(d["job-filters"].skipTiers.value, "Intern\nEntry");
  assert.equal(d["job-filters"].salaryMin.value, "160,000 NZD");
});
