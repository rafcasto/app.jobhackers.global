import { test } from "node:test";
import assert from "node:assert/strict";
import { DESCRIPTION_FILTERS_SECTION, descriptionFilterConfig, makeDescriptionFilter } from "../lib/discover/descriptionFilters";
import { JOB_FILTERS_SECTION, makeScanFilter, scanFilterConfig, type ScanJob } from "../lib/discover/scanFilters";

const gateFor = (v: Record<string, string>) => makeDescriptionFilter(descriptionFilterConfig({ [DESCRIPTION_FILTERS_SECTION]: v }));
const ad = (body: string) => `Data Analyst — Acme\nLocation: Auckland\n\n${body}`;

test("never saved: every description filter is off and nothing is labelled", () => {
  assert.deepEqual(descriptionFilterConfig({}), { content_filter: null, visa_filter: null, experience_filter: null });
  assert.deepEqual(makeDescriptionFilter(descriptionFilterConfig({}))(ad("We are unable to sponsor visas. 10+ years of experience required.")), { verdict: "pass" });
});

test("content_filter: a negative hides, a positive list must be met; word: matches whole words only", () => {
  const g = gateFor({ contentPositive: "SQL\nPython", contentNegative: "word:php" });
  assert.equal(g(ad("You'll write SQL every day.")).verdict, "pass");
  assert.equal(g(ad("Our stack is PHP and SQL.")).verdict, "content");
  assert.equal(g(ad("You'll build dashboards in Excel.")).verdict, "content");
  assert.equal(gateFor({ contentNegative: "word:php" })(ad("We use phpunit-free tooling.")).verdict, "pass");
});

test("visa_filter: refusals hidden when that switch is off; only offers kept when the stricter one is", () => {
  const refusals = gateFor({ visaRefusals: "off" });
  assert.equal(refusals(ad("Unfortunately we are unable to sponsor visas for this role.")).verdict, "visa");
  assert.equal(refusals(ad("Great team, great coffee.")).verdict, "pass");
  const strict = gateFor({ visaUnstated: "off" });
  assert.equal(strict(ad("Great team, great coffee.")).verdict, "visa");
  assert.equal(strict(ad("Visa sponsorship is available for the right candidate.")).verdict, "pass");
});

test("experience_filter: labels by default, hides above band only when asked; unclear bars are kept", () => {
  const label = gateFor({ years: "3" });
  assert.deepEqual(label(ad("Requirements:\n- 5+ years of experience in analytics")), { verdict: "pass", years: "yrs: 5+ above band" });
  assert.deepEqual(label(ad("Requirements:\n- 3-5 years of experience in analytics")), { verdict: "pass", years: "yrs: 3-5" });
  const drop = gateFor({ years: "3", aboveBand: "off" });
  assert.equal(drop(ad("Requirements:\n- 5+ years of experience in analytics")).verdict, "years");
  assert.equal(drop(ad("Requirements:\n- 4+ years of experience in analytics")).verdict, "pass", "stretch_years defaults to 1");
  assert.equal(gateFor({ years: "3", stretchYears: "0", aboveBand: "off" })(ad("Requirements:\n- 4+ years of experience in analytics")).verdict, "years");
  assert.equal(drop(ad("Great team.")).verdict, "pass");
  assert.equal(descriptionFilterConfig({ [DESCRIPTION_FILTERS_SECTION]: { years: "lots" } }).experience_filter, null);
});

test("skip_tiers: read from the title; members' words map to upstream's tiers", () => {
  const cfg = scanFilterConfig({ [JOB_FILTERS_SECTION]: { skipTiers: "Intern\nJunior\nnonsense" } });
  assert.deepEqual(cfg.skip_tiers, ["intern", "entry"]);
  const v = makeScanFilter(cfg);
  const job = (title: string): ScanJob => ({ title, url: "https://x.example/1", location: "", postedAt: null });
  assert.equal(v(job("Data Analyst Intern")), "level");
  assert.equal(v(job("Junior Data Analyst")), "level");
  assert.equal(v(job("Senior Data Analyst")), "pass");
  assert.equal(v(job("Data Analyst")), "pass");
});
