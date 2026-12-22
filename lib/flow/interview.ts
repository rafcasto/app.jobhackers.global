import type { Application } from "@/lib/pipeline/types";

// The Interview kit's steps, each open in the page like the Application kit's. Preparation is a submenu of four tools in
// the order you use them — know who you'll meet, plan the time, rehearse, log any test. `?tool=` picks one; anything
// else is the first. STAR stories, Interview debrief and Red flags hold one tool each, so they show no tabs.

export const PREP_TOOLS = [
  { key: "prep", label: "Interview prep", body: "Who you'll meet, what each is checking, and which story answers which question." },
  { key: "plan", label: "Prep plan", body: "Time blocks from now to the interview, sized to your gaps." },
  { key: "practice", label: "Practice a round", body: "A mock interview, one question at a time, feedback after each answer." },
  { key: "assessments", label: "Assessments", body: "Got a skills test or a take-home? Log it here." },
] as const;
export type PrepToolKey = (typeof PREP_TOOLS)[number]["key"];

export const STORY_TOOLS = [{ key: "stories", label: "Story bank", body: "Your STAR+R stories. The same bank serves every application." }] as const;
export const DEBRIEF_TOOLS = [{ key: "debrief", label: "Debrief a round", body: "What was asked, what landed, the gaps to close before the next one." }] as const;
export const FLAG_TOOLS = [{ key: "red-flags", label: "Red flags", body: "Is the company safe to join? From how the interviewers behaved." }] as const;

export function prepTool(param: string | null | undefined): PrepToolKey {
  return PREP_TOOLS.find((t) => t.key === param)?.key ?? PREP_TOOLS[0].key;
}

export type InterviewStepKey = "prep" | "star" | "debrief" | "flags";
/** One Interview kit step for one application; `tool` opens one of Preparation's tabs. */
export const interviewHref = (id: string, step: InterviewStepKey, tool?: PrepToolKey) =>
  `/interview?id=${encodeURIComponent(id)}&step=${step}${tool ? `&tool=${tool}` : ""}`;

/** Where a tool stands, as its tab says it (the same shape as StepSubmenu's status). */
export interface ToolStatus { text: string; done: boolean }
const drafted = (v: string | undefined, done = "Done"): ToolStatus => (v?.trim() ? { text: done, done: true } : { text: "Not started", done: false });

type PrepFields = Pick<Application, "interviewPrep" | "interviewPlan" | "practice" | "assessments">;
export function prepStatus(app: PrepFields): Record<PrepToolKey, ToolStatus> {
  const logged = app.assessments?.length ?? 0;
  return {
    prep: drafted(app.interviewPrep),
    plan: drafted(app.interviewPlan, "Planned"),
    practice: drafted(app.practice, "Practised"),
    assessments: logged ? { text: `${logged} logged`, done: true } : { text: "None logged", done: false },
  };
}

/** Stories in the bank: blocks separated by a blank line (the count the application page shows). */
export const storyCount = (stories: string | undefined): number => (stories ?? "").split(/\n\s*\n/).filter((b) => b.trim()).length;
export function storyStatus(stories: string | undefined): ToolStatus {
  const n = storyCount(stories);
  return n ? { text: `${n} stor${n === 1 ? "y" : "ies"}`, done: true } : { text: "No stories yet", done: false };
}
export const debriefStatus = (app: Pick<Application, "debrief">): ToolStatus => drafted(app.debrief);
export const flagStatus = (app: Pick<Application, "redFlags">): ToolStatus => drafted(app.redFlags, "Checked");
