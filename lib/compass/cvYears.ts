// Years of experience read out of cv.md, with no model: the span of the dates under the experience section — the
// earliest start to the latest end ("Present" is now). Overlaps and gaps aren't netted out, so it is a career length, not
// a sum of jobs; the member's own number in Portals › Description filters always wins. career-ops keeps this as
// profile.yml `candidate.years_of_experience`, the number its experience_filter reads.

const EXPERIENCE = /^##\s+(work\s+)?(experience|employment|career|professional\s+experience|work\s+history)\b/i;
const YEAR = /\b(19[5-9]\d|20\d\d)\b/g;
const NOW = /\b(present|current|now|today|ongoing|actualidad|presente|heute)\b/i;

/** The experience section's lines: from its `## ` heading to the next one (the whole CV when there is no such heading). */
function experienceLines(cv: string): string[] {
  const lines = cv.split("\n");
  const at = lines.findIndex((l) => EXPERIENCE.test(l.trim()));
  if (at === -1) return [];
  const end = lines.findIndex((l, i) => i > at && /^##\s/.test(l.trim()));
  return lines.slice(at + 1, end === -1 ? undefined : end);
}

/** Whole years from the first start to the last end in the CV's experience, or null when it names no dates. */
export function cvYears(cv: string | undefined, now = new Date()): { years: number; since: number } | null {
  const thisYear = now.getFullYear();
  const years: number[] = [];
  for (const line of experienceLines(cv ?? "")) {
    // Bullets carry outcomes ("grew revenue 2019→2021"), not tenure: only date lines and headings count.
    if (/^\s*[-*]\s/.test(line)) continue;
    const found = [...line.matchAll(YEAR)].map((m) => Number(m[1])).filter((y) => y <= thisYear);
    if (!found.length) continue;
    years.push(...found);
    if (NOW.test(line)) years.push(thisYear);
  }
  if (!years.length) return null;
  const since = Math.min(...years), until = Math.max(...years);
  const span = until - since;
  return span >= 0 && span <= 60 ? { years: span, since } : null;
}
