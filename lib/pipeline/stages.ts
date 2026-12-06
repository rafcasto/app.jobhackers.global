// The Pipeline's vocabulary — career-ops' eleven canonical states (templates/states.yml) plus one of
// ours, `discovered`: the inbox a posting sits in before it is evaluated (career-ops keeps those in
// data/pipeline.md, outside the tracker). The funnel is career-ops' (funnel-stages.mjs): it starts at
// Applied, a rejection counts as a response, and SKIP rows never enter it.

export const STATES = [
  "discovered", "evaluated", "speculative", "applied", "responded", "assessment", "interview", "offer", "hired",
  "rejected", "discarded", "skip",
] as const;
export type ApplicationState = (typeof STATES)[number];

export const STATE_LABEL: Record<ApplicationState, string> = {
  discovered: "Inbox", evaluated: "Evaluated", speculative: "Speculative", applied: "Applied", responded: "Responded",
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

/** States that have left the funnel. SKIP never entered it. */
export const TERMINAL_EXITS = ["rejected", "discarded", "skip"] as const satisfies readonly ApplicationState[];
export type ExitState = (typeof TERMINAL_EXITS)[number];
export const isExit = (s: ApplicationState): s is ExitState => (TERMINAL_EXITS as readonly string[]).includes(s);

/** Before the funnel: the inbox and the evaluated-not-yet-applied pile. */
export const PRE_STAGES = ["discovered", "evaluated"] as const;
export type PreStage = (typeof PRE_STAGES)[number];
/** The funnel, in career-ops' rank order (funnel-stages.mjs RANKS). */
export const FUNNEL_STAGES = ["applied", "responded", "assessment", "interview", "offer", "hired"] as const;
export type FunnelStage = (typeof FUNNEL_STAGES)[number];
export type Stage = PreStage | FunnelStage;
/** Every stage a row can be grouped under, inbox first. */
export const STAGES = [...PRE_STAGES, ...FUNNEL_STAGES] as const satisfies readonly Stage[];

export const STAGE_LABEL: Record<Stage, string> = {
  discovered: "Inbox", evaluated: "Evaluated", applied: "Applied", responded: "Responded", assessment: "Assessment", interview: "Interview", offer: "Offer", hired: "Hired",
};

/** state → stage for grouping. Exits return null; the funnel reads them through the ledger instead. */
export function stageOf(state: ApplicationState): Stage | null {
  switch (state) {
    case "discovered": return "discovered";
    case "evaluated": case "speculative": return "evaluated";
    case "applied": return "applied";
    case "responded": return "responded";
    case "assessment": return "assessment";
    case "interview": return "interview";
    case "offer": return "offer";
    case "hired": return "hired";
    default: return null;
  }
}

/** career-ops' funnel rank for a state: 0 = not in the funnel. A rejection proves a response (rank 2). */
export function funnelRank(state: ApplicationState | null | undefined): number {
  switch (state) {
    case "applied": return 1;
    case "responded": case "rejected": return 2;
    case "assessment": return 3;
    case "interview": return 4;
    case "offer": return 5;
    case "hired": return 6;
    default: return 0;
  }
}
export const FUNNEL_RANK: Record<FunnelStage, number> = { applied: 1, responded: 2, assessment: 3, interview: 4, offer: 5, hired: 6 };
export const STAGE_RANK: Record<Stage, number> = { discovered: -1, evaluated: 0, ...FUNNEL_RANK };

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

/** Inside Maybe, a score at or above this still gets a full evaluation — career-ops' TRIAGE_PASS_MIN. The Maybe floor stays the MARGINAL floor. */
export const TRIAGE_PASS_MIN = 3.5;
export const TRIAGE_VERDICTS = ["PASS", "MARGINAL", "FAIL", "SKIP"] as const;
export type TriageVerdict = (typeof TRIAGE_VERDICTS)[number];
/** PASS at or above the pass line, MARGINAL from the Maybe floor up to it, FAIL below — never a third cutoff. */
export function triageVerdict(score: number | null | undefined, passMin = TRIAGE_PASS_MIN): Exclude<TriageVerdict, "SKIP"> | null {
  if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 5) return null;
  const line = Number.isFinite(passMin) ? passMin : TRIAGE_PASS_MIN;
  if (score >= line) return "PASS";
  if (score >= MAYBE_MIN) return "MARGINAL";
  return "FAIL";
}
export const TRIAGE_LABEL: Record<TriageVerdict, string> = { PASS: "Pass", MARGINAL: "Marginal", FAIL: "Fail", SKIP: "Skip" };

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

// ---- Discard reasons (career-ops templates/discard-reasons.yml) — the Machine Summary's `discard_reasons` vocabulary ----
export const DISCARD_REASONS = [
  { id: "salary_too_low", label: "Salary too low", when: "Advertised or likely compensation is below your floor." },
  { id: "hybrid_required", label: "Hybrid or on-site required", when: "The role requires office presence you don't accept." },
  { id: "tech_stack_mismatch", label: "Tech stack mismatch", when: "The core stack is one you don't work in." },
  { id: "seniority_mismatch", label: "Seniority mismatch", when: "The level is clearly above or below yours." },
  { id: "geo_restriction", label: "Geographic restriction", when: "Location, residency, time-zone or work-authorisation limits exclude you." },
  { id: "size_mismatch", label: "Company size mismatch", when: "Company or team size is outside what you target." },
  { id: "company_culture", label: "Company culture", when: "Culture, values or working-model signals conflict with what you asked for." },
  { id: "posting_closed", label: "Posting closed", when: "Closed, filled, removed or no longer accepting applications. Not a fit judgement — goes with Discarded." },
] as const;
export type DiscardReason = (typeof DISCARD_REASONS)[number]["id"];
export const isDiscardReason = (s: unknown): s is DiscardReason => typeof s === "string" && DISCARD_REASONS.some((r) => r.id === s);
export const DISCARD_LABEL: Record<DiscardReason, string> = Object.fromEntries(DISCARD_REASONS.map((r) => [r.id, r.label])) as Record<DiscardReason, string>;
