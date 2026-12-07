import type { Application, StatusEvent } from "./types";
import type { ApplicationState } from "./stages";

// career-ops' outcome journal (modes/outcome.md, outcome.mjs) and calibration (modes/calibrate.md, calibrate.mjs).
// An outcome is appended to the application, never rewritten — the last entry is the truth. Calibration reads the
// outcomes back against the scores that preceded them: computeCalibration is calibrate.mjs's, line for line in logic
// (bands, the 5-per-band floor, the ±10-point verdict, the verdict sentences). Advisory only: nothing here changes a score.

export const OUTCOME_TYPES = ["interview_progress", "offer_received", "hired", "offer_declined", "rejected", "no_response", "interview_only"] as const;
export type OutcomeType = (typeof OUTCOME_TYPES)[number];

/** One `## Entry:` of outcome.md: the outcome, the stage reached, the feedback verbatim, a note. */
export interface OutcomeEntry { at: string; type: OutcomeType; stage?: string; feedback?: string; note?: string }

/** outcome.md's Supported Outcomes & Tracker Mapping. `interview_only` stays Interview unless the member says the process ended. */
export const OUTCOME_MAP: Record<OutcomeType, { label: string; state: ApplicationState; note: string }> = {
  interview_progress: { label: "Interview progress / stage reached", state: "interview", note: "Stage update" },
  offer_received: { label: "Offer received", state: "offer", note: "Offer received" },
  hired: { label: "Hired", state: "hired", note: "Offer accepted" },
  offer_declined: { label: "Offer declined", state: "discarded", note: "Offer declined by candidate" },
  rejected: { label: "Rejected", state: "rejected", note: "Application rejected" },
  no_response: { label: "No response / ghosted", state: "discarded", note: "No response / ghosted" },
  interview_only: { label: "Interview process completed, no offer", state: "interview", note: "Interview process completed" },
};

/** calibrate.mjs JOURNAL_OUTCOMES — two cumulative tiers: an interview, then an offer. */
export const JOURNAL_OUTCOMES: Record<OutcomeType, { reachedInterview: boolean; reachedOffer: boolean; terminal: boolean }> = {
  hired: { reachedInterview: true, reachedOffer: true, terminal: true },
  offer_received: { reachedInterview: true, reachedOffer: true, terminal: true },
  offer_declined: { reachedInterview: true, reachedOffer: true, terminal: true },
  interview_progress: { reachedInterview: true, reachedOffer: false, terminal: false },
  interview_only: { reachedInterview: true, reachedOffer: false, terminal: true },
  rejected: { reachedInterview: false, reachedOffer: false, terminal: true },
  no_response: { reachedInterview: false, reachedOffer: false, terminal: true },
};

/** calibrate.mjs TRACKER_TERMINAL — statuses that resolve an application without a journal. */
const TRACKER_TERMINAL: Partial<Record<ApplicationState, { reachedInterview: boolean; reachedOffer: boolean }>> = {
  hired: { reachedInterview: true, reachedOffer: true },
  offer: { reachedInterview: true, reachedOffer: true },
  interview: { reachedInterview: true, reachedOffer: false },
  rejected: { reachedInterview: false, reachedOffer: false },
};

export const BANDS = [
  { key: "<3.5", min: -Infinity, max: 3.5 },
  { key: "3.5-3.9", min: 3.5, max: 4.0 },
  { key: "4.0-4.4", min: 4.0, max: 4.5 },
  { key: ">=4.5", min: 4.5, max: Infinity },
] as const;

export interface CalibrationBand { band: string; n: number; interviews: number; offers: number; interviewRate: number | null; offerRate: number | null }
export interface Calibration {
  resolved: number; inFlight: number; unscored: number;
  bands: CalibrationBand[];
  verdict: { kind: "insufficient" | "separating" | "inverted" | "flat"; text: string };
  feedback: { id: string; company: string; feedback: string }[];
}

/** The journal of one application: its last outcome (the truth) and every verbatim feedback (parseOutcomeJournal). */
export function journalOf(app: Application): { latestType: OutcomeType | null; feedback: string[] } {
  const entries = app.outcomes ?? [];
  const last = entries[entries.length - 1];
  return { latestType: last && (OUTCOME_TYPES as readonly string[]).includes(last.type) ? last.type : null, feedback: entries.map((e) => (e.feedback ?? "").trim()).filter(Boolean) };
}

