import { test } from "node:test";
import assert from "node:assert/strict";
import { gambitMessage, gambitTarget, hasGambitReport, isPitch, newPitchRow, pitchSent, readRecommend, recommendNote, recommendStatus } from "../lib/pipeline/pitch";
import { kitStarted } from "../lib/pipeline/kitTools";
import { evaluateCard } from "../lib/flow/evaluate";
import { pitchLegs } from "../lib/pipeline/pitch";
import { PITCH_SUBMIT, flowPage, pickRows, stepsFor } from "../lib/flow/steps";
import { STATES, stageOf } from "../lib/pipeline/stages";
import type { Application } from "../lib/pipeline/types";

const report = (recommend: string) => `# Gambit: Acme — Head of DevRel\n\n**Date:** 2026-12-20\n\n## G0) Company-Need Thesis\n\n...\n\n## Machine Summary\n\n\`\`\`yaml\nnum:\ncompany: Acme\nrole: "Head of DevRel (gambit)"\nscore: 4.3\narchetype: DevRel\nlegitimacy: "N/A (speculative)"\nrecommend: ${recommend}\nmode: gambit\ndecision_maker: "Jo Doe, CTO"\n\`\`\`\n`;

test("gambit recommend → status: send and hold → Evaluated, skip → SKIP", () => {
  assert.equal(readRecommend(report("send")), "send");
  assert.equal(readRecommend(report("hold")), "hold");
  assert.equal(readRecommend(report("\"skip\"")), "skip");
  assert.equal(readRecommend("# Gambit: X\n\nrecommend: send\n\nno summary"), null, "only the Machine Summary's recommend counts");
  assert.equal(readRecommend(report("maybe")), null);
  assert.equal(recommendStatus("send"), "evaluated");
  assert.equal(recommendStatus("hold"), "evaluated");
  assert.equal(recommendStatus("skip"), "skip");
  assert.equal(recommendNote("hold"), "Pitch evaluation: recommend hold");
  assert.ok(hasGambitReport(report("send")));
  assert.ok(!hasGambitReport("# Evaluation: Acme — Engineer"));
});

test("a gambit run moves an inbox row by recommend; a row further along keeps its status", () => {
  assert.equal(gambitTarget("discovered", "send"), "evaluated");
  assert.equal(gambitTarget("discovered", "skip"), "skip");
  assert.equal(gambitTarget("evaluated", "skip"), "evaluated");
  assert.equal(gambitTarget("speculative", "send"), "speculative");
});

test("a pitch row: Inbox, empty URL, no quick score, hidden market — never Speculative on creation", () => {
  const row = newPitchRow("  Acme ", "Head of DevRel", "2026-12-20");
  assert.equal(row.state, "discovered");
  assert.equal(row.url, "");
  assert.equal(row.score, null);
  assert.equal(row.source, "gambit");
  assert.equal(row.market, "hidden");
  assert.equal(row.company, "Acme");
  assert.ok(!("triage" in row) && !("triageStatus" in row), "no quick score");
  assert.equal(newPitchRow("Acme", " ", "2026-12-20").role, "Create-a-role pitch");
  assert.ok(isPitch(row));
});

test("Speculative only from \"I sent the pitch\", and only from Evaluated", () => {
  assert.deepEqual(pitchSent({ state: "evaluated", source: "gambit" }), { from: "evaluated", to: "speculative" });
  for (const s of STATES.filter((x) => x !== "evaluated")) assert.equal(pitchSent({ state: s, source: "gambit" }), null, s);
  assert.equal(pitchSent({ state: "evaluated", source: "scan" }), null, "a posting is never marked as a sent pitch");
  assert.equal(stageOf("speculative"), "evaluated", "stageOf is unchanged");
});

test("the Application kit swaps step 4 for a pitch: pitch package, decision-maker, → Speculative", () => {
  const kit = flowPage("apply");
  const pitchSteps = stepsFor(kit, { source: "gambit" });
  assert.deepEqual(pitchSteps.map((s) => s.key), kit.steps.map((s) => s.key));
  assert.equal(pitchSteps[3], PITCH_SUBMIT);
  assert.equal(PITCH_SUBMIT.sets, "speculative");
  assert.deepEqual(PITCH_SUBMIT.tools, [{ kind: "route", route: "pitch-package" }, { kind: "route", route: "decision-maker" }]);
  assert.equal(stepsFor(kit, { source: "scan" }), kit.steps);
  assert.equal(stepsFor(flowPage("interview"), { source: "gambit" }), flowPage("interview").steps);
});

