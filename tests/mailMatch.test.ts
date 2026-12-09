import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMatcher, companyKeys, type MatchApp, type ScanMeta } from "../lib/mail/match";

const day = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const apps: MatchApp[] = [
  { id: "acme", company: "Acme Robotics, Inc.", role: "Product Manager", since: day("2026-10-01"), domains: [] },
  { id: "beta", company: "Beta", role: "Data Engineer", since: day("2026-10-01"), domains: ["betahq.io"] },
];
const match = buildMatcher({
  me: "me@gmail.com",
  contacts: new Map([["jane@acme.com", { id: "c1", applicationId: "acme" }], ["no-reply@greenhouse.io", { id: "c9", applicationId: "acme" }]]),
  apps,
  suggestDomains: new Map([["delta.com", { company: "Delta" }]]),
});
const inbound = (over: Partial<ScanMeta>): ScanMeta => ({ direction: "in", from: "x@x.com", fromName: "", recipients: ["me@gmail.com"], subject: "", snippet: "", receivedAt: day("2026-11-15"), ...over });

test("companyKeys strips legal suffixes and punctuation", () => {
  assert.deepEqual(companyKeys("Acme Robotics, Inc."), { phrase: "acme robotics", slug: "acmerobotics" });
  assert.deepEqual(companyKeys("Société Générale S.A."), { phrase: "societe generale", slug: "societegenerale" });
  assert.deepEqual(companyKeys("Booking.com"), { phrase: "booking com", slug: "bookingcom" });
});

test("saved contacts match both ways", () => {
  assert.equal(match(inbound({ from: "jane@acme.com", subject: "hi" }))?.kind, "contact");
  assert.equal(match({ ...inbound({}), direction: "out", from: "me@gmail.com", recipients: ["jane@acme.com"] })?.kind, "contact");
});

test("an interview invite from a stranger at the company's domain is a company reply", () => {
  const h = match(inbound({ from: "tom@acmerobotics.com", fromName: "Tom Lee", subject: "Interview invitation – Product Manager" }));
  assert.deepEqual(h, { kind: "company", applicationId: "acme", counterpart: ["tom@acmerobotics.com"], reason: "name-domain" });
  assert.equal(match(inbound({ from: "talent@acme.com", subject: "Next steps for your application" }))?.kind, "company");
  assert.equal(match(inbound({ from: "people@mail.betahq.io", subject: "Your application" }))?.kind, "company");
});

test("ATS robots count when they name the company — even a shared ATS address saved as a contact", () => {
  const h = match(inbound({ from: "no-reply@greenhouse.io", fromName: "Acme Robotics Hiring Team", subject: "Schedule your interview" }));
  assert.equal(h?.kind, "company");
  assert.equal(h?.kind === "company" && h.reason, "ats");
  assert.equal(match(inbound({ from: "no-reply@greenhouse.io", fromName: "Greenhouse", subject: "Schedule your interview with Zeta" })), null);
});

test("the company name in the sender's name counts on a business domain, not on freemail", () => {
  assert.equal(match(inbound({ from: "sam@recruitco.com", fromName: "Sam at Beta", subject: "Data Engineer role" }))?.kind, "company");
  assert.equal(match(inbound({ from: "sam@gmail.com", fromName: "Sam Beta", subject: "Interview" })), null);
});

test("not hiring mail, before applying, job boards and strangers don't match", () => {
  assert.equal(match(inbound({ from: "news@acme.com", subject: "Our spring product launch" })), null, "newsletter");
  assert.equal(match(inbound({ from: "talent@acme.com", subject: "Interview", receivedAt: day("2026-09-01") })), null, "before applying");
  assert.equal(match(inbound({ from: "jobs-noreply@linkedin.com", fromName: "Acme Robotics via LinkedIn", subject: "Acme Robotics viewed your application" })), null, "job board");
  assert.equal(match(inbound({ from: "a@random.com", subject: "Interview" })), null);
});

test("the role in the subject is enough of a hiring signal", () => {
  assert.equal(match(inbound({ from: "pat@acme.com", subject: "Product Manager — quick question" }))?.kind, "company");
});

test("a stranger at a contact-only domain is a suggestion; robots aren't", () => {
  assert.deepEqual(match(inbound({ from: "kim@delta.com", subject: "hello" })), { kind: "suggest", domain: "delta.com", counterpart: ["kim@delta.com"] });
  assert.equal(match(inbound({ from: "noreply@delta.com", subject: "hello" })), null);
});
