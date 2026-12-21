import { test } from "node:test";
import assert from "node:assert/strict";
import { followupAsk, isCold, nudgeChannel, nudgeMode, splitSubject } from "../lib/pipeline/followupDraft";
import { DEFAULT_CADENCE, threadFor } from "../lib/pipeline/cadence";
import * as V from "../lib/modes/vendored";
import { MODE_TEXT } from "../lib/modes/careerops/modes.generated";
import type { Application, Contact, Touch } from "../lib/pipeline/types";

const contact = { id: "c1", name: "Dana Reyes", company: "Acme", type: "recruiter", title: "Talent Partner" } as unknown as Contact;
const app = { id: "a1", company: "Acme", role: "Platform Engineer", state: "applied", stateAt: "2026-12-01", discoveredAt: "2026-11-20", appliedAt: "2026-12-01", score: 4.2, report: "## A) Role Summary\nAcme ships weekly." } as unknown as Application;
const out = (at: string, kind: Touch["kind"], n: number) => ({ id: `t${n}`, contactId: "c1", applicationId: "a1", direction: "out", kind, at, body: `message ${n}`, createdAt: n }) as unknown as Touch;
const thread = (touches: Touch[], today = "2026-12-21") => threadFor(contact, touches, app, DEFAULT_CADENCE, today);

test("a first message is contacto; a nudge on a thread with a message in it is followup", () => {
  assert.equal(nudgeMode(thread([])), "outreach");
  assert.equal(nudgeMode(thread([out("2026-12-01", "outreach", 1)])), "followup");
  assert.equal(nudgeChannel(true), "email");
  assert.equal(nudgeChannel(false), "linkedin", "Step 3: LinkedIn when no email contact is found");
});

test("the ask carries the entry as followup-cadence reports it: applied date, followupCount, channel, the report", () => {
  const first = followupAsk(thread([out("2026-12-01", "outreach", 1)]), "email", "2026-12-21");
  assert.match(first, /Applied on 2026-12-01 \(20 days ago\)/);
  assert.match(first, /followupCount: 0\./);
  assert.match(first, /Channel: email\./);
  assert.match(first, /Message kind: followup\./);
  assert.match(first, /Acme ships weekly/);
  const second = followupAsk(thread([out("2026-12-01", "outreach", 1), out("2026-12-08", "followup", 2)]), "linkedin", "2026-12-21");
  assert.match(second, /followupCount: 1\./);
  assert.match(second, /Channel: linkedin\./);
});

test("an Applied row at its cap is cold: no further draft; other stages have no cap", () => {
  const capped = thread([out("2026-12-01", "outreach", 1), out("2026-12-08", "followup", 2), out("2026-12-15", "followup", 3)]);
  assert.equal(capped.status, "quiet");
  assert.equal(isCold(capped), true);
  assert.equal(isCold(thread([out("2026-12-01", "outreach", 1)])), false);
  const interview = threadFor(contact, [out("2026-12-01", "outreach", 1), out("2026-12-08", "thankyou", 2)], { ...app, state: "interview" } as Application, DEFAULT_CADENCE, "2026-12-21");
  assert.equal(isCold(interview), false, "only Applied rows go cold");
});

test("an email draft splits into its subject and body, and nothing shows until the subject line is whole", () => {
  assert.deepEqual(splitSubject(""), { subject: null, body: "", pending: true });
  assert.deepEqual(splitSubject("Sub"), { subject: null, body: "", pending: true });
  assert.deepEqual(splitSubject("Subject: Re: Platform Eng"), { subject: null, body: "", pending: true });
  assert.deepEqual(splitSubject("Subject: Re: Platform Engineer — Acme\n\nHi Dana,\nI applied"), { subject: "Re: Platform Engineer — Acme", body: "Hi Dana,\nI applied", pending: false });
  assert.deepEqual(splitSubject("**Subject:** Hello\nBody"), { subject: null, body: "**Subject:** Hello\nBody", pending: false });
  assert.deepEqual(splitSubject("Hi Dana, loved the post on queues."), { subject: null, body: "Hi Dana, loved the post on queues.", pending: false });
  assert.deepEqual(splitSubject("Su"), { subject: null, body: "", pending: true });
  assert.deepEqual(splitSubject("Sure, Dana"), { subject: null, body: "Sure, Dana", pending: false });
});

test("the followup mode is career-ops' Step 3, verbatim, without the parts only a shell can do", () => {
  assert.ok(V.FOLLOWUP_INSTRUCTIONS.includes(MODE_TEXT.followup) && V.FOLLOWUP_INSTRUCTIONS.includes(MODE_TEXT.writing));
  for (const part of ["### Email Follow-up Framework (first follow-up, followupCount == 0)", "### LinkedIn Follow-up (if no email contact found)", "### Second Follow-up (followupCount == 1)", "### Cold Application (urgency `cold`)", "\"just checking in\"", "Keep under 150 words"]) assert.ok(MODE_TEXT.followup.includes(part), part);
  for (const gone of ["## Step 1 — Run Cadence Script", "## Step 5 — Record Follow-ups", "company-history.mjs"]) assert.ok(!MODE_TEXT.followup.includes(gone), gone);
  assert.match(V.FOLLOWUP_INSTRUCTIONS, /# Output — exactly this/);
  assert.match(V.FOLLOWUP_INSTRUCTIONS, /first line `Subject: …`/);
});
