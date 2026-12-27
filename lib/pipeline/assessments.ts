import type { Application, AssessmentRow } from "./types";
import { DELIVERABLES, KINDS, WARN_HOURS, buildRow, foldTakeHomes, formatInZone, openTakeHomes, parseAssessments, summarize } from "./careerops/web/assessment-log.mjs";
import { parseWall, wallToInstant } from "./careerops/web/plan-ics.mjs";

// career-ops' assessment-log.mjs: "received a skills assessment" (eSkill, HackerRank, Criteria…) and a take-home or
// demo assignment are their own events, logged as append-only observations. Upstream appends TSV rows to
// data/assessments.tsv; here each row is appended to its application — built by upstream's buildRow (every validation)
// and read back by parseAssessments, exactly as one line of that file. A submission appends a second row; the fold
// (foldTakeHomes) keeps the newest non-empty value. Nothing is ever submitted by the app. The member can correct or delete
// an entry (editedAssessments, withoutAssessment), as they could edit the TSV by hand.

export type { AssessmentRow };
export const ASSESSMENT_KINDS = KINDS as readonly AssessmentRow["kind"][];
export const ASSESSMENT_DELIVERABLES = DELIVERABLES as readonly string[];
export const ASSESSMENT_WARN_HOURS = WARN_HOURS as number;

const reportOf = (app: Application) => (typeof app.reportNum === "number" ? String(app.reportNum) : "");

/** One row as upstream's `add` would write it — throws upstream's message when a field is wrong. */
export function assessmentRow(app: Application, fields: Record<string, string>, today: string, opts: { existingDeadline?: string } = {}): AssessmentRow {
  const line = buildRow({ ...fields, company: app.company, report: reportOf(app) }, today, opts) as string;
  const { rows } = parseAssessments(line) as { rows: AssessmentRow[] };
  if (!rows[0]) throw new Error("The entry couldn't be read back.");
  return rows[0];
}

/** upstream `submit`: a second take-home row with the submission time and proof (the deadline cannot be replaced). */
export function submissionRow(app: Application, of: AssessmentRow, submittedAt: string, proof: string, today: string): AssessmentRow {
  return assessmentRow(app, { kind: "take-home", platform: of.platform, subject: of.subject, "submitted-at": submittedAt, proof, ...(of.deadline ? { deadline: of.deadline } : {}) }, today, { existingDeadline: of.deadline ?? undefined });
}

/** A deadline typed as a wall-clock time in a zone, as the ISO instant (Z) upstream's --deadline needs. */
export function deadlineIso(local: string, zone: string): string | null {
  const wall = parseWall(local);
  if (!wall) return null;
  try { return new Date(wallToInstant(wall, zone) as number).toISOString().replace(/\.\d{3}Z$/, "Z"); } catch { return null; }
}

/** The reverse, for a datetime-local field: a stored deadline as the wall-clock time in a zone. */
export function deadlineLocal(iso: string | null, zone: string): string {
  if (!iso || Number.isNaN(Date.parse(iso))) return "";
  return (formatInZone(iso, zone) as string).slice(0, 16).replace(" ", "T");
}

const sameTakeHome = (a: AssessmentRow, b: AssessmentRow) => a.kind === "take-home" && b.kind === "take-home" && foldTakeHomes([a, b]).length === 1;
const sameRow = (a: AssessmentRow, b: AssessmentRow) => (Object.keys(b) as (keyof AssessmentRow)[]).every((k) => (a[k] ?? null) === (b[k] ?? null));

/** Where an entry lives in the log: one row for a skills test, every row of the assignment for a take-home. */
function indexesOf(rows: AssessmentRow[], of: AssessmentRow): number[] {
  const at = of.kind === "take-home" ? rows.flatMap((r, i) => (sameTakeHome(r, of) ? [i] : [])) : [rows.findIndex((r) => sameRow(r, of))].filter((i) => i >= 0);
  if (!at.length) throw new Error("That entry has changed or is already gone. Check the list and try again.");
  return at;
}

/** The log without one entry. A take-home goes with its submission. */
export function withoutAssessment(rows: AssessmentRow[], of: AssessmentRow): AssessmentRow[] {
  const at = indexesOf(rows, of);
  return rows.filter((_, i) => !at.includes(i));
}

/** The log with one entry corrected, in its place and with its logged date. A take-home's rows become one, so a cleared
 *  field stays cleared (the fold would bring an older value back). Validated by upstream's buildRow. */
export function editedAssessments(app: Application, of: AssessmentRow, fields: Record<string, string>): AssessmentRow[] {
  const rows = app.assessments ?? [];
  const at = indexesOf(rows, of);
  const row = assessmentRow(app, { ...fields, kind: of.kind }, of.date, { existingDeadline: of.deadline ?? undefined });
  if (rows.some((r, i) => !at.includes(i) && sameTakeHome(r, row))) throw new Error("You already have a take-home with that subject. Give this one a different name.");
  return rows.flatMap((r, i) => (i === at[0] ? [row] : at.includes(i) ? [] : [r]));
}

/** The take-homes of one row, folded to their current state. */
export const takeHomesOf = (app: Application) => foldTakeHomes(app.assessments ?? []) as AssessmentRow[];

/** upstream summarize over one row's skills tests: pass / fail only when both threshold and score are known. */
export const assessmentSummary = (app: Application) => summarize(app.assessments ?? []) as unknown as { aggregates: { byPlatform: Record<string, { count: number; staleFlagged: number; passed: number; failed: number; unknownOutcome: number }> } };

export interface OpenTakeHome { app: Application; subject: string; platform: string; deliverable: string | null; requirementsUrl: string | null; deadline: string | null; deadlineLocal: string | null; hoursLeft: number | null; overdue: boolean; warn: boolean }

/** `open`: every unsubmitted take-home across the tracker, soonest deadline first, in the member's zone. */
export function openAcross(apps: Application[], tz: string, now = new Date()): OpenTakeHome[] {
  const out: OpenTakeHome[] = [];
  for (const app of apps) {
    if (!app.assessments?.length) continue;
    for (const o of openTakeHomes(app.assessments, { tz, now }) as Omit<OpenTakeHome, "app">[]) out.push({ ...o, app });
  }
  return out.sort((a, b) => (a.deadline ? Date.parse(a.deadline) : Infinity) - (b.deadline ? Date.parse(b.deadline) : Infinity));
}
