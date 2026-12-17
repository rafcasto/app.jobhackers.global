import { finishReport, hasReport, parseMachineSummary, parseNeedsConfirmation, parseStopNote, reportDrift, summaryForRow, type MachineSummary, type NeedsConfirmation } from "./evaluation";
import { homeLocation } from "../compass/location";
import type { Application, Workbook } from "./types";
import type { ApplicationState } from "./stages";

// What one evaluation's raw answer comes to — read the same way by the server run (lib/server/evaluate.ts), the Evaluate
// sheet and the batch: a gate that waits for the member, an answer that can't be used, a report the member reviews
// before it is saved (no Machine Summary, or off career-ops' format), or a clean report that saves itself. Pure.

export type EvaluationOutcome =
  | { kind: "gate"; gate: NeedsConfirmation; text: string }
  | { kind: "error"; message: string; text: string }
  | { kind: "review"; text: string; reasons: string[] }
  | { kind: "done"; text: string; summary: MachineSummary };

/** The line the member reads when the model stopped short — the same words wherever the evaluation ran. */
export const STOPPED_HINT = "Evaluate again. If it repeats, the model is the cause: the evaluation runs on the standard tier (Admin › Models) — career-ops puts it there for a reason.";

export function evaluationOutcome(raw: string, o: { jd: string; workbook: Workbook | null | undefined }): EvaluationOutcome {
  const gate = parseNeedsConfirmation(raw);
  if (gate) return { kind: "gate", gate, text: raw };
  // No report, or one the model did not finish: say why, and append nothing to it — the posting is not archived onto an empty answer.
  const halted = parseStopNote(raw);
  if (halted || !hasReport(raw)) return { kind: "error", message: `${halted ? `The model stopped before finishing: ${halted}.` : "The model returned no report."} ${STOPPED_HINT}`, text: raw };
  // What career-ops' scripts append after the model: role clarity, keyword coverage against the CV, the archived JD.
  const text = finishReport(raw, { jd: o.jd.trim(), cv: o.workbook?.["master-cv"]?.cv ?? "", homeLocation: homeLocation(o.workbook) });
  const summary = parseMachineSummary(text);
  if (!summary) return { kind: "review", text, reasons: ["no Machine Summary"] };
  const drift = reportDrift(text);
  if (drift.length) return { kind: "review", text, reasons: drift };
  return { kind: "done", text, summary };
}

/**
 * A name the Machine Summary gives, or "" when it only says it doesn't know — "?", "Unknown", "N/A", "Not stated", "—".
 * A JD with no employer named (a referral, a confidential search) is common; the row then keeps what it had.
 */
export function named(v: string | null | undefined): string {
  const t = (v ?? "").trim();
  return !t || /^(?:[?\-–—_.\s]+|unknown(?: (?:company|employer|role))?|n\/?a|none|not (?:stated|specified|disclosed|given|named)|unnamed|confidential|undisclosed|tbc|tbd)$/i.test(t) ? "" : t;
}

/** The status-event line a finished evaluation leaves. */
export const evaluatedNote = (s: MachineSummary, again: boolean) => `${again ? "Re-evaluated" : "Evaluated"} ${s.score ?? "—"} / 5 · ${s.final_decision}${s.legitimacy_tier ? ` · ${s.legitimacy_tier}` : ""}`;

/**
 * The row a report becomes. A row still in the inbox (a new posting, a scanned role) moves to Evaluated — or Skip on a
 * hard stop; a row further along keeps its state and only gets the new report.
 */
export function evaluatedRow(s: MachineSummary, o: { row: Pick<Application, "state" | "company" | "role">; report: string; url: string; jd: string; liveness: Application["liveness"] | null; sections: string[] | null; today: string }): { patch: Record<string, unknown>; from: ApplicationState; to: ApplicationState } {
  const fresh = o.row.state === "discovered";
  const to: ApplicationState = fresh ? (s.hard_stop ? "skip" : "evaluated") : o.row.state;
  const known = (v: string, unknown: string) => (v && v !== unknown ? v : "");
  return {
    from: o.row.state, to,
    patch: {
      company: named(s.company) || known(o.row.company, "Unknown company") || "Unknown company", role: named(s.role) || known(o.row.role, "Unknown role") || "Unknown role",
      url: o.url, jd: o.jd, report: o.report, score: s.score, summary: summaryForRow(s), liveness: o.liveness,
      evaluationScope: o.sections ? "focused" : "full", evaluationSections: o.sections,
      ...(s.discard_reasons[0] ? { discardReason: s.discard_reasons[0] } : {}),
      ...(fresh ? { state: to, stateAt: o.today } : {}),
      updatedAt: Date.now(),
    },
  };
}
