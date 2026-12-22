import type { OutcomeType } from "@/lib/pipeline/calibrate";
import { STATE_LABEL, type ApplicationState } from "@/lib/pipeline/stages";
import type { Application } from "@/lib/pipeline/types";

// Close the deal's steps, each open in the page like the Application kit's and the Interview kit's. Every step holds one
// tool, so none shows tabs: the tool's standing sits beside the heading and the tool opens under it.

export const NEGOTIATE_TOOLS = [{ key: "salary-gap", label: "Salary gap", body: "The offer against your range, your floor and the posted band — and what to say." }] as const;
export const CONTRACT_TOOLS = [{ key: "offer", label: "Offer walk-through", body: "Every clause in plain English, the questions for your lawyer, the items to raise." }] as const;
export const DECIDE_TOOLS = [{ key: "outcome", label: "Outcome", body: "Accept, decline, or record that they said no." }] as const;

export type CloseStepKey = "negotiate" | "contract" | "gonogo";
/** One Close the deal step for one application. */
export const closeHref = (id: string, step: CloseStepKey) => `/close?id=${encodeURIComponent(id)}&step=${step}`;

/** What Go / No-go records, in the order the step names them: Go → Hired, No-go → Discarded, they said no → Rejected. */
export const DECISIONS = ["hired", "offer_declined", "rejected"] as const satisfies readonly OutcomeType[];
/** The statuses a decision leaves the role at. */
export const DECIDED_STATES: readonly ApplicationState[] = ["hired", "discarded", "rejected"];

/** Where a tool stands, as the heading says it (the same shape as StepSubmenu's status). */
export interface ToolStatus { text: string; done: boolean }
const drafted = (v: string | undefined, done: string): ToolStatus => (v?.trim() ? { text: done, done: true } : { text: "Not started", done: false });

export const negotiateStatus = (app: Pick<Application, "salaryGap">): ToolStatus => drafted(app.salaryGap, "Talking points drafted");
export const contractStatus = (app: Pick<Application, "offerPrep">): ToolStatus => drafted(app.offerPrep, "Walked through");
export const decideStatus = (app: Pick<Application, "state">): ToolStatus =>
  DECIDED_STATES.includes(app.state) ? { text: STATE_LABEL[app.state], done: true } : { text: "Not decided", done: false };

/** A role decided on this page: its last outcome is one of Go / No-go's three and its status is where that leaves it. */
export function isDecided(app: Pick<Application, "state" | "outcomes">): boolean {
  const last = app.outcomes?.[app.outcomes.length - 1];
  return !!last && (DECISIONS as readonly string[]).includes(last.type) && DECIDED_STATES.includes(app.state);
}

/** The role in `?id=` stays listed once it's decided, so recording a decision shows its result instead of an empty
 *  page. Anything else in `?id=` is left to the picker's filter. */
export function decidedId(applications: readonly Pick<Application, "id" | "state" | "outcomes">[], wanted: string | null | undefined): string | null {
  return wanted && applications.some((a) => a.id === wanted && isDecided(a)) ? wanted : null;
}
