import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CADENCE } from "../lib/pipeline/cadence";
import { appliedDateOf, computeNextFollowupDate, computeUrgency, followupEntries, isDue, resolveNextOverride } from "../lib/pipeline/followups";
import type { Application, Contact, StatusEvent, Touch } from "../lib/pipeline/types";

const C = DEFAULT_CADENCE;
const app = (over: Partial<Application> = {}): Application => ({ id: "a1", company: "Acme", role: "Head of AI", state: "applied", stateAt: "2026-11-01", discoveredAt: "2026-10-30", appliedAt: "2026-11-01", ...over });
const fu = (id: string, at: string, over: Partial<Touch> = {}): Touch => ({ id, contactId: "", applicationId: "a1", direction: "out", kind: "followup", at, channel: "Email", ...over });

test("Applied: waiting, overdue at 7 days, overdue again 7 days after a follow-up, cold after two (followup-cadence.mjs)", () => {
  assert.equal(computeUrgency(C, "applied", 6, null, 0), "waiting");
  assert.equal(computeUrgency(C, "applied", 7, null, 0), "overdue");
  assert.equal(computeUrgency(C, "applied", 12, 3, 1), "waiting");
  assert.equal(computeUrgency(C, "applied", 14, 7, 1), "overdue");
  assert.equal(computeUrgency(C, "applied", 30, 1, 2), "cold");
  // Applied is never escalated to urgent: no reply has arrived yet.
  assert.equal(computeUrgency(C, "applied", 7, null, 0, true), "overdue");
  assert.equal(computeNextFollowupDate(C, "applied", "2026-11-01", null, 0), "2026-11-08");
  assert.equal(computeNextFollowupDate(C, "applied", "2026-11-01", "2026-11-09", 1), "2026-11-16");
  assert.equal(computeNextFollowupDate(C, "applied", "2026-11-01", "2026-11-16", 2), null);
});

test("Responded / Assessment: urgent on day 0, due every 3 days; urgent only with someone to write to", () => {
  assert.equal(computeUrgency(C, "responded", 0, null, 0), "urgent");
  assert.equal(computeUrgency(C, "responded", 2, null, 0), "waiting");
  assert.equal(computeUrgency(C, "responded", 3, null, 0), "overdue");
  assert.equal(computeUrgency(C, "assessment", 3, null, 0, true), "urgent");
  assert.equal(computeUrgency(C, "responded", 10, 2, 1), "waiting");
  assert.equal(computeUrgency(C, "responded", 10, 3, 1, true), "urgent");
  assert.equal(computeNextFollowupDate(C, "responded", "2026-11-10", null, 0), "2026-11-11");
  assert.equal(computeNextFollowupDate(C, "assessment", "2026-11-10", "2026-11-12", 1), "2026-11-15");
});

test("Interview: thank-you after a day, then every 3 days; interview_followups false turns it off", () => {
  assert.equal(computeUrgency(C, "interview", 0, null, 0), "waiting");
  assert.equal(computeUrgency(C, "interview", 1, null, 0), "overdue");
  assert.equal(computeUrgency(C, "interview", 9, 3, 1), "overdue");
  assert.equal(computeNextFollowupDate(C, "interview", "2026-11-10", null, 0), "2026-11-11");
  const off = { ...C, interview_followups: false };
  assert.equal(computeUrgency(off, "interview", 9, null, 0), "waiting");
  assert.equal(computeNextFollowupDate(off, "interview", "2026-11-10", null, 0), null);
  assert.equal(followupEntries([app({ state: "interview", stateAt: "2026-11-10" })], [], [], [], off, "2026-11-20").length, 0);
});

test("a pin wins until a follow-up is logged after the day it was set; same day keeps it", () => {
  const pin = { date: "2026-12-01", setDate: "2026-11-20" };
  assert.equal(resolveNextOverride(pin, null), "2026-12-01");
  assert.equal(resolveNextOverride(pin, "2026-11-20"), "2026-12-01");
  assert.equal(resolveNextOverride(pin, "2026-11-21"), null);
  // A pin revives a cold application.
  const cold = app({ followupPin: pin });
  const [e] = followupEntries([cold], [fu("t1", "2026-11-08"), fu("t2", "2026-11-15")], [], [], C, "2026-11-25");
  assert.equal(e.urgency, "waiting");
  assert.equal(e.nextFollowupDate, "2026-12-01");
  assert.equal(e.nextOverride, "2026-12-01");
  const [due] = followupEntries([cold], [fu("t1", "2026-11-08"), fu("t2", "2026-11-15")], [], [], C, "2026-12-01");
  assert.equal(due.urgency, "overdue");
});

