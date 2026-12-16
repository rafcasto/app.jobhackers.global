import { APPLY_MIN, isExit } from "./stages";
import type { Application } from "./types";

type Row = Pick<Application, "state" | "report" | "score" | "tailoredCv" | "interviewPrep">;

/**
 * The one next step for a tracked row, in a few words — shown under the row on the Pipeline. Reads only what the row
 * already holds (the same rules the application page uses for its Next step card). Null for the inbox and the exits.
 */
export function nextStepFor(a: Row): string | null {
  if (a.state === "discovered" || isExit(a.state)) return null;
  switch (a.state) {
    case "evaluated":
    case "speculative":
      if (!a.report) return "Next: evaluate it";
      if (typeof a.score === "number" && a.score < APPLY_MIN) return "Next: skip it — under your apply line";
      return a.tailoredCv ? "Next: apply" : "Next: tailor your CV";
    case "applied": return "Next: follow up if they don't reply";
    case "responded": return "Next: reply and book the next step";
    case "assessment": return "Next: finish the assessment";
    case "interview": return a.interviewPrep ? "Next: practise a round" : "Next: prep for the interview";
    case "offer": return "Next: walk through the offer";
    case "hired": return "You landed it";
    default: return null;
  }
}
