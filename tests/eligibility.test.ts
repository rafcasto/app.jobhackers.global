import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCountryEligibilityFilter, countryEligibilityText, makeEligibilityJudge } from "../lib/discover/eligibility";
import { makeScanFilter, scanFilterConfig } from "../lib/discover/scanFilters";
import { eligibilityCountries } from "../lib/discover/scanInput";
import { toBoardJob } from "../lib/discover/boardJob";

const US_ONLY = "Remote. Must be located in the United States. We build tools.";

test("eligibility: upstream's filter semantics (scan.mjs buildCountryEligibilityFilter)", () => {
  const cfg = { exclusionary: ["must be located in the united states"], inclusive: ["north america"] };
  assert.equal(buildCountryEligibilityFilter(null, "Spain")(US_ONLY), true);
  assert.equal(buildCountryEligibilityFilter(cfg, "United States")(US_ONLY), true);
  assert.equal(buildCountryEligibilityFilter(cfg, "Spain")(""), true);
  assert.equal(buildCountryEligibilityFilter(cfg, "Spain")("Remote, anywhere."), true);
  assert.equal(buildCountryEligibilityFilter(cfg, "Canada")(`${US_ONLY} Open across North America.`), true);
  assert.equal(buildCountryEligibilityFilter(cfg, "Canada")(`${US_ONLY} Canada team too.`), true);
  assert.equal(buildCountryEligibilityFilter(cfg, "Spain")(US_ONLY), false);
  assert.equal(countryEligibilityText({ description: "a", eligibilityText: " " }), "a");
});

test("eligibility: the scan's judge — several countries, US spellings, nothing flagged without countries", () => {
  assert.equal(makeEligibilityJudge([])({ description: US_ONLY }), "");
  assert.equal(makeEligibilityJudge(["USA"])({ description: US_ONLY }), "");
  assert.equal(makeEligibilityJudge(["Spain", "US"])({ description: US_ONLY }), "");
  assert.equal(makeEligibilityJudge(["Spain"])({ description: US_ONLY }), "must be located in the united states");
  assert.equal(makeEligibilityJudge(["Spain"])({ eligibilityText: "Can be done remotely. US-based candidates only." }), "us-based candidates only");
  assert.equal(makeEligibilityJudge(["Spain"])({ description: "Thus only the best apply." }), "");
  const j = toBoardJob({ title: "Eng", url: "https://x.example/1", description: US_ONLY }, makeEligibilityJudge(["Spain"]));
  assert.equal(j?.restricted, "must be located in the united states");
  assert.equal("description" in (j ?? {}), false);
  assert.equal(toBoardJob({ title: "Eng", url: "https://x.example/1" })?.restricted, undefined);
});

test("eligibility: always on, judged against the countries in Targets › Location", () => {
  const job = { title: "Eng", url: "https://x.example/1", location: "", postedAt: null, restricted: "us-based candidates only" };
  const wb = { location: { city: "Madrid, Spain" } };
  assert.equal(makeScanFilter(scanFilterConfig(wb))(job), "eligibility");
  assert.deepEqual(eligibilityCountries(wb), ["Spain"]);
  // An old saved switch no longer turns it off.
  assert.equal(makeScanFilter(scanFilterConfig({ ...wb, "scan-filters": { eligibility: "off" } }))(job), "eligibility");
  assert.deepEqual(eligibilityCountries({ "work-rights": { authorizedIn: "Spain" } }), []);
});
