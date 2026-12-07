import { classifySkillGaps, diagnoseCoverage, diagnoseExtraction, extractJdSkills, splitSkillsSection } from "./careerops/skills/jd-skill-gap.mjs";

// career-ops' jd-skill-gap.mjs (modes/pdf.md Step 4): before a CV is drafted, the posting's explicit requirements are
// classified against the CV — already a named skill, shown in the resume's prose, or a real gap — with no model call.
// Upstream's own extractor, classifier and diagnoses (vendored) do the work; this runs them on the row's archived JD
// and the member's CV, and writes the --summary block the pdf mode reads.

export interface SkillGapCheck {
  jdSkills: string[];
  existing: string[];
  supportedByResume: string[];
  gap: string[];
  /** Nothing was classified: the empty buckets mean "not checked", never "no gaps". */
  lowConfidence: { reason: "empty-jd" | "no-requirements-section" | "no-skill-candidates"; message: string } | null;
  /** Requirement lines the extractor could not read. */
  partialCoverage: { reason: string; unreadLines: string[]; message: string } | null;
  /** No skills heading recognized in the CV, so nothing can be "already in Skills". */
  noSkillsSection: boolean;
}

export function skillGapCheck(jd: string, cv: string): SkillGapCheck {
  const jdSkills = extractJdSkills(jd) as string[];
  const r = classifySkillGaps(jdSkills, cv) as { existing: string[]; supportedByResume: string[]; gap: string[] };
  return {
    jdSkills, ...r,
    lowConfidence: diagnoseExtraction(jd, jdSkills) as SkillGapCheck["lowConfidence"],
    partialCoverage: diagnoseCoverage(jd) as SkillGapCheck["partialCoverage"],
    noSkillsSection: !(splitSkillsSection(cv) as { namedSkillsText: string }).namedSkillsText.trim(),
  };
}

/** The CLI's --summary output, as the pdf mode expects to read it in Step 4. */
export function skillGapSummary(c: SkillGapCheck): string {
  const out = [
    "JD Skill-Gap Check",
    "─".repeat(40),
    `JD skills found: ${c.jdSkills.length}`,
    `  ✅ Already in Skills section:   ${c.existing.join(", ") || "(none)"}`,
    `  📝 Mentioned in resume prose:   ${c.supportedByResume.join(", ") || "(none)"}`,
    `  ⚠️  Real gaps (not found anywhere): ${c.gap.join(", ") || "(none)"}`,
  ];
  if (c.noSkillsSection) out.push("", '  ℹ️  No skills section recognized in cv.md (a heading containing "Skills" or "Competencies", or a top-level', '     "Tools" / "Technologies" / "Tech Stack" heading), so nothing can be "already in Skills section".');
  if (c.lowConfidence) out.push("", "  🚨 LOW CONFIDENCE: this is not a clean result.", `     ${c.lowConfidence.message}`, `     (reason: ${c.lowConfidence.reason})`);
  if (c.partialCoverage) out.push("", "  ℹ️  PARTIAL COVERAGE: not every requirement was checked.", `     ${c.partialCoverage.message}`, ...c.partialCoverage.unreadLines.map((l) => `       - ${l}`));
  return out.join("\n");
}
