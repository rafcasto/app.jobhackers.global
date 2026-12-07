// career-ops' web first-score view (components/explore/first-score-view.tsx) fires once, the first time an evaluation
// completes. Both evaluation paths here announce a finished one with this event; the view listens for it.

export const FIRST_SCORE_EVENT = "jh-evaluation-done";
/** upstream's localStorage key: set once the view has been seen or dismissed. */
export const FIRST_SCORE_SEEN_KEY = "career-ops:first-score-seen";

export interface EvaluationDone { id: string; company: string; role: string; score: number | null; legitimacy: string | null; report: string }

export function announceEvaluation(detail: EvaluationDone): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<EvaluationDone>(FIRST_SCORE_EVENT, { detail }));
}

/** upstream extractWhy: the verdict's summary when there is one, else the first substantive paragraph that reads you
 *  against the job, else the fixed line. Here the verdict is the report's "Verdict (lead)" section. */
export function extractWhy(report: string): string {
  const lead = report.match(/^##[ \t]+Verdict \(lead\)[^\n]*\n+([\s\S]*?)(?=\n##[ \t]|\n```|$)/im)?.[1] ?? "";
  const summary = lead.split(/\n{2,}/).map((p) => p.replace(/[#*>`]/g, "").replace(/^\s*-\s+/gm, "").replace(/\s+/g, " ").trim()).find((p) => p.length > 30);
  if (summary) return summary.replace(/\.$/, "") + ".";
  const para = report
    .split(/\n{2,}/)
    .map((p) => p.replace(/[#*>`-]/g, "").replace(/\s+/g, " ").trim())
    .find((p) => p.length > 60 && /\b(you|your|fit|match|strong|experience|background)\b/i.test(p));
  return para ? para.slice(0, 240) : "You're a strong match for this role — open the full report for the breakdown.";
}
