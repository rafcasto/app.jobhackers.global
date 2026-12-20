import { readMachineSummary, scoreLevers } from "@/lib/pipeline/careerops/web/machine-summary.mjs";
import { APPLY_MIN, bandForScore, type ScoreBand } from "@/lib/pipeline/stages";
import type { Application } from "@/lib/pipeline/types";
import { pitchReasons } from "@/lib/pipeline/pitch";

// One Evaluate card's reading of the row, from what the evaluation already saved — no new AI output. For / Against
// come from the report's Machine Summary through career-ops' own parser (the call ScoreLevers in ReportPanels makes):
// For = strengths; Against = hard stops (blockers) then soft gaps. At most three each.

export const REASONS_MAX = 3;
export interface Against { text: string; blocker: boolean }
export interface EvaluateCard {
  score: number | null; band: ScoreBand | null; aboveLine: boolean; pitch: boolean;
  facts: string[]; pros: string[]; cons: Against[];
}

export function evaluateCard(app: Pick<Application, "score" | "report" | "summary" | "source">): EvaluateCard {
  const score = typeof app.score === "number" ? app.score : null;
  // A pitch's gambit report has no strengths or gaps: its gate legs, need and decision-maker stand in (lib/pipeline/pitch.ts).
  if (app.source === "gambit") {
    const p = app.report ? pitchReasons(app.report) : { facts: [], pros: [], cons: [] };
    return { score, band: bandForScore(score), aboveLine: score !== null && score >= APPLY_MIN, pitch: true, facts: p.facts, pros: p.pros.slice(0, REASONS_MAX), cons: p.cons.slice(0, REASONS_MAX) };
  }
  const s = app.report ? readMachineSummary(app.report) : null;
  const levers = s ? (scoreLevers(s) as { holding: { text: string }[]; close: { text: string }[]; strengths: string[] }) : null;
  const facts = [app.summary?.seniority, app.summary?.remote, app.summary?.advertised_comp].filter((x): x is string => !!x && x.trim() !== "");
  return {
    score, band: bandForScore(score), aboveLine: score !== null && score >= APPLY_MIN, pitch: app.source === "gambit", facts,
    pros: (levers?.strengths ?? []).slice(0, REASONS_MAX),
    cons: [...(levers?.holding ?? []).map((l) => ({ text: l.text, blocker: true })), ...(levers?.close ?? []).map((l) => ({ text: l.text, blocker: false }))].slice(0, REASONS_MAX),
  };
}
