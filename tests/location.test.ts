import { test } from "node:test";
import assert from "node:assert/strict";
import { candidateLocation, cvLocation, homeLocation, locationFillFromCv, targetLocations } from "../lib/compass/location";
import { scanFilterConfig } from "../lib/discover/scanFilters";
import { trueNorthBlanks } from "../lib/compass/sections";

test("Targets › Location is a list, home first; one saved line is a list of one", () => {
  assert.deepEqual(targetLocations({ location: { city: "Auckland, New Zealand\nSydney, Australia\n" } }), ["Auckland, New Zealand", "Sydney, Australia"]);
  assert.deepEqual(targetLocations({ location: { city: "Auckland" } }), ["Auckland"]);
  assert.equal(trueNorthBlanks({ location: { city: "Auckland\nSydney" } }).location, "Auckland or Sydney");
});

test("written once: each location field falls back on the other", () => {
  assert.deepEqual(targetLocations({ contact: { location: "Madrid, Spain" } }), ["Madrid, Spain"]);
  assert.equal(candidateLocation({ location: { city: "Auckland\nSydney" } }), "Auckland");
  assert.equal(candidateLocation({ contact: { location: "Hamilton" }, location: { city: "Auckland" } }), "Hamilton");
  assert.equal(homeLocation({ contact: { location: "Hamilton" }, location: { city: "Auckland\nSydney" } }), "Auckland");
  assert.equal(homeLocation({}), null);
});

test("every Targets location's city feeds the scan's cities", () => {
  const c = scanFilterConfig({ "work-rights": { authorizedIn: "New Zealand\nAustralia" }, location: { city: "Auckland, New Zealand\nSydney, Australia\nRemote" } });
  assert.deepEqual(c.location_filter?.allow, ["New Zealand", "Australia", "Auckland", "Sydney"]);
});

test("a CV's location: the seed, else the header line; Remote is not a place", () => {
  assert.equal(cvLocation({ location: "Wellington, New Zealand" }), "Wellington, New Zealand");
  assert.equal(cvLocation({ location: "Remote" }, "# CV -- Ana\n**Location:** Lisbon, Portugal\n**Email:** a@b.c"), "Lisbon, Portugal");
  assert.equal(cvLocation(null, "# CV -- Ana\n**Email:** a@b.c"), "");
});

test("a CV fills only the empty location fields", () => {
  assert.deepEqual(locationFillFromCv({}, "Auckland"), { contact: { location: "Auckland" }, location: { city: "Auckland" } });
  assert.deepEqual(locationFillFromCv({ contact: { location: "Hamilton" } }, "Auckland"), { location: { city: "Auckland" } });
  assert.deepEqual(locationFillFromCv({ contact: { location: "Hamilton" }, location: { city: "Sydney" } }, "Auckland"), {});
  assert.deepEqual(locationFillFromCv({}, ""), {});
});

test("years of experience from cv.md: first start to last end in the experience section, Present is now", async () => {
  const { cvYears } = await import("../lib/compass/cvYears");
  const now = new Date("2026-12-17");
  const cv = "# CV -- Ana\n## Work Experience\n### Acme -- Auckland\n**Lead Engineer**\n2019-Present\n- Grew revenue 2008→2010\n### Beta -- Sydney\n**Engineer**\nMar 2012 – Jun 2019\n## Education\n- BSc, Uni (2005)";
  assert.deepEqual(cvYears(cv, now), { years: 14, since: 2012 });
  assert.equal(cvYears("# CV\n## Skills\n- 2020", now), null);
  assert.equal(cvYears(undefined, now), null);
  const { descriptionFilterConfig } = await import("../lib/discover/descriptionFilters");
  const c = descriptionFilterConfig({ "master-cv": { cv } });
  assert.equal(c.experience_filter?.action, "label");
  assert.equal(c.yearsFromCv, true);
  assert.equal(descriptionFilterConfig({ "master-cv": { cv }, "description-filters": { years: "6" } }).experience_filter?.years, 6);
});
