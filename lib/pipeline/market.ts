import { STAGES, STAGE_LABEL, STATE_LABEL, TERMINAL_EXITS, isExit, stageOf, type ApplicationState, type ExitState, type Stage } from "./stages";
import type { Application } from "./types";

// Visible vs hidden job market, read from what a row already has — no new field. Hidden = the role reached you through
// people (a referral, an intro, a contact, a recruiter you know) or your own pitch (career-ops' Speculative: no
// posting). Everything else — job boards, company portals, scans, the extension, or no source at all — is visible.
export type Market = "visible" | "hidden";

const HIDDEN_SOURCE = /\b(referr\w*|intro\w*|network\w*|contact\w*|friend\w*|colleague\w*|former|alumni|meetup\w*|event\w*|coffee|word of mouth|warm|personal|internal|recruiter\w*|headhunt\w*|cold (email|outreach|message)|outreach|pitch\w*|told me)\b/i;

export function marketOf(app: Pick<Application, "state" | "source">): Market {
  if (app.state === "speculative") return "hidden";
  return HIDDEN_SOURCE.test(app.source ?? "") ? "hidden" : "visible";
}

/** The words on a row's market tag: its source, or a plain fallback. */
export function marketLabel(app: Pick<Application, "state" | "source">): string {
  const src = (app.source ?? "").trim();
  if (src) return src;
  return app.state === "speculative" ? "Your pitch" : "Advertised";
}

export const MARKET_LABEL: Record<Market, string> = { visible: "Visible market", hidden: "Hidden market" };
export const MARKET_MEANING: Record<Market, string> = {
  visible: "Job boards, company portals, scans",
  hidden: "Referrals, intros, contacts, your own pitches",
};

// The board: one column per career-ops stage after the inbox, in its order (stages.ts STAGES), then the exits.
export type BoardColumn = Exclude<Stage, "discovered"> | "closed";
export const BOARD_STAGES = STAGES.filter((s): s is Exclude<Stage, "discovered"> => s !== "discovered");
export const BOARD_COLUMNS: readonly BoardColumn[] = [...BOARD_STAGES, "closed"];
export const BOARD_COLUMN_LABEL: Record<BoardColumn, string> = {
  ...(Object.fromEntries(BOARD_STAGES.map((s) => [s, STAGE_LABEL[s]])) as Record<Exclude<Stage, "discovered">, string>),
  closed: "Closed",
};
export const BOARD_EXITS: readonly ExitState[] = TERMINAL_EXITS;
export const EXIT_LABEL = (s: ExitState) => STATE_LABEL[s];

/** Where a tracked row sits on the board; null for the inbox. Speculative sits under Evaluated, as stageOf() groups it. */
export function boardColumnOf(state: ApplicationState): BoardColumn | null {
  if (isExit(state)) return "closed";
  const s = stageOf(state);
  return s && s !== "discovered" ? s : null;
}

/** The state a drop on a stage column sets. Closed asks which exit instead. */
export const columnState = (c: Exclude<BoardColumn, "closed">): ApplicationState => c;

/** Got past Applied: a reply or further (career-ops' funnel rank ≥ 2), counted on active rows. */
export const pastApplied = (state: ApplicationState) => ["responded", "assessment", "interview", "offer", "hired"].includes(state);

/** An active row: tracked and not an exit (what the market mix counts). */
export const isExitFree = (a: Pick<Application, "state">) => a.state !== "discovered" && !isExit(a.state);
