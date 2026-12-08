import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRegisterIndex, lookupSponsor, parseRegister, pickRegisterCsvUrl } from "../lib/discover/careerops/sponsor-check.mjs";

// upstream's REGISTER_FIXTURE (sponsor-check.mjs self-test), abridged.
const FIXTURE = ["Organisation Name,Town/City,County,Type & Rating,Route", " Wayve Technologies Ltd,London,,Worker (A rating),Skilled Worker", " Wayve Technologies Ltd,London,,Worker (A rating),Global Business Mobility: Senior or Specialist Worker", 'Northwind Robotics Limited,"Colchester, ",Essex,Worker (A rating),Skilled Worker', "Northwind Robotics Holdings Ltd,Ipswich,Suffolk,Worker (B rating),Skilled Worker", "Globex Creative Ltd,Manchester,,Temporary Worker (A rating),Creative Worker", ""].join("\n");

test("sponsor-check.mjs: licensed (with the route), ambiguous rather than a guess, not-found = unconfirmed", () => {
  const idx = buildRegisterIndex((parseRegister(FIXTURE) as { organisations: object[] }).organisations);
  const wayve = lookupSponsor(idx, "Wayve") as { verdict: string; skilledWorker: boolean; organisations: { name: string; routes: string[] }[] };
  assert.deepEqual([wayve.verdict, wayve.skilledWorker, wayve.organisations[0].name], ["licensed", true, "Wayve Technologies Ltd"]);
  assert.equal(wayve.organisations[0].routes.length, 2, "both routes on one organisation");
  const nw = lookupSponsor(idx, "Northwind Robotics") as { verdict: string; organisations: unknown[] };
  assert.deepEqual([nw.verdict, nw.organisations.length], ["ambiguous", 2]);
  const globex = lookupSponsor(idx, "Globex Creative") as { verdict: string; skilledWorker: boolean; note: string };
  assert.deepEqual([globex.verdict, globex.skilledWorker], ["licensed", false]);
  assert.match(globex.note, /NOT for the Skilled Worker route/);
  const none = lookupSponsor(idx, "Initech") as { verdict: string; note: string };
  assert.equal(none.verdict, "not-found");
  assert.match(none.note, /UNCONFIRMED|unconfirmed/i);
  const src = pickRegisterCsvUrl({ details: { attachments: [{ url: "https://assets.publishing.service.gov.uk/media/x/2026-12-05_-_Worker_and_Temporary_Worker.csv", content_type: "text/csv", filename: "2026-12-05_-_Worker_and_Temporary_Worker.csv" }] }, public_updated_at: "2026-12-05T10:00:00Z" }) as { url: string };
  assert.match(src.url, /Worker_and_Temporary_Worker\.csv$/);
});