/** loadLedgerReached: an application reached Interview / Offer when the ledger shows it entering or leaving one. Offer implies interview. */
export function ledgerReached(events: StatusEvent[]): Map<string, { reachedInterview: boolean; reachedOffer: boolean }> {
  const out = new Map<string, { reachedInterview: boolean; reachedOffer: boolean }>();
  const offerPlus = (s: ApplicationState | null) => s === "offer" || s === "hired";
  for (const e of events) {
    const cur = out.get(e.applicationId) ?? { reachedInterview: false, reachedOffer: false };
    const offer = cur.reachedOffer || offerPlus(e.from) || offerPlus(e.to);
    out.set(e.applicationId, { reachedOffer: offer, reachedInterview: offer || cur.reachedInterview || e.from === "interview" || e.to === "interview" });
  }
  return out;
}

/** calibrate.mjs computeCalibration over the app's applications and ledger. */
export function computeCalibration(applications: Application[], events: StatusEvent[], opts: { minBandN?: number } = {}): Calibration {
  const minBandN = opts.minBandN ?? 5;
  const reached = ledgerReached(events);
  const resolved: { score: number; reachedInterview: boolean; reachedOffer: boolean }[] = [];
  let inFlight = 0, unscored = 0;
  const allFeedback: Calibration["feedback"] = [];

  for (const app of applications) {
    const journal = journalOf(app);
    for (const fb of journal.feedback) allFeedback.push({ id: app.id, company: app.company, feedback: fb });
    let verdict: { reachedInterview: boolean; reachedOffer: boolean } | null = null;
    const led = reached.get(app.id);
    if (journal.latestType) verdict = JOURNAL_OUTCOMES[journal.latestType];
    else if (led && (led.reachedInterview || led.reachedOffer)) verdict = { reachedInterview: true, reachedOffer: led.reachedOffer };
    else {
      const t = TRACKER_TERMINAL[app.state];
      if (t) verdict = t;
      else if (app.state === "applied" || app.state === "responded" || app.state === "assessment") { inFlight++; continue; }
      else continue; // evaluated / discarded / skip with no stage history — outside calibration's population
    }
    if (typeof app.score !== "number" || !Number.isFinite(app.score) || app.score <= 0) { unscored++; continue; }
    resolved.push({ score: app.score, ...verdict });
  }

  const bands: CalibrationBand[] = BANDS.map((b) => {
    const members = resolved.filter((r) => r.score >= b.min && r.score < b.max);
    const interviews = members.filter((r) => r.reachedInterview).length;
    const offers = members.filter((r) => r.reachedOffer).length;
    const enough = members.length >= minBandN;
    return { band: b.key, n: members.length, interviews, offers, interviewRate: enough ? Math.round((interviews / members.length) * 100) : null, offerRate: enough ? Math.round((offers / members.length) * 100) : null };
  });

  const rated = bands.filter((b) => b.interviewRate !== null);
  let verdict: Calibration["verdict"];
  if (rated.length < 2) {
    verdict = { kind: "insufficient", text: `Not enough resolved outcomes to compare score bands yet (${resolved.length} resolved, floor ${minBandN} per band). Keep recording outcomes and check back.` };
  } else {
    const low = rated[0], high = rated[rated.length - 1];
    const gap = high.interviewRate! - low.interviewRate!;
    if (gap >= 10) verdict = { kind: "separating", text: `The scoring is separating for you: your ${high.band} applications reached interviews at ${high.interviewRate}% vs ${low.interviewRate}% for ${low.band}. Trusting the score is paying off.` };
    else if (gap <= -10) verdict = { kind: "inverted", text: `Inverted signal: your ${low.band} applications are converting BETTER (${low.interviewRate}%) than your ${high.band} ones (${high.interviewRate}%). Worth reading what the high-scored rejections had in common before trusting the next 4.5.` };
    else verdict = { kind: "flat", text: `No meaningful separation yet: ${high.band} converts at ${high.interviewRate}% vs ${low.interviewRate}% for ${low.band}. With more resolved outcomes this usually sharpens one way or the other.` };
  }
  return { resolved: resolved.length, inFlight, unscored, bands, verdict, feedback: allFeedback.slice(-10) };
}
