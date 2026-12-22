import type { ApplicationState } from "@/lib/pipeline/stages";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { INTERVIEW, KIT, kitStarted } from "@/lib/pipeline/kitTools";
import { isPitch } from "@/lib/pipeline/pitch";
import { outreachHref } from "./outreach";
import { interviewHref } from "./interview";
import { closeHref } from "./close";

// The applicant flow (docs/ux/APPLICANT_FLOW_PLAN.md §1) as data: page → steps → tools. One source for the flow pages,
// their tests and the palette. Pages only link into what exists: each tool opens an application-page panel or an
// existing route. Nothing here writes a status; `sets` only labels the step whose existing tool does.

/** A step's tool: a KIT or INTERVIEW draft on the application page (by slug), or an existing route. */
export type FlowTool = { kind: "kit"; slug: string } | { kind: "interview"; slug: string } | { kind: "route"; route: RouteKey };

/** Existing routes a step links to, with their own copy. `href` takes the application id. */
export const ROUTES = {
  // career-ops' contacto, the half that finds the person: opens in the kit page, between Company research and Outreach.
  people: { label: "People research", body: "Find the hiring manager, recruiter or peer to write to — from people you already know, then the public web.", href: (id: string) => outreachHref(id, "people") },
  "cv-studio": { label: "CV Studio", body: "Fine-tune the tailored CV's wording against the posting's keywords.", href: (id: string) => appHref(id, "cv-studio") },
  // Not in a step: the LaTeX export opens from the application's own page.
  latex: { label: "LaTeX export", body: "Export your CV for Overleaf — a .tex file from your CV or your own .tex.", href: (id: string) => appHref(id, "latex") },
  // career-ops' apply, run by the browser extension in the member's own tab: ?run=fill opens the panel on the kit page.
  "fill-form": { label: "Fill the form for me", body: "The extension reads the form in your tab, drafts each answer from your CV and types them in. You check it and submit.", href: (id: string) => `/apply?id=${encodeURIComponent(id)}&step=submit&run=fill` },
  "apply-checklist": { label: "Apply checklist", body: "The posting, your CV and cover letter, answers, work history and portal tips in one place, ready to paste.", href: (id: string) => appHref(id, "apply") },
  "story-bank": { label: "Story bank", body: "Your STAR+R stories. Interview prep picks which one answers which question; the same bank serves every application.", href: (id: string) => interviewHref(id, "star") },
  // Both open in the Interview kit's own steps.
  assessments: { label: "Assessments", body: "Got a skills test or a take-home? Log it here — it's its own step, not a status.", href: (id: string) => interviewHref(id, "prep", "assessments") },
  // Close the deal's last step, where the Outcome panel opens in the page.
  outcome: { label: "Outcome", body: "Accept, decline, or record that they said no.", href: (id: string) => closeHref(id, "gonogo") },
  // A pitch's step 4: the gambit report holds the package (cold email, LinkedIn DM, one-page memo) and the decision-maker.
  "pitch-package": { label: "Pitch package", body: "Cold email, LinkedIn message and a one-page memo, from the gambit report.", href: (id: string) => appHref(id, "evaluation") },
  "decision-maker": { label: "Decision-maker", body: "Who can create the role, named in the gambit report. Link them under People to send from here.", href: (id: string) => appHref(id) },
} as const;
export type RouteKey = keyof typeof ROUTES;

/** `heading`: the step's title on the page when it reads longer than its label in the strip. */
export interface FlowStep { key: string; label: string; heading?: string; intro?: string; sets?: ApplicationState; tools: FlowTool[] }
/** Which applications a page's picker lists: by status, and for Evaluate / Apply by whether a kit draft exists. */
export interface Picker { states: readonly ApplicationState[]; kit?: "none" | "started" }
export type FlowPageKey = "triage" | "evaluate" | "apply" | "followups" | "interview" | "close" | "board" | "analytics";
/** `row`: the sidebar row the page sits under, when that row holds more than one page (Find jobs = Triage · Evaluate). */
export interface FlowPage { key: FlowPageKey; label: string; href: string; group: string; row?: string; states: readonly ApplicationState[]; picker?: Picker; steps: FlowStep[] }

const kit = (slug: string): FlowTool => ({ kind: "kit", slug });
const iv = (slug: string): FlowTool => ({ kind: "interview", slug });
const route = (r: RouteKey): FlowTool => ({ kind: "route", route: r });

