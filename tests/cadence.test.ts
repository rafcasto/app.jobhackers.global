import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CADENCE, addDays, daysBetween, threadFor } from "../lib/pipeline/cadence";
import type { Application, Contact, Touch } from "../lib/pipeline/types";

const contact: Contact = { id: "c1", name: "Sam Lee", company: "Acme", type: "recruiter" };
const applied: Application = { id: "a1", company: "Acme", role: "Head of AI", state: "applied", stateAt: "2026-11-01", discoveredAt: "2026-11-01", appliedAt: "2026-11-01" };
const out = (id: string, at: string, kind: Touch["kind"] = "outreach", createdAt = 1): Touch => ({ id, contactId: "c1", applicationId: "a1", direction: "out", kind, at, createdAt });

test("career-ops' default cadence", () => {
  assert.deepEqual(DEFAULT_CADENCE, { applied_first: 7, applied_subsequent: 7, applied_max_followups: 2, responded_initial: 1, responded_subsequent: 3, interview_thankyou: 1, interview_followups: true });
  assert.equal(daysBetween("2026-11-01", "2026-11-08"), 7);
  assert.equal(addDays("2026-11-28", 7), "2026-12-05");
});

test("no touches → nothing owed; first outreach is next", () => {
  const t = threadFor(contact, [], applied, DEFAULT_CADENCE, "2026-11-20");
  assert.equal(t.status, "none");
  assert.equal(t.nextKind, "outreach");
});

test("after applying: due 7 days after the last message, then quiet after two follow-ups", () => {
  const waiting = threadFor(contact, [out("t1", "2026-11-10")], applied, DEFAULT_CADENCE, "2026-11-12");
  assert.equal(waiting.status, "waiting");
  assert.equal(waiting.dueOn, "2026-11-17");
  assert.equal(waiting.position, "follow-up 1 of 2");

  const due = threadFor(contact, [out("t1", "2026-11-10")], applied, DEFAULT_CADENCE, "2026-11-18");
  assert.equal(due.status, "due");
  assert.equal(due.silentDays, 8);

  const quiet = threadFor(contact, [out("t1", "2026-11-01"), out("t2", "2026-11-08", "followup", 2), out("t3", "2026-11-15", "followup", 3)], applied, DEFAULT_CADENCE, "2026-11-30");
  assert.equal(quiet.status, "quiet");
  assert.equal(quiet.position, "2 of 2 sent");
});

test("a reply is the latest thing → the member owes the answer", () => {
  const reply: Touch = { id: "r1", contactId: "c1", applicationId: "a1", direction: "in", kind: "reply", at: "2026-11-12", createdAt: 5 };
  const t = threadFor(contact, [out("t1", "2026-11-10"), reply], applied, DEFAULT_CADENCE, "2026-11-13");
  assert.equal(t.status, "replied");
});

test("an interview stage owes one thank-you within a day", () => {
  const interview = { ...applied, state: "interview" as const };
  const t = threadFor(contact, [out("t1", "2026-11-10")], interview, DEFAULT_CADENCE, "2026-11-12");
  assert.equal(t.status, "due");
  assert.equal(t.nextKind, "thankyou");
});

test("a row that left the funnel owes nothing", () => {
  const t = threadFor(contact, [out("t1", "2026-11-10")], { ...applied, state: "rejected" }, DEFAULT_CADENCE, "2026-12-01");
  assert.equal(t.status, "quiet");
});
