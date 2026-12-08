import { phraseIn, tokens } from "../search/archetypes";

// career-ops' filter-audit.mjs: what your title filter is actually doing. Upstream replays scan.mjs's
// matchedTitleKeywords() over scan-history.tsv; the app's scan matches titles with its own word matcher
// (lib/search/archetypes.ts phraseIn — every word of a keyword, in any order), so the replay uses that, over the
// postings the scan kept (Discover's candidates). The rest is upstream's audit(), step for step: `unique` — how many
// postings a keyword is the ONLY one to catch — is the metric that matters; dead keywords never match, redundant ones
// only ever match alongside another, noisy ones admit at least five postings that score under 2.5 on average.

export interface AuditRow { title: string; url?: string; score?: number | null }
export interface KeywordStat { keyword: string; hits: number; unique: number; scored: number; avgScore: number | null; examples: string[] }
export interface FilterAudit { offers: number; keywords: number; duplicates: string[]; unmatchedRows: number; dead: string[]; redundant: string[]; noisy: KeywordStat[]; rows: KeywordStat[] }

/** dedupePositives: keywords that compile to the same matcher are one keyword; the first spelling is kept. */
function dedupePositives(list: string[]): { positives: string[]; duplicates: string[] } {
  const byKey = new Map<string, string>(), duplicates: string[] = [];
  for (const k of list) {
    if (!k.trim()) continue;
    const key = tokens(k).slice().sort().join(" ");
    if (!key) continue;
    if (byKey.has(key)) duplicates.push(k); else byKey.set(key, k);
  }
  return { positives: [...byKey.values()], duplicates };
}

export function auditTitleFilter(positive: string[], history: AuditRow[]): FilterAudit {
  const { positives, duplicates } = dedupePositives(positive);
  const stats = new Map(positives.map((k) => [k, { keyword: k, hits: 0, unique: 0, scored: 0, scoreSum: 0, examples: [] as string[] }]));
  let unmatched = 0;
  for (const row of history) {
    const t = new Set(tokens(row.title));
    const hit = positives.filter((k) => phraseIn(k, t));
    // In the history but matched nothing: the filter changed since this posting was kept.
    if (hit.length === 0) { unmatched++; continue; }
    for (const k of hit) {
      const s = stats.get(k)!;
      s.hits++;
      if (hit.length === 1) s.unique++;
      if (typeof row.score === "number") { s.scored++; s.scoreSum += row.score; }
      if (s.examples.length < 3) s.examples.push(row.title);
    }
  }
  const rows: KeywordStat[] = [...stats.values()].map(({ scoreSum, ...s }) => ({ ...s, avgScore: s.scored ? Number((scoreSum / s.scored).toFixed(2)) : null }))
    .sort((a, b) => b.unique - a.unique || b.hits - a.hits || a.keyword.localeCompare(b.keyword));
  return {
    offers: history.length, keywords: positives.length, duplicates, unmatchedRows: unmatched,
    dead: rows.filter((r) => r.hits === 0).map((r) => r.keyword),
    redundant: rows.filter((r) => r.hits > 0 && r.unique === 0).map((r) => r.keyword),
    noisy: rows.filter((r) => r.hits >= 5 && r.avgScore !== null && r.avgScore < 2.5),
    rows,
  };
}