export const FLOW: readonly FlowPage[] = [
  { key: "triage", label: "Triage", href: "/explore", group: "Find & Apply", row: "Find jobs", states: ["discovered"], steps: [] },
  { key: "evaluate", label: "Evaluate", href: "/evaluate", group: "Find & Apply", row: "Find jobs", states: ["evaluated"], picker: { states: ["evaluated"], kit: "none" }, steps: [] },
  { key: "apply", label: "Application kit", href: "/apply", group: "Find & Apply", row: "Apply", states: ["evaluated"], picker: { states: ["evaluated"], kit: "started" }, steps: [
    { key: "outreach", label: "Tailor outreach", intro: "Get a person to look at you before you submit.", tools: [kit("research"), route("people"), kit("email")] },
    { key: "cv", label: "Tailor CV", intro: "Reordered for this posting. Nothing invented.", tools: [kit("tailored-cv"), kit("cv-pdf"), route("cv-studio")] },
    { key: "cover", label: "Tailor cover letter", intro: "You answer four questions, then it writes 350–420 words.", tools: [kit("cover-letter")] },
    { key: "submit", label: "Fill & submit", intro: "Answer the form, submit, then mark it applied.", sets: "applied", tools: [route("fill-form"), kit("answers"), route("apply-checklist")] },
  ] },
  { key: "followups", label: "Follow-ups", href: "/followups", group: "Find & Apply", row: "Apply", states: ["applied", "responded", "interview"], steps: [] },
  { key: "interview", label: "Interview kit", href: "/interview", group: "Meet & convince", states: ["responded", "assessment", "interview"], picker: { states: ["responded", "assessment", "interview"] }, steps: [
    { key: "prep", label: "Preparation", intro: "Who you'll meet and what each of them is checking.", tools: [iv("prep"), iv("plan"), iv("practice"), route("assessments")] },
    { key: "star", label: "STAR stories", intro: "Match your proof points to the job's requirements; flag the gaps.", tools: [route("story-bank")] },
    { key: "debrief", label: "Interview debrief", intro: "Right after each round.", tools: [iv("debrief")] },
    { key: "flags", label: "Red flags", intro: "Even if you get the offer, is it a safe place to join?", tools: [iv("red-flags")] },
  ] },
  { key: "close", label: "Close the deal", href: "/close", group: "Meet & convince", states: ["offer"], picker: { states: ["offer"] }, steps: [
    { key: "negotiate", label: "Negotiate", heading: "Negotiate the deal", intro: "Where the offer sits against your own numbers, then what to say.", tools: [iv("salary-gap")] },
    { key: "contract", label: "Review contract", heading: "Review the contract", intro: "Every clause in plain English, and the questions for your lawyer.", tools: [iv("offer")] },
    { key: "gonogo", label: "Go / No-go", intro: "Record the decision. It sets the status.", sets: "hired", tools: [route("outcome")] },
  ] },
  { key: "board", label: "Board", href: "/pipeline", group: "Funnel", states: ["evaluated", "speculative", "applied", "responded", "assessment", "interview", "offer", "hired", "rejected", "discarded", "skip"], steps: [] },
  { key: "analytics", label: "Analytics", href: "/analytics", group: "Funnel", states: [], steps: [] },
];

export const flowPage = (key: FlowPageKey): FlowPage => FLOW.find((p) => p.key === key)!;

/** Evaluate's "Scan now" opens Triage with this param set to 1; Triage runs its own scan once and drops the param. */
export const SCAN_PARAM = "scan";

/** The flow's groups in journey order. */
export const FLOW_GROUPS: readonly string[] = [...new Set(FLOW.map((p) => p.group))];
/** Today is the menu's first entry, so the numbered groups count from 2: "02 Find & Apply", "03 Meet & convince"… */
export const FIRST_GROUP_NO = 2;
/** A page's crumb: its numbered group, its row when the row holds several pages, then the step in view
 *  ("02 Find & Apply › Apply › Tailor outreach"). */
export function flowCrumb(key: FlowPageKey, tail?: string): string {
  const { group, row } = flowPage(key);
  const head = `${String(FLOW_GROUPS.indexOf(group) + FIRST_GROUP_NO).padStart(2, "0")} ${group}`;
  return [head, row, tail].filter(Boolean).join(" › ");
}

/** Fill & submit for a pitch: no form and no checklist — send the package to the decision-maker, then mark it sent. */
export const PITCH_SUBMIT: FlowStep = { key: "submit", label: "Fill & submit", intro: "A pitch has no form: send it to the decision-maker, then mark it sent.", sets: "speculative", tools: [route("pitch-package"), route("decision-maker")] };

/** A page's steps for one application: the Application kit swaps step 4 for a pitch (career-ops' gambit). */
export function stepsFor(page: FlowPage, app: Pick<Application, "source"> | null): FlowStep[] {
  if (page.key !== "apply" || !isPitch(app)) return page.steps;
  return page.steps.map((s) => (s.key === "submit" ? PITCH_SUBMIT : s));
}

/** The step `?step=` names, or the page's first step. */
export function currentStep(steps: readonly FlowStep[], param: string | null | undefined): FlowStep | undefined {
  return steps.find((s) => s.key === param) ?? steps[0];
}

/** One tool as a row: label, body and the link into the application, for one application id. */
export function resolveTool(tool: FlowTool, id: string): { label: string; body: string; href: string } {
  if (tool.kind === "route") { const r = ROUTES[tool.route]; return { label: r.label, body: r.body, href: r.href(id) }; }
  const list = tool.kind === "kit" ? KIT : INTERVIEW;
  const t = list.find((x) => x.slug === tool.slug);
  if (!t) throw new Error(`Unknown ${tool.kind} tool: ${tool.slug}`);
  return { label: t.label, body: t.body, href: appHref(id, tool.kind, t.slug) };
}

/** A picker's rows: a filter over the pipeline's applications, highest score first. `include` keeps one row in view
 *  regardless (Apply: the role whose first draft is still running). */
export function pickRows<A extends Pick<Application, "id" | "state" | "score" | "stateAt"> & Parameters<typeof kitStarted>[0]>(applications: readonly A[], picker: Picker, include?: string | null): A[] {
  return applications
    .filter((a) => (include && a.id === include) || (picker.states.includes(a.state) && (!picker.kit || (picker.kit === "started") === kitStarted(a))))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || (b.stateAt ?? "").localeCompare(a.stateAt ?? ""));
}
