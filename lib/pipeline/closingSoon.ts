import type { Application } from "./types";
import type { ApplicationState } from "./stages";
import { DEFAULT_WITHIN_DAYS, daysBetween, extractClosingDates } from "./careerops/web/closing-soon.mjs";
import { parseDate } from "./careerops/web/parse-date.mjs";

// career-ops' closing-soon.mjs: a posting's closing date has no structured home, so people type it into the notes
// ("closes 2026-10-22", "deadline Nov 4"). Upstream's reader (vendored) finds them; this is its computeClosingSoon walk
// over the app's rows: notes first, the archived posting only when the notes carry no marker at all (JD prose like
// "deadline-driven" is not a claim, so only date-shaped text counts there), the earliest date per row, overdue apart,
// and every marker that couldn't be read listed rather than guessed. Zero tokens; it only reads.

/** Upstream's --status default: Evaluated — roles you scored and haven't applied to yet. */
export const CLOSING_STATES: ApplicationState[] = ["evaluated"];

export interface ClosingRow { app: Application; source: "notes" | "posting"; closes: string; marker: string; allDates?: string[] }
export interface ClosingReport {
  closingSoon: (ClosingRow & { daysLeft: number })[];
  overdue: (ClosingRow & { daysOverdue: number })[];
  unparsed: { app: Application; source: "notes" | "posting"; marker: string; text: string; reason: string; markers: number }[];
  rowsChecked: number;
}
type Found = { dates: { date: string; form: string; marker: string }[]; unparsed: { marker: string; text: string; reason: string }[] };

export function closingSoon(apps: Application[], today: string, { within = DEFAULT_WITHIN_DAYS as number, states = CLOSING_STATES }: { within?: number; states?: ApplicationState[] } = {}): ClosingReport {
  const day = parseDate(today) as Date;
  const report: ClosingReport = { closingSoon: [], overdue: [], unparsed: [], rowsChecked: 0 };
  for (const app of apps) {
    if (!states.includes(app.state)) continue;
    report.rowsChecked++;
    let source: "notes" | "posting" = "notes";
    let found = extractClosingDates(app.notes ?? "", day) as Found;
    if (found.dates.length === 0 && found.unparsed.length === 0 && app.jd?.trim()) {
      found = extractClosingDates(app.jd.slice(0, 256 * 1024), day, { strictMarkers: false }) as Found;
      source = "posting";
    }
    if (found.dates.length === 0) {
      if (found.unparsed.length > 0) report.unparsed.push({ app, source, ...found.unparsed[0], markers: found.unparsed.length });
      continue;
    }
    // Several dates in one row: the earliest — an early warning costs a glance, a late one a lost posting.
    const sorted = [...found.dates].sort((a, b) => a.date.localeCompare(b.date));
    const first = sorted[0];
    const daysLeft = daysBetween(day, parseDate(first.date)) as number;
    const distinct = [...new Set(sorted.map((d) => d.date))];
    const row: ClosingRow = { app, source, closes: first.date, marker: first.marker, ...(distinct.length > 1 ? { allDates: distinct } : {}) };
    if (daysLeft < 0) report.overdue.push({ ...row, daysOverdue: -daysLeft });
    else if (daysLeft <= within) report.closingSoon.push({ ...row, daysLeft });
  }
  report.closingSoon.sort((a, b) => a.daysLeft - b.daysLeft);
  report.overdue.sort((a, b) => a.daysOverdue - b.daysOverdue);
  return report;
}
