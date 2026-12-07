import type { Application, Workbook } from "./types";
import { SECTIONS } from "../compass/sections";
import { SCHEMA_VERSION, aggregateGaps, companyKey, extractSkills, knownSkillsText, parseReportGaps } from "./careerops/skills/upskill-core.mjs";
import { rankSkipBlockers } from "./careerops/skills/skip-blockers.mjs";

// career-ops' skill-gap map (upskill.mjs analyze(), behind web /api/upskill): which skills keep costing you roles,
// weighted so a 2.1/5 report counts for more than a 4.5/5 one, minus the skills your CV and profile already show — and
// the requirements behind your last skips (skip-blockers.mjs). Upstream reads the tracker, each linked report and
// cv.md / config/profile.yml from disk; here the rows carry the reports, the workbook carries the CV and the profile.
// Everything after the reading is upstream's own code (vendored verbatim). Never writes: nothing is added to the CV.

/** upskill.mjs's default --min-reports. */
export const MIN_REPORTS = 5;

/** The profile's sections as one document — JSON is YAML, so upstream's yamlValueText walks it as it walks profile.yml. */
export function profileText(workbook: Workbook | null | undefined): string {
  if (!workbook) return "";
  const keys = SECTIONS.filter((s) => s.page === "narrative" || s.page === "true-north").map((s) => s.key);
  const profile = Object.fromEntries(keys.filter((k) => workbook[k]).map((k) => [k, workbook[k]]));
  return Object.keys(profile).length ? JSON.stringify(profile) : "";
}

/** analyze(minReports): the same JSON upstream prints, with `appIds` beside report numbers so the page can link rows. */
export function analyzeSkillGaps(apps: Application[], workbook: Workbook | null | undefined, minReports = MIN_REPORTS) {
  const withReport = apps.filter((a) => typeof a.report === "string" && a.report.trim());
  const companyNames = new Set(apps.map((a) => companyKey(a.company)).filter((n: string) => n && n !== "?"));
  let reportsWithMachineSummary = 0;
  const appIds: Record<string, string> = {};
  const parsedReports = withReport.map((a, i) => {
    const { score, gapText, hasMachineSummary, requirements } = parseReportGaps(a.report);
    if (hasMachineSummary) reportsWithMachineSummary += 1;
    // A row with no report number still needs one to be told apart in upstream's lists; negative never collides.
    const num = typeof a.reportNum === "number" ? a.reportNum : -(i + 1);
    appIds[String(num)] = a.id;
    return { num, score: typeof a.score === "number" && Number.isFinite(a.score) ? a.score : score, gapText, date: a.stateAt ?? a.discoveredAt ?? "", state: a.state, requirements };
  });

  const scoredCount = parsedReports.filter((r) => Number.isFinite(r.score)).length;
  if (scoredCount < minReports) {
    return { error: `Not enough data: ${scoredCount}/${minReports} scored reports. Evaluate more offers and come back.`, current: scoredCount, threshold: minReports, appIds };
  }

  const knownSkills: Set<string> = extractSkills(knownSkillsText(workbook?.["master-cv"]?.cv ?? "", profileText(workbook)));
  const { gaps, excludedAsKnown, excludedAsCompanyName, totalLowFit } = aggregateGaps(parsedReports, knownSkills, companyNames);
  return {
    schema_version: SCHEMA_VERSION,
    metadata: {
      reportsLinked: withReport.length, reportsRead: withReport.length, reportsWithMachineSummary, reportsScored: scoredCount,
      lowFitReports: totalLowFit, lowFitScoreThreshold: 4.0, knownSkillCount: knownSkills.size, trackedCompanyCount: companyNames.size,
    },
    gaps, excludedAsKnown, excludedAsCompanyName,
    knownSkills: [...knownSkills].sort(),
    skipBlockers: rankSkipBlockers(parsedReports),
    appIds,
  };
}
