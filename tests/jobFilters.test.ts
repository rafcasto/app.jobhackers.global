import { test } from "node:test";
import assert from "node:assert/strict";
import { JOB_FILTERS_SECTION, SCAN_FILTERS_SECTION, hiddenLine, makeScanFilter, noneHidden, scanFilterConfig, type ScanJob } from "../lib/discover/scanFilters";
import { jobFields, toBoardJob } from "../lib/discover/boardJob";
import { seekListing } from "../lib/discover/seekSearches";
import { matchTitle } from "../lib/search/archetypes";

const job = (over: Partial<ScanJob> = {}): ScanJob => ({ title: "Data Analyst", url: "https://x.example/1", location: "", postedAt: null, ...over });
const verdictFor = (workbook: Record<string, Record<string, string>>) => makeScanFilter(scanFilterConfig(workbook));

test("salary: Compensation's minimum and currency are the default floor; a role with no pay passes", () => {
  const v = verdictFor({ salary: { floor: "160,000", currency: "NZD" } });
  assert.equal(v(job({ salary: { min: 120_000, max: 140_000, currency: "NZD" } })), "salary");
  assert.equal(v(job({ salary: { min: 150_000, max: 170_000, currency: "NZD" } })), "pass");
  assert.equal(v(job()), "pass");
  const cfg = scanFilterConfig({ salary: { floor: "160k", currency: "NZD" } }).salary_filter;
  assert.deepEqual(cfg, { min: 160_000, currency: "NZD", fromCompensation: true });
});

test("salary: a minimum set here wins, and 0 turns the filter off", () => {
  const v = verdictFor({ salary: { floor: "160,000", currency: "NZD" }, [JOB_FILTERS_SECTION]: { salaryMin: "100000" } });
  assert.equal(v(job({ salary: { min: 110_000, max: 130_000, currency: "NZD" } })), "pass");
  assert.equal(scanFilterConfig({ salary: { floor: "160,000" }, [JOB_FILTERS_SECTION]: { salaryMin: "0" } }).salary_filter, null);
  assert.equal(scanFilterConfig({}).salary_filter, null);
});

test("workplace and job type: only roles that say otherwise are hidden", () => {
  const v = verdictFor({ [JOB_FILTERS_SECTION]: { workplace: "Remote\nOn site", employment: "Full time" } });
  assert.equal(v(job({ workplaceType: "hybrid" })), "workplace");
  assert.equal(v(job({ workplaceType: "onsite" })), "pass");
  assert.equal(v(job({ workplaceType: "remote", employmentType: "contract" })), "employment");
  assert.equal(v(job({ employmentType: "full_time" })), "pass");
  assert.equal(v(job()), "pass");
  assert.deepEqual(scanFilterConfig({ [JOB_FILTERS_SECTION]: { workplace: "nonsense" } }).workplace_filter, null);
});

test("block_hard drops a place even when a country it names is always allowed", () => {
  const v = verdictFor({ [SCAN_FILTERS_SECTION]: { countries: "New Zealand", cities: "", block: "", blockHard: "Auckland", maxAgeDays: "0" } });
  assert.equal(v(job({ location: "Auckland, New Zealand" })), "location");
  assert.equal(v(job({ location: "Wellington, New Zealand" })), "pass");
});

test("hidden counts read as one line", () => {
  assert.equal(hiddenLine({ ...noneHidden(), location: 3, salary: 2 }), "3 elsewhere, 2 below your pay floor");
  assert.equal(hiddenLine(noneHidden()), "");
});

test("career-ops' word: and stem: prefixes are accepted; matching is already word by word", () => {
  assert.equal(matchTitle("Senior Engineer", ["word:Engineer"], []).matches, true);
  assert.equal(matchTitle("Operations Intern", [], ["word:Intern"]).matches, false);
  assert.equal(matchTitle("Internal Tools Engineer", [], ["Intern"]).matches, true);
});

test("a provider's salary, workplace and employment type ride on the job; malformed ones don't", () => {
  const j = toBoardJob({ title: "PM", url: "https://x.example/2", salary: { min: 100, max: "lots", currency: "nzd" }, workplaceType: "remote", employmentType: "full_time" })!;
  assert.deepEqual(jobFields(j), { salary: { min: 100, currency: "NZD" }, workplaceType: "remote", employmentType: "full_time" });
  assert.deepEqual(jobFields({ salary: { min: -1 } }), {});
});

test("SEEK: annual pay in the site's currency, its work arrangement and work type become the job's fields", () => {
  const html = `<script>window.SEEK_REDUX_DATA = ${JSON.stringify({ results: { jobs: [
    { id: 1, title: "PM", advertiser: { description: "A" }, salaryLabel: "$130,000 – $150,000 per year", workTypes: ["Full time"], workArrangements: { data: [{ label: { text: "Hybrid" } }] } },
    { id: 2, title: "Ops", advertiser: { description: "B" }, salaryLabel: "$40 – $45 per hour", workTypes: ["Contract/Temp"] },
  ] } })};</script>`;
  const [a, b] = seekListing("https://au.seek.com/pm-jobs", html)!.jobs;
  assert.deepEqual(jobFields(a), { salary: { min: 130_000, max: 150_000, currency: "AUD" }, workplaceType: "hybrid", employmentType: "full_time" });
  assert.equal(b.salary, undefined);
  assert.equal(b.employmentType, "temporary"); // upstream reads "Contract/Temp" as temporary
});
