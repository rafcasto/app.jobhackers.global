import { test } from "node:test";
import assert from "node:assert/strict";
import { planBody, planCalendar, planJson } from "../lib/pipeline/interviewPlan";
import { INTERVIEW_PLAN_INSTRUCTIONS } from "../lib/modes/vendored";

const plan = (blocks: object[]) => `# Interview Prep Plan: Acme — Data Analyst\n\n## Step 3\n...\n\n## Calendar\n\n\`\`\`json\n${JSON.stringify({ company: "Acme", role: "Data Analyst", interview: { start: "2026-12-03T14:00", minutes: 60 }, blocks })}\n\`\`\`\n`;

test("interview/plan → plan-ics.mjs: the Calendar JSON becomes an .ics in the member's zone, with upstream's checks", () => {
  const text = plan([{ start: "2026-12-02T09:00", minutes: 90, title: "Lock your narrative", notes: "30-second version" }]);
  assert.deepEqual((planJson(text) as { blocks: unknown[] }).blocks.length, 1);
  assert.equal(planBody(text).endsWith("..."), true);
  const r = planCalendar(text, "Pacific/Auckland", 0);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.events, 2);
  assert.match(r.ics, /DTSTART:20261201T200000Z\r\n/, "09:00 in Auckland (UTC+13) is 20:00 UTC the day before");
  assert.match(r.ics, /SUMMARY:Interview: Acme — Data Analyst/);
  assert.match(r.ics, /UID:plan-acme-data-analyst-[0-9a-f]{10}-1@career-ops/);
  const late = planCalendar(plan([{ start: "2026-12-03T13:30", minutes: 60, title: "Cram" }]), "Pacific/Auckland", 0);
  assert.ok(late.ok && late.warnings.some((w) => /ends after the interview starts/.test(w)));
  const gap = planCalendar(plan([{ start: "2026-03-08T02:30", minutes: 30, title: "Gap" }]), "America/New_York", 0);
  assert.ok(!gap.ok && /does not exist in America\/New_York/.test(gap.error), "a time the clocks skip is refused");
  assert.ok(!planCalendar("# no calendar", "UTC").ok);
  assert.ok(!planCalendar(text, "Mars/Olympus").ok);
  assert.match(INTERVIEW_PLAN_INSTRUCTIONS, /# Mode: interview\/plan/);
});
