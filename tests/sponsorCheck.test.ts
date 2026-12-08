import { test } from "node:test";
import assert from "node:assert/strict";
import { UNCONFIRMED_FOOTER, annotateCompanies, buildRegisterIndex, lookupSponsor, parseRegister, pickRegisterCsvUrl } from "../lib/discover/careerops/sponsor-check.mjs";
import { trackerCompanies } from "../lib/pipeline/sponsorTracker";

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

test("sponsor-check.mjs --tracker: one entry per employer (normalizeCompany), annotateCompanies' totals", () => {
  const apps = [
    { id: "a", company: "Wayve", role: "ML Engineer", state: "applied", score: 4.2 },
    { id: "b", company: "wayve ", role: "Research Engineer", state: "evaluated", score: null },
    { id: "c", company: "Globex Creative", role: "Producer", state: "evaluated", score: 3.1 },
    { id: "d", company: "Initech", role: "Analyst", state: "evaluated", score: 3 },
    { id: "e", company: "Northwind Robotics", role: "PM", state: "applied", score: 3.9 },
    { id: "f", company: "  ", role: "No company", state: "evaluated", score: null },
  ] as Parameters<typeof trackerCompanies>[0];
  const employers = trackerCompanies(apps);
  assert.deepEqual(employers.map((e) => [e.company, e.rows.length]), [["Wayve", 2], ["Globex Creative", 1], ["Initech", 1], ["Northwind Robotics", 1]]);
  const idx = buildRegisterIndex((parseRegister(FIXTURE) as { organisations: object[] }).organisations);
  const { employers: out, totals } = annotateCompanies(idx, employers.map((e) => ({ company: e.company, rows: [] }))) as { employers: { query: string; verdict: string }[]; totals: Record<string, unknown> };
  assert.deepEqual(out.map((e) => [e.query, e.verdict]), [["Wayve", "licensed"], ["Globex Creative", "licensed"], ["Initech", "not-found"], ["Northwind Robotics", "ambiguous"]]);
  assert.deepEqual([totals.employers, totals.licensed, totals.licensedSkilledWorker, totals.licensedOtherRouteOnly, totals.ambiguous, totals.notFound, totals.resolvedRate], [4, 2, 1, 1, 1, 1, 0.5]);
  assert.match(UNCONFIRMED_FOOTER as string, /NEVER AS "DOES NOT SPONSOR"/);
});
