import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeInvite, matchInvite, normalizeCompanyName, selectApplyTarget } from "../lib/pipeline/careerops/web/invite-match.mjs";

const rows = [
  { num: 1, company: "Acme Inc.", role: "Product Manager", status: "Applied", notes: "", date: "2026-11-01" },
  { num: 2, company: "Acme", role: "Data Engineer", status: "Rejected", notes: "", date: "2026-10-01" },
  { num: 3, company: "Globex", role: "SRE", status: "Interview", notes: "Req JR12345", date: "2026-11-03" },
];
const noReport = { readReport: () => "" };
type Cand = { appNumber: number; matchConfidence: number };

test("invite-match: classification, company match ranked by status, the req id boost", () => {
  const rej = analyzeInvite("Unfortunately, we have decided not to move forward with your application at Acme.", rows, noReport);
  assert.equal(rej.classification, "rejection");
  assert.equal(normalizeCompanyName("Acme Inc."), "acme");
  const c = matchInvite({ company: "Acme", date: null, reqId: null }, rows) as Cand[];
  assert.deepEqual(c.map((x) => x.appNumber), [1, 2], "the active row ranks above the closed one");
  const g = matchInvite({ company: "Globex", date: null, reqId: "JR12345" }, rows) as Cand[];
  assert.ok(g[0].matchConfidence > 1, "a req id in the notes boosts the match");
});

test("invite-match: the --apply gate — ambiguous refuses, a closed row is never reopened automatically", () => {
  const amb = selectApplyTarget({ classification: "rejection", phraseStrength: "strong", candidates: matchInvite({ company: "Acme", date: null, reqId: null }, rows) }, null) as { code?: number };
  assert.equal(amb.code, 3);
  const closed = [{ appNumber: 2, company: "Acme", role: "Data Engineer", status: "Rejected", nameScore: 1, matchConfidence: 1 }];
  assert.ok((selectApplyTarget({ classification: "invite", phraseStrength: "strong", candidates: closed }, null) as { error?: string }).error);
  assert.equal((selectApplyTarget({ classification: "invite", phraseStrength: "strong", candidates: closed }, 2) as { target: Cand }).target.appNumber, 2, "an explicit pick (--id) is honoured");
});

test("invite-match: an invite gets a clarification draft that never sends", () => {
  const r = analyzeInvite("Subject: Interview invitation\n\nHi Jane, we would like to invite you to an interview. Please book a time: https://calendly.com/x/y", rows, noReport);
  assert.equal(r.classification, "invite");
  const d = r.clarificationDraft as { skipped: boolean; body: string } | null;
  assert.ok(d && !d.skipped && /Who does this role report to\?/.test(d.body));
});
