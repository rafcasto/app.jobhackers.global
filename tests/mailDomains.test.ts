import { test } from "node:test";
import assert from "node:assert/strict";
import { companyDomains, isFreemail, registrableDomain } from "../lib/mail/domains";
import { presetFor } from "../lib/mail/presets";
import type { Application, Contact } from "../lib/pipeline/types";

const app = (id: string, over: Partial<Application> = {}): Application => ({ id, company: "Acme", role: "PM", state: "applied", stateAt: "2026-11-01", discoveredAt: "2026-10-30", ...over });
const contact = (id: string, over: Partial<Contact> = {}): Contact => ({ id, name: "Jane", company: "Acme", type: "recruiter", ...over });

test("registrableDomain", () => {
  assert.equal(registrableDomain("careers.acme.com"), "acme.com");
  assert.equal(registrableDomain("www.acme.co.uk"), "acme.co.uk");
  assert.equal(registrableDomain("jobs.eu.acme.com.au"), "acme.com.au");
  assert.equal(registrableDomain("acme.io"), "acme.io");
});

test("companyDomains: from contacts and company-hosted postings; never freemail, ATS or closed applications", () => {
  const apps = [
    app("a1", { url: "https://careers.acme.com/jobs/1" }),
    app("a2", { company: "Beta", url: "https://boards.greenhouse.io/beta/jobs/2" }),
    app("a3", { company: "Gone", url: "https://gone.com/jobs", state: "rejected" }),
    app("a4", { company: "Delta" }),
  ];
  const contacts = [
    contact("c1", { email: "jane@mail.delta.io", company: "Delta", applicationId: "a4" }),
    contact("c2", { email: "bob@gmail.com", company: "Beta", applicationId: "a2" }),
    contact("c3", { email: "x@gone.com", company: "Gone", applicationId: "a3" }),
  ];
  const got = companyDomains(contacts, apps).sort((a, b) => a.domain.localeCompare(b.domain));
  assert.deepEqual(got, [
    { domain: "acme.com", company: "Acme", applicationId: "a1" },
    { domain: "delta.io", company: "Delta", applicationId: "a4" },
  ]);
  assert.ok(isFreemail("Gmail.com"));
});

test("presetFor guesses the provider from the address", () => {
  assert.equal(presetFor("a@yahoo.com").id, "yahoo");
  assert.equal(presetFor("a@me.com").id, "icloud");
  assert.equal(presetFor("a@mycompany.dev").id, "custom");
});
