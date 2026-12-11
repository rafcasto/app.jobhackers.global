import { test } from "node:test";
import assert from "node:assert/strict";
import { JOB_BOARD_CATALOG, JOB_BOARDS_MAX } from "../lib/discover/jobBoards";
import { LOCAL_BOARD_NAMES, placeBoards, placeLine, placesOf } from "../lib/discover/localBoards";

test("local boards: every suggested name is a catalog board", () => {
  const names = new Set(JOB_BOARD_CATALOG.map((b) => b.name.toLowerCase()));
  for (const n of LOCAL_BOARD_NAMES) assert.ok(names.has(n.toLowerCase()), n);
});

test("local boards: places match as whole words, minus boards already read, capped to the scan's room", () => {
  assert.deepEqual(placeBoards(["Poland"], []), ["SolidJobs IT", "JustJoin.it", "NoFluffJobs", "Bulldogjob"]);
  assert.deepEqual(placeBoards(["Warsaw"], ["solidjobs it"]), ["JustJoin.it", "NoFluffJobs", "Bulldogjob"]);
  assert.deepEqual(placeBoards(["California"], []), []); // "cali" is Colombia's Cali, not a prefix
  assert.deepEqual(placeBoards(["Seattle"], []), []);
  assert.deepEqual(placeBoards(["Medellín, Colombia"], []), ["Computrabajo Colombia", "Magneto365 Tecnologia", "Get on Board"]);
  assert.equal(placeBoards(["Poland"], Array.from({ length: JOB_BOARDS_MAX - 1 }, (_, i) => `b${i}`)).length, 1);
  assert.deepEqual(placeBoards(["Atlantis"], []), []);
});

test("local boards: the hunt's location line and the filter's places", () => {
  assert.equal(placeLine([]), "");
  assert.match(placeLine(["Spain", "Madrid"]), /^Location: Spain, Madrid\..*Skip roles restricted to the US/);
  assert.deepEqual(placesOf({ location_filter: { always_allow: ["Spain"], allow: ["Spain", "Madrid"] }, max_posting_age_days: 45, eligibility: true, notPlaces: [], defaults: false, salary_filter: null, workplace_filter: null, employment_type_filter: null, skip_tiers: [] }), ["Spain", "Madrid"]);
  assert.deepEqual(placesOf({ location_filter: null, max_posting_age_days: 45, eligibility: true, notPlaces: [], defaults: true, salary_filter: null, workplace_filter: null, employment_type_filter: null, skip_tiers: [] }), []);
});
