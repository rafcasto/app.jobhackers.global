import { test } from "node:test";
import assert from "node:assert/strict";
import { gambitMessage, gambitTarget, hasGambitReport, isPitch, newPitchRow, pitchSent, readRecommend, recommendNote, recommendStatus } from "../lib/pipeline/pitch";
import { kitStarted } from "../lib/pipeline/kitTools";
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
  assert.equal(recommendNote("hold"), "gambit: recommend hold");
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