test("kitStarted works for pitch rows: a Career-tools draft puts an evaluated pitch in Apply, a bare one in Evaluate", () => {
  const base = { company: "Acme", role: "Head of DevRel", stateAt: "2026-12-20", discoveredAt: "2026-12-20", appliedAt: null, discardReason: null, notes: "", url: "", source: "gambit", score: 4.3 };
  const fromTools = { ...base, id: "t", state: "evaluated", email: "Hi Jo — …" } as Application;
  const fromChooser = { ...base, id: "c", state: "evaluated" } as Application;
  assert.equal(kitStarted(fromTools), true);
  assert.equal(kitStarted(fromChooser), false);
  assert.deepEqual(pickRows([fromTools, fromChooser], flowPage("apply").picker!).map((a) => a.id), ["t"]);
  assert.deepEqual(pickRows([fromTools, fromChooser], flowPage("evaluate").picker!).map((a) => a.id), ["c"]);
  const sent = { ...fromTools, state: "speculative" } as Application;
  assert.deepEqual(pickRows([sent], flowPage("apply").picker!), [], "a sent pitch leaves the kit");
});

test("gambit's message carries the company and the role idea", () => {
  const m = gambitMessage({ company: "Acme", role: "Create-a-role pitch", notes: "", email: "" }, "2026-12-20");
  assert.match(m, /Company: Acme/);
  assert.match(m, /none given/);
  assert.match(gambitMessage({ company: "Acme", role: "Head of DevRel", notes: "Met the CTO" }, "2026-12-20"), /Role idea: Head of DevRel[\s\S]*Met the CTO/);
});

const withLegs = (legs: string, recommend = "hold") => report(recommend).replace("## Machine Summary", `## E) Conviction & Go/No-Go\n\n${legs}\n\n**Recommendation: ${recommend.toUpperCase()}**\n\n## F) Interview Plan\n\n...\n\n## Machine Summary`).replace("mode: gambit", "stage: Series B\ncomp_estimate: \"$180-220K\"\ntop_gap: \"No developer relations function\"\nmode: gambit");

test("a pitch's Evaluate card: strong legs are For, weak legs Against, stage and comp as facts", () => {
  const rep = withLegs("- (a) Evidenced need — strong: three cited DX complaints\n- (b) Strong fit — weak: no DevRel title yet\n- (c) Reachable decision-maker — strong: Jo Doe, CTO");
  const c = evaluateCard({ score: 3.6, report: rep, summary: null, source: "gambit" });
  assert.equal(c.pitch, true);
  assert.deepEqual(c.pros, ["Evidenced need: three cited DX complaints", "Decision-maker: Jo Doe, CTO"]);
  assert.deepEqual(c.cons, [{ text: "Fit: no DevRel title yet", blocker: false }]);
  assert.deepEqual(c.facts, ["Series B", "$180-220K"]);
});

test("a weak evidenced need is a blocker; legs in loose markdown still read", () => {
  const legs = pitchLegs(withLegs("1. **(a) Evidenced need:** ❌ not evidenced — no public signal\n2. **(b) Strong fit:** ✅ strong match\n3. **(c) Reachable decision-maker:** not found", "skip"));
  assert.deepEqual(legs.map((l) => [l.leg, l.strong]), [["a", false], ["b", true], ["c", false]]);
  const c = evaluateCard({ score: 1.8, report: withLegs("- (a) Evidenced need — weak: nothing cited", "skip"), summary: null, source: "gambit" });
  assert.deepEqual(c.cons[0], { text: "Evidenced need: nothing cited", blocker: true });
});

test("no legs written: the need and the decision-maker from the Machine Summary fill For", () => {
  const rep = report("send").replace("mode: gambit", "top_gap: \"No developer relations function\"\nmode: gambit");
  const c = evaluateCard({ score: 4.3, report: rep, summary: null, source: "gambit" });
  assert.deepEqual(c.pros, ["Need: No developer relations function", "Decision-maker: Jo Doe, CTO"]);
  assert.deepEqual(c.cons, []);
  const skip = evaluateCard({ score: 1.5, report: report("skip"), summary: null, source: "gambit" });
  assert.deepEqual(skip.cons, [{ text: "No evidenced need", blocker: true }]);
  assert.deepEqual(evaluateCard({ score: null, report: "", summary: null, source: "gambit" }).pros, []);
});