test("entries: only actionable states, follow-ups since applying, newest first, sorted by pressure", () => {
  const apps = [
    app({ id: "a1", company: "Acme" }),
    app({ id: "a2", company: "Beta", state: "responded", stateAt: "2026-11-16" }),
    app({ id: "a3", company: "Gamma", state: "evaluated" }),
    app({ id: "a4", company: "Delta", state: "rejected" }),
  ];
  const contacts: Contact[] = [{ id: "c1", name: "Sam Lee", company: "Beta", type: "recruiter", applicationId: "a2" }];
  const touches = [fu("t0", "2026-10-25"), fu("t1", "2026-11-09"), fu("t3", "2026-11-10", { direction: "in", kind: "reply" }), fu("t4", "2026-11-12", { applicationId: "a9" })];
  const list = followupEntries(apps, touches, contacts, [], C, "2026-11-20");
  assert.deepEqual(list.map((e) => e.application.company), ["Beta", "Acme"]);
  const acme = list.find((e) => e.application.id === "a1")!;
  assert.deepEqual(acme.followups.map((f) => f.date), ["2026-11-09"]); // before applying, inbound and other rows' don't count
  assert.equal(acme.urgency, "overdue"); // 11 days since the last follow-up
  assert.equal(acme.nextFollowupDate, "2026-11-16");
  assert.equal(list[0].urgency, "urgent"); // responded 4 days ago, a contact on file
  assert.equal(list.filter(isDue).length, 2);
});

test("the applied date: appliedAt, else the ledger's first move to Applied, else stateAt", () => {
  assert.equal(appliedDateOf(app(), []), "2026-11-01");
  const ev: StatusEvent[] = [{ id: "e2", applicationId: "a1", from: "applied", to: "responded", at: "2026-11-12", source: "web" }, { id: "e1", applicationId: "a1", from: "evaluated", to: "applied", at: "2026-11-04", source: "web" }];
  assert.equal(appliedDateOf(app({ appliedAt: null, state: "responded", stateAt: "2026-11-12" }), ev), "2026-11-04");
  assert.equal(appliedDateOf(app({ appliedAt: null, stateAt: "2026-11-06" }), []), "2026-11-06");
});

test("retire directive: drops the row out of the cadence, outranks a pin, a later follow-up revives it, same day keeps it (isRetired)", async () => {
  const { isRetired, splitRetired } = await import("../lib/pipeline/followups");
  assert.equal(isRetired(null, null), false);
  assert.equal(isRetired({ setDate: "2026-11-20" }, null), true);
  assert.equal(isRetired({ setDate: "2026-11-20" }, "2026-11-20"), true);
  assert.equal(isRetired({ setDate: "2026-11-20" }, "2026-11-21"), false);
  const pinnedAndRetired = app({ followupPin: { date: "2026-11-25", setDate: "2026-11-19" }, followupRetired: { setDate: "2026-11-20", note: "no contact" } });
  const [e] = followupEntries([pinnedAndRetired], [], [], [], C, "2026-11-30");
  assert.equal(e.urgency, "retired");
  assert.equal(e.nextFollowupDate, null);
  assert.equal(isDue(e), false);
  const split = splitRetired([e]);
  assert.equal(split.active.length, 0);
  assert.equal(split.retired.length, 1);
  const [revived] = followupEntries([pinnedAndRetired], [fu("t1", "2026-11-22")], [], [], C, "2026-11-30");
  assert.notEqual(revived.urgency, "retired");
});

test("follow_ups.enabled false: no entries at all", () => {
  assert.equal(followupEntries([app()], [], [], [], { ...C, enabled: false }, "2026-11-30").length, 0);
  assert.equal(followupEntries([app()], [], [], [], { ...C, enabled: true }, "2026-11-30").length, 1);
});
