import type { Application, StatusEvent } from "./types";
import type { ApplicationState } from "./stages";
import { DEFAULT_STATUS, SOURCE_NAMES, reevalMarkerDates, reportHeaderDate } from "./careerops/web/reeval-candidates.mjs";

// career-ops' reeval-candidates.mjs: a row's score is fixed when it is evaluated, while the sources that evaluation read
// keep changing. Upstream dates a source change with git or the file's modification time; here the day is recorded when
// the member saves a profile section, keyed by the career-ops file that section stands for (PROFILE_KEY_LEGEND,
// lib/modes/context.ts). The candidate rule and the evaluation-date readers are upstream's (vendored).

export type SourceName = (typeof SOURCE_NAMES)[number];

/** Which primary source each stored section is part of. Portals, the story bank, LinkedIn, Voice DNA and the fact
 *  rules are not primary sources the evaluation scores against. */
export const SECTION_SOURCES: Record<string, SourceName[]> = {
  "master-cv": ["cv.md"],
  proof: ["article-digest.md"], digest: ["article-digest.md"], competencies: ["article-digest.md", "config/profile.yml"],
  contact: ["config/profile.yml"], headline: ["config/profile.yml"], language: ["config/profile.yml"], industry: ["config/profile.yml"],
  location: ["config/profile.yml", "modes/_profile.md"], "work-rights": ["config/profile.yml"], "company-type": ["config/profile.yml"],
  boundaries: ["config/profile.yml"], roles: ["config/profile.yml", "modes/_profile.md"], salary: ["config/profile.yml", "modes/_profile.md"],
  story: ["modes/_profile.md"], seniority: ["modes/_profile.md"],
};

export interface ReevalCandidate { app: Application; evaluated: string; evaluatedFrom: string[]; changedSince: { source: SourceName; changed: string }[] }
export interface ReevalReport { candidates: ReevalCandidate[]; undated: Application[]; rowsChecked: number; latestSourceChange: { source: SourceName; changed: string } | null }

/** Upstream's DEFAULT_STATUS (`Evaluated`), as the app's state. */
export const REEVAL_STATES: ApplicationState[] = [DEFAULT_STATUS.toLowerCase() as ApplicationState];

/**
 * rowEvaluationDate's rule on the app's row: the latest of the tracker date, every `Re-eval YYYY-MM-DD` note marker,
 * the report header's date — and, the app's own record of an evaluation, the day the row last entered Evaluated.
 */
export function rowEvaluationDate(app: Application, events: StatusEvent[]): { evaluated: string | null; evaluatedFrom: string[] } {
  const dated: { date: string; from: string }[] = [];
  if (/^\d{4}-\d{2}-\d{2}$/.test(app.discoveredAt ?? "")) dated.push({ date: app.discoveredAt, from: "date-column" });
  for (const date of reevalMarkerDates(app.notes ?? "") as string[]) dated.push({ date, from: "notes-reeval" });
  const header = app.report ? (reportHeaderDate(app.report.slice(0, 64 * 1024)) as string | null) : null;
  if (header) dated.push({ date: header, from: "report-header" });
  for (const e of events) if (e.applicationId === app.id && e.to === "evaluated" && /^\d{4}-\d{2}-\d{2}$/.test(e.at)) dated.push({ date: e.at, from: "status-history" });
  if (!dated.length) return { evaluated: null, evaluatedFrom: [] };
  const evaluated = dated.reduce((max, d) => (d.date > max ? d.date : max), dated[0].date);
  return { evaluated, evaluatedFrom: [...new Set(dated.filter((d) => d.date === evaluated).map((d) => d.from))] };
}

/** computeReevalCandidates: a row is listed when a source changed on a LATER day than its evaluation (same day: order unknown). */
export function reevalCandidates(apps: Application[], events: StatusEvent[], changes: Partial<Record<SourceName, string>> | null | undefined, { states = REEVAL_STATES }: { states?: ApplicationState[] } = {}): ReevalReport {
  const present = SOURCE_NAMES.flatMap((source) => (changes?.[source] ? [{ source: source as SourceName, changed: changes[source]! }] : []));
  const report: ReevalReport = { candidates: [], undated: [], rowsChecked: 0, latestSourceChange: null };
  for (const app of apps) {
    if (!states.includes(app.state)) continue;
    report.rowsChecked++;
    const { evaluated, evaluatedFrom } = rowEvaluationDate(app, events);
    if (!evaluated) { report.undated.push(app); continue; }
    const changedSince = present.filter((s) => s.changed > evaluated)
      .sort((a, b) => b.changed.localeCompare(a.changed) || SOURCE_NAMES.indexOf(a.source) - SOURCE_NAMES.indexOf(b.source));
    if (changedSince.length) report.candidates.push({ app, evaluated, evaluatedFrom, changedSince });
  }
  report.candidates.sort((a, b) => a.evaluated.localeCompare(b.evaluated) || (b.app.score ?? 0) - (a.app.score ?? 0));
  report.latestSourceChange = present.reduce<ReevalReport["latestSourceChange"]>((max, s) => (!max || s.changed > max.changed ? s : max), null);
  return report;
}
