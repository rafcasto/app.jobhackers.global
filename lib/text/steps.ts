import type { SubmenuStatus, SubmenuTool } from "@/components/flow/StepSubmenu";
import { CV_TOOLS } from "@/lib/flow/cv";
import { PREP_TOOLS } from "@/lib/flow/interview";
import { OUTREACH_TOOLS } from "@/lib/flow/outreach";
import { FLOW, PITCH_SUBMIT, type FlowPage, type FlowStep } from "@/lib/flow/steps";
import type { Say, TextDef, TextDefs } from "./types";

// The three kits' steps, tabs and standings (Application kit, Interview kit, Close the deal). The originals are read
// from lib/flow, which stays as written: only the kit pages show the edits.

const stepKey = (page: string, step: FlowStep, part: "label" | "heading" | "intro") =>
  `steps.${page}.${step.key}.${part === "intro" && step === PITCH_SUBMIT ? "pitch-intro" : part}`;
const statusKey = (text: string) => `steps.status.${text.toLowerCase().replace(/[^a-z]+/g, "-")}`;
/** Where a tool stands. One with a count in it ("2 logged"), or that names a status, isn't here and stays as written. */
const STATUSES = ["Not started", "Done", "Drafted", "Edited", "Optional", "After the PDF is built", "Built", "Downloaded", "Sent", "No one yet",
  "Planned", "Practised", "None logged", "No stories yet", "Checked", "Talking points drafted", "Walked through", "Not decided"];

const defs: Record<string, TextDef> = {};
for (const p of FLOW.filter((x) => x.steps.length > 0)) {
  defs[`steps.${p.key}.title`] = { where: `${p.label}, page heading`, original: p.label, max: 30 };
  p.steps.forEach((s, i) => {
    const where = `${p.label}, step ${i + 1}`;
    defs[stepKey(p.key, s, "label")] = { where: s.heading ? `${where}, name in the strip` : `${where}, name and heading`, original: s.label, max: 28 };
    if (s.heading) defs[stepKey(p.key, s, "heading")] = { where: `${where}, heading`, original: s.heading, max: 40 };
    if (s.intro) defs[stepKey(p.key, s, "intro")] = { where: `${where}, line under the heading`, original: s.intro, max: 120 };
  });
}
defs[stepKey("apply", PITCH_SUBMIT, "intro")] = { where: "Application kit, step 4 for a pitch, line under the heading", original: PITCH_SUBMIT.intro!, max: 120 };
// A step with one tool shows no tab, so only the steps with several are listed.
for (const [step, tools] of [["Tailor outreach", OUTREACH_TOOLS], ["Tailor CV", CV_TOOLS], ["Preparation", PREP_TOOLS]] as const) for (const t of tools) {
  defs[`steps.tool.${t.key}.label`] = { where: `${step}, tab`, original: t.label, max: 26 };
  defs[`steps.tool.${t.key}.body`] = { where: `${step}, tab, hint on hover`, original: t.body, max: 140 };
}
for (const s of STATUSES) defs[statusKey(s)] = { where: "Under a tab or beside a heading: where it stands", original: s, max: 28 };

export const STEP_TEXT: TextDefs = defs;

export const sayFlowPage = (p: FlowPage, say: Say): FlowPage => ({ ...p, label: say(`steps.${p.key}.title`, p.label) });
export const sayStep = (page: string, s: FlowStep, say: Say): FlowStep => ({
  ...s, label: say(stepKey(page, s, "label"), s.label),
  ...(s.heading && { heading: say(stepKey(page, s, "heading"), s.heading) }), ...(s.intro && { intro: say(stepKey(page, s, "intro"), s.intro) }),
});
export const sayTools = <K extends string>(tools: readonly SubmenuTool<K>[], say: Say): SubmenuTool<K>[] =>
  tools.map((t) => ({ ...t, label: say(`steps.tool.${t.key}.label`, t.label), body: say(`steps.tool.${t.key}.body`, t.body) }));
export const sayStatus = (s: SubmenuStatus, say: Say): SubmenuStatus => ({ ...s, text: say(statusKey(s.text), s.text) });
