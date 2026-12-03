// The Pipeline's vocabulary — career-ops' eleven canonical states (templates/states.yml)
// folded into Laurent's seven stages (docs/UX_RECOMMENDATION.md §3). The state is what
// the member sets; the stage is how the funnel reads it. Side exits are not stages.

export const STATES = [
  "discovered", "evaluated", "speculative", "applied", "responded", "assessment", "interview", "offer", "hired",
  "rejected", "discarded", "skip",
] as const;
export type ApplicationState = (typeof STATES)[number];

export const STATE_LABEL: Record<ApplicationState, string> = {
  discovered: "Discovered", evaluated: "Evaluated", speculative: "Speculative", applied: "Applied", responded: "Responded",
  assessment: "Assessment", interview: "Interview", offer: "Offer", hired: "Hired",
  rejected: "Rejected", discarded: "Discarded", skip: "Skip",
};

export const STATE_DESCRIPTION: Record<ApplicationState, string> = {
  discovered: "Found, not yet evaluated",
  evaluated: "Evaluated with a report, pending decision",
  speculative: "Create-a-role pitch in flight (no posting)",
  applied: "Application submitted",
  responded: "The company has responded (not yet an interview)",
  assessment: "Online assessment or asynchronous screening",
  interview: "Active interview process",
  offer: "Offer received",
  hired: "Offer accepted — job landed",
  rejected: "Rejected by the company",
  discarded: "Discarded by you, or the posting closed",
  skip: "Doesn't fit — don't apply",
};

/** States that have left the funnel. SKIP never entered it (career-ops rule). */
export const TERMINAL_EXITS = ["rejected", "discarded", "skip"] as const satisfies readonly ApplicationState[];
export type ExitState = (typeof TERMINAL_EXITS)[number];
export const isExit = (s: ApplicationState): s is ExitState => (TERMINAL_EXITS as readonly string[]).includes(s);

/** The seven stages, in funnel order. */
export const STAGES = ["discovered", "evaluated", "applied", "responded", "interview", "offer", "hired"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  discovered: "Discovered", evaluated: "Evaluated", applied: "Applied", responded: "Responded", interview: "Interview", offer: "Offer", hired: "Hired",
};

/** state → stage. Exits map to the stage they were at when they left, which the caller tracks; here they return null. */
export function stageOf(state: ApplicationState): Stage | null {
  switch (state) {
    case "discovered": return "discovered";
    case "evaluated": case "speculative": return "evaluated";
    case "applied": return "applied";
    case "responded": return "responded";
    case "assessment": case "interview": return "interview";
    case "offer": return "offer";
    case "hired": return "hired";
    default: return null;
  }
}

export const STAGE_RANK: Record<Stage, number> = { discovered: 0, evaluated: 1, applied: 2, responded: 3, interview: 4, offer: 5, hired: 6 };

/** Grouped for the status select: in flight first, then the exits. */
export const STATE_GROUPS: { label: string; states: readonly ApplicationState[] }[] = [
  { label: "In flight", states: ["discovered", "evaluated", "speculative", "applied", "responded", "assessment", "interview", "offer", "hired"] },
  { label: "Left the funnel", states: TERMINAL_EXITS },
];

// ---- Score bands (career-ops lib/score-action.mjs) — the one score-to-action table ----
export const APPLY_MIN = 4.0;
export const STRONG_APPLY_MIN = 4.5;
export const MAYBE_MIN = 3.0;

export type ScoreBand = "strong_apply" | "apply" | "maybe" | "skip";
export function bandForScore(score: number | null | undefined): ScoreBand | null {
  if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 5) return null;
  if (score >= STRONG_APPLY_MIN) return "strong_apply";
  if (score >= APPLY_MIN) return "apply";
  if (score >= MAYBE_MIN) return "maybe";
  return "skip";
}
export const BAND_LABEL: Record<ScoreBand, string> = { strong_apply: "Strong apply", apply: "Apply", maybe: "Maybe", skip: "Skip" };
export const isBestFit = (score: number | null | undefined) => typeof score === "number" && score >= APPLY_MIN;

// ---- Reply classification (career-ops modes/reply-watch.md) ----
export const REPLY_TYPES = ["Interview", "Responded", "Need action", "Rejected", "Offer", "Auto-confirmation", "Noise", "Unknown"] as const;
export type ReplyType = (typeof REPLY_TYPES)[number];
/** The tracker state a reply type suggests; null = no tracker change. */
export const REPLY_SUGGESTS: Record<ReplyType, ApplicationState | null> = {
  Interview: "interview", Responded: "responded", "Need action": "responded", Rejected: "rejected", Offer: "offer",
  "Auto-confirmation": null, Noise: null, Unknown: null,
};

// ---- Contact types (career-ops data/contacts.tsv enum) ----
export const CONTACT_TYPES = ["recruiter", "hiring-manager", "peer", "interviewer", "internal-referral", "other"] as const;
export type ContactType = (typeof CONTACT_TYPES)[number];
export const CONTACT_TYPE_LABEL: Record<ContactType, string> = {
  recruiter: "Recruiter", "hiring-manager": "Hiring manager", peer: "Team peer", interviewer: "Interviewer", "internal-referral": "Internal referral", other: "Other",
};

// ---- Reject patterns (Tiago's 740 listings — the seed vocabulary for Defects) ----
export const REJECT_PATTERNS = [
  { key: "off-archetype", label: "Off-archetype roles", looksLike: "Keyword match, wrong role shape", seedShare: 0.35 },
  { key: "level", label: "Under- or over-levelled", looksLike: "Right shape, wrong seniority", seedShare: 0.18 },
  { key: "comp", label: "Comp band below market", looksLike: "Right role, undershooting range", seedShare: 0.16 },
  { key: "red-flags", label: "Red flags in the JD", looksLike: "Vague scope, founder-mode language", seedShare: 0.12 },
  { key: "soft", label: "Soft mismatches", looksLike: "Real merit, wrong North Star", seedShare: 0.10 },
] as const;
export type RejectPattern = (typeof REJECT_PATTERNS)[number]["key"];
export const REJECT_PATTERN_SOURCE = "career-ops.org/blog/job-search-data-from-740-listings";
