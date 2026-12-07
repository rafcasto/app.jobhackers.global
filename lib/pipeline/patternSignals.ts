import type { Application, StatusEvent } from "./types";
import { classifyOutcome } from "./analytics";
import { buildPatternSignals, buildRoleFamilyInterviewRate, parseReport } from "../analytics/careerops/patterns-report.mjs";
import { computeProgressMetrics } from "../analytics/careerops/analytics-metrics.mjs";

// career-ops' analyze-patterns.mjs, the report-reading half: which blockers the reports keep naming, which stacks show
// up in the gaps of the roles that went nowhere, the recorded discard reasons, and the interview rate per role family
// with its Wilson 95% interval. Upstream's own code (vendored verbatim, patterns-report.mjs) does every count; this
// only hands it the rows as analyze() enriches tracker entries — report parsed, outcome classified, status-log ledger
// rebuilt from the status events. Same floor as upstream: nothing until five applications were sent.

/** analyze-patterns.mjs MIN_THRESHOLD (applications actually sent). */
export const MIN_SENT = 5;
const SUBMITTED = new Set(["applied", "responded", "assessment", "interview", "offer", "hired", "rejected"]);

export type PatternSignals =
  | { ready: false; current: number; threshold: number; message: string }
  | {
      ready: true;
      blockerBase: number; blockerAnalysis: { blocker: string; frequency: number; percentage: number }[];
      discardReasonBase: number; discardReasonStats: { reason: string; frequency: number; percentage: number }[];
      techStackGaps: { skill: string; frequency: number }[];
      roleFamily: {
        basis: "ledger" | "snapshot"; minFamilyN: number; minLiftRatio: number;
        overall: { applied: number; interviews: number; ratePct: number | null };
        families: { family: string; applied: number; interviews: number; ratePct: number; ci95Pct: [number, number] | null; sufficientSample: boolean; verdict: string }[];
        suggestions: string[];
      };
    };

export function patternSignals(apps: Application[], events: StatusEvent[]): PatternSignals {
  const sent = apps.filter((a) => SUBMITTED.has(a.state)).length;
  if (sent < MIN_SENT) return { ready: false, current: sent, threshold: MIN_SENT, message: `Not enough data: ${sent}/${MIN_SENT} applications sent. Keep applying and come back later.` };

  const numOf = new Map(apps.map((a, i) => [a.id, i + 1]));
  const enriched = apps.map((a, i) => {
    // Upstream reads recorded reasons from the tracker notes ("DISCARD: …" / "SKIP: …"); the row keeps it as a field.
    const reason = a.discardReason ? `${a.state === "skip" ? "SKIP" : "DISCARD"}: ${a.discardReason}` : "";
    return {
      num: i + 1, role: a.role, company: a.company, date: a.discoveredAt,
      notes: [a.notes ?? "", reason].filter(Boolean).join(", "),
      normalizedStatus: a.state, outcome: classifyOutcome(a.state),
      report: a.report ? parseReport(a.report) : null,
    };
  });
  // data/status-log.tsv, rebuilt: {num}\t{date}\t{from}\t{to}\t{source}, oldest first.
  const ledger = [...events].sort((x, y) => x.at.localeCompare(y.at) || (x.createdAt ?? 0) - (y.createdAt ?? 0))
    .flatMap((e) => (numOf.has(e.applicationId) ? [`${numOf.get(e.applicationId)}\t${e.at}\t${e.from ?? "-"}\t${e.to}\t${e.source}`] : [])).join("\n");
  type Ready = Extract<PatternSignals, { ready: true }>;
  // Upstream's JSDoc types the result as a bare object; the shape is the one its analyze() publishes.
  const s = buildPatternSignals(enriched) as Pick<Ready, "blockerBase" | "blockerAnalysis" | "discardReasonBase" | "discardReasonStats" | "techStackGaps">;
  return {
    ready: true,
    blockerBase: s.blockerBase, blockerAnalysis: s.blockerAnalysis,
    discardReasonBase: s.discardReasonBase, discardReasonStats: s.discardReasonStats,
    techStackGaps: s.techStackGaps,
    roleFamily: buildRoleFamilyInterviewRate(enriched, ledger) as Ready["roleFamily"],
  };
}

/** upstream ProgressPanel's Cadence: the latest eight populated ISO weeks, by the day each row was added. */
export function weeklyActivity(apps: Application[]): { week: string; shortWeek: string; count: number }[] {
  return computeProgressMetrics(apps.map((a) => ({ status: a.state, score: a.score ?? null, date: a.discoveredAt })), undefined).weeklyActivity;
}

/** analyze-patterns' blocker ids, worded. */
export const BLOCKER_LABEL: Record<string, string> = {
  "geo-restriction": "Location or work authorization", "stack-mismatch": "Tech stack", "seniority-mismatch": "Seniority",
  "onsite-requirement": "On-site or hybrid", other: "Other",
};
