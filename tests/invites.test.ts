import { test } from "node:test";
import assert from "node:assert/strict";
import { INVITE_PROBLEM, WRONG_EMAIL, inviteRefusal, inviteState, isExistingMember, type Invite } from "../lib/access/invites";
import { isPersonClick, outboundTarget, summarizeOutbound } from "../lib/access/outbound";

const now = 1_000_000;
const invite: Invite = { email: "ana@example.com", createdAt: 0, expiresAt: now + 1, createdBy: "admin" };

test("an invitation admits only the invited email, whatever its case or spacing", () => {
  assert.equal(inviteRefusal(invite, " Ana@Example.com ", now), null);
  assert.equal(inviteRefusal(invite, "bob@example.com", now), WRONG_EMAIL);
  assert.equal(inviteRefusal(invite, "", now), WRONG_EMAIL);
  assert.ok(!WRONG_EMAIL.includes("ana"), "the refusal must not name the invited address");
});

test("a used, cancelled, expired or unknown invitation admits nobody", () => {
  assert.equal(inviteRefusal({ ...invite, usedAt: 5 }, invite.email, now), INVITE_PROBLEM.used);
  assert.equal(inviteRefusal({ ...invite, cancelledAt: 5 }, invite.email, now), INVITE_PROBLEM.cancelled);
  assert.equal(inviteRefusal(invite, invite.email, now + 1), INVITE_PROBLEM.expired);
  assert.equal(inviteRefusal(null, invite.email, now), INVITE_PROBLEM.unknown);
  assert.equal(inviteState(invite, now), "pending");
});

test("accounts from before the cutoff keep access; an unreadable date does not", () => {
  const since = "2026-12-29T00:00:00Z";
  assert.equal(isExistingMember("Mon, 28 Dec 2026 23:59:59 GMT", since), true);
  assert.equal(isExistingMember("Tue, 29 Dec 2026 00:00:00 GMT", since), false);
  assert.equal(isExistingMember("", since), false);
  assert.equal(isExistingMember("Mon, 28 Dec 2026 23:59:59 GMT", "not a date"), false);
});

test("clicks: bots and prefetches don't count, repeat visitors count once", () => {
  const ua = "Mozilla/5.0 (Macintosh) Chrome/143.0 Safari/537.36";
  assert.equal(isPersonClick(new Headers({ "user-agent": ua })), true);
  assert.equal(isPersonClick(new Headers({ "user-agent": ua, "sec-purpose": "prefetch" })), false);
  assert.equal(isPersonClick(new Headers({ "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" })), false);
  assert.equal(isPersonClick(new Headers()), false);
  const r = summarizeOutbound([{ at: 1, from: "hero", visitor: "a" }, { at: 2, from: "hero", visitor: "a" }, { at: 3, from: "closing", visitor: "b" }]);
  assert.deepEqual([r.clicks, r.visitors, r.bySource[0].from, r.bySource[0].clicks, r.bySource[0].visitors], [3, 2, "hero", 2, 1]);
  assert.equal(outboundTarget(null), "https://jobhackers.global/");
});
