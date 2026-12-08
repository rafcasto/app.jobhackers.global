import { buildCalendar, isValidZone, planEvents } from "./careerops/web/plan-ics.mjs";

// career-ops' interview/plan Step 5 → plan-ics.mjs: the plan's `## Calendar` JSON (plan-ics's input) becomes one .ics,
// every wall-clock time read in the member's zone, written as UTC, with upstream's checks — a time the clocks skip is
// refused, a repeated one warned about, overlaps and blocks that run into the interview warned about.

/** The `## Calendar` section's JSON fence, parsed; null when the plan has none (the interview time was unknown). */
export function planJson(text: string): unknown | null {
  const at = text.search(/^##\s+Calendar\s*$/im);
  if (at === -1) return null;
  const m = /```(?:json)?\s*\n([\s\S]*?)\n```/i.exec(text.slice(at));
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}

export type PlanCalendar = { ok: true; ics: string; events: number; warnings: string[] } | { ok: false; error: string };

export function planCalendar(text: string, zone: string, now = Date.now()): PlanCalendar {
  if (!isValidZone(zone)) return { ok: false, error: `${zone || "(empty)"} is not a time zone.` };
  const plan = planJson(text);
  if (!plan) return { ok: false, error: "The plan has no calendar section — the interview's date and time weren't known, or the JSON didn't come through. Draft again with them." };
  try {
    const { events, warnings } = planEvents(plan, zone) as { events: unknown[]; warnings: string[] };
    return { ok: true, ics: buildCalendar(events as never, { now }) as string, events: events.length, warnings };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}

/** The text before the calendar section — what the member reads. */
export const planBody = (text: string) => { const at = text.search(/^##\s+Calendar\s*$/im); return at === -1 ? text : text.slice(0, at).trimEnd(); };
