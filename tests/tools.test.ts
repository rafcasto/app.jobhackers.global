import { test } from "node:test";
import assert from "node:assert/strict";
import { TOOLS } from "../lib/modes/tools";
import { TOOL_INSTRUCTIONS } from "../lib/modes/vendored";
import { MODE_TEXT } from "../lib/modes/careerops/modes.generated";
import { detectBoard } from "../lib/posting/ats";

test("every career tool runs career-ops' own mode text, and says scripts do not run", () => {
  for (const t of TOOLS) {
    const text = TOOL_INSTRUCTIONS[t.id];
    assert.ok(text, `${t.id} has no instructions`);
    assert.match(text, /do not run here/);
  }
  assert.ok(TOOL_INSTRUCTIONS.gambit.includes(MODE_TEXT.gambit));
  assert.ok(TOOL_INSTRUCTIONS.ats.includes(MODE_TEXT.ats));
  assert.ok(TOOL_INSTRUCTIONS["hm-audit"].includes(MODE_TEXT.hmAudit));
});

test("discover: the careers URLs it writes are boards the scan reads", () => {
  for (const [url, ats] of [["https://boards.greenhouse.io/acme", "greenhouse"], ["https://jobs.ashbyhq.com/acme", "ashby"], ["https://jobs.lever.co/acme", "lever"], ["https://apply.workable.com/acme", "workable"], ["https://jobs.smartrecruiters.com/acme", "smartrecruiters"]] as const) {
    assert.equal(detectBoard(url)?.ats, ats, url);
  }
});

test("interview: career-ops' own mode text, run as a conversation", async () => {
  const { TOOLS } = await import("../lib/modes/tools");
  const { TOOL_INSTRUCTIONS } = await import("../lib/modes/vendored");
  const t = TOOLS.find((x) => x.id === "interview");
  assert.ok(t?.conversation);
  assert.match(TOOL_INSTRUCTIONS.interview, /# Mode: interview — Interactive Profile & CV Onboarding/);
  assert.match(TOOL_INSTRUCTIONS.interview, /Ask exactly ONE question per turn/);
});
