import { test } from "node:test";
import assert from "node:assert/strict";
import { candidateId, companyRoleKey, goesToInbox, newRoles, urlKey, type ScanRole } from "../lib/discover/candidates";
import type { Triage } from "../lib/pipeline/types";

const role = (url: string, company: string, title: string): ScanRole => ({ url, company, role: title, location: "", postedAt: null, source: "Greenhouse" });
const pass = (score: number | null, extra: Partial<Triage> = {}): Triage => ({ verdict: "PASS", score, reason: "", line: "", at: "", ...extra });

test("the inbox gate is 3.5: at or above goes, below stays; a priority company always goes", () => {
  assert.equal(goesToInbox(pass(3.5)), true);
  assert.equal(goesToInbox(pass(4.2)), true);
  assert.equal(goesToInbox(pass(3.4)), false);
  assert.equal(goesToInbox(pass(0)), false);
  assert.equal(goesToInbox(pass(null)), false);
  assert.equal(goesToInbox(pass(2.1, { override: "priority" })), true);
  assert.equal(goesToInbox(null), false);
});

test("company+role is career-ops' identity: legal suffixes, location and gender tags don't make a new role", () => {
  const k = companyRoleKey("Acme Inc.", "Senior Engineer");
  assert.equal(k, "acme::senior engineer");
  for (const [c, r] of [["acme", "Senior Engineer (Remote)"], ["Acme GmbH", "Senior Engineer - Berlin"], ["ACME Pty Ltd", "Senior Engineer (m/w/d)"], ["Acme", "Senior Engineer | London"]]) assert.equal(companyRoleKey(c, r), k, `${c} / ${r}`);
  assert.notEqual(companyRoleKey("Acme", "Staff Engineer"), k);
  assert.equal(companyRoleKey("", "Senior Engineer"), null, "no employer → URL dedup only, as upstream");
});

test("new roles: the exact URL, then company+role, against what is known and within the scan itself", () => {
  const roles = [
    role("https://boards.greenhouse.io/acme/jobs/1", "Acme", "Product Manager"),
    role("https://boards.greenhouse.io/acme/jobs/1/", "Acme", "Product Manager"),          // same URL, trailing slash
    role("https://jobs.lever.co/acme/2", "Acme Inc", "Product Manager (Remote)"),           // same company+role
    role("https://jobs.lever.co/acme/3", "Acme", "Designer"),                               // known by URL
    role("https://jobs.lever.co/beta/4", "Beta", "Product Manager"),                        // new
  ];
  const { fresh, duplicate } = newRoles(roles, { urls: ["https://jobs.lever.co/acme/3"], companyRoles: [] });
  assert.deepEqual(fresh.map((r) => r.url), ["https://boards.greenhouse.io/acme/jobs/1", "https://jobs.lever.co/beta/4"]);
  assert.equal(duplicate, 3);
  assert.equal(newRoles([role("https://x.io/9", "Beta", "Product Manager")], { urls: [], companyRoles: [companyRoleKey("Beta", "Product Manager")!] }).fresh.length, 0);
});

test("a candidate id is stable for one URL and Firestore-safe", () => {
  assert.equal(candidateId("https://Jobs.Lever.co/acme/2/"), candidateId("https://jobs.lever.co/acme/2"));
  assert.notEqual(candidateId("https://jobs.lever.co/acme/2"), candidateId("https://jobs.lever.co/acme/3"));
  assert.match(candidateId("https://jobs.lever.co/acme/2"), /^[a-z0-9]+$/);
  assert.equal(urlKey("https://a.io/x#apply"), "https://a.io/x");
});
