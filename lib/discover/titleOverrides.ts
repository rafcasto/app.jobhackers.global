// career-ops' `title_filter_overrides` (portals.yml): for named companies, extra title keywords on top of the title
// filter — a wider net for those companies only, so the global filter stays narrow for everyone else. As upstream
// (scan.mjs buildTitleFilterWithOverrides): additive, never a replacement; the global negatives still drop a title the
// extra keywords would keep; companies are matched literally (case, spaces and punctuation aside), no fuzzy matching.
// Upstream matches the ATS tenant slug; here a company is the name on its Tracked companies line, or the employer a
// job board names. Matching uses the app's title matcher (lib/search/archetypes.ts), word by word, like the rest.
//
// Every scan engine returns all of a board's jobs with a `matches` flag, so the widening happens where a scan's
// matched jobs are picked (lib/server/scan.ts, lib/extension/discoverMap.ts) — no change to the extension.
//
// Portals › Title filter overrides holds one rule per line: `Company, Other company: Extra title, Extra title`.

import { matchTitle } from "../search/archetypes";
import type { Workbook } from "../pipeline/types";

export const TITLE_OVERRIDES_SECTION = "title-overrides";
export interface TitleOverride { companies: string[]; positive_extra: string[] }
/** A widener: does this title pass for any of these companies' extra keywords (and the global negatives)? */
export type TitleWidener = (title: string, ...companies: (string | undefined)[]) => boolean;

const RULES_MAX = 30, ITEMS_MAX = 30, ITEM_MAX = 120;
const companyKey = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "");
const items = (s: string) => s.split(/[,;]/).map((x) => x.trim().replace(/\s+/g, " ").slice(0, ITEM_MAX)).filter(Boolean).slice(0, ITEMS_MAX);

/** The section's lines as rules, and the lines that aren't one (no colon, or nothing on a side). */
export function parseTitleOverrides(text: string | undefined): { overrides: TitleOverride[]; invalid: string[] } {
  const overrides: TitleOverride[] = [], invalid: string[] = [];
  for (const line of (text ?? "").split("\n").map((l) => l.trim()).filter(Boolean)) {
    const i = line.indexOf(":");
    const companies = i > 0 ? items(line.slice(0, i)) : [], positive_extra = i > 0 ? items(line.slice(i + 1)) : [];
    if (companies.length && positive_extra.length) overrides.push({ companies, positive_extra }); else invalid.push(line);
  }
  return { overrides: overrides.slice(0, RULES_MAX), invalid };
}

export function titleOverridesFrom(workbook: Workbook | null | undefined): TitleOverride[] {
  return parseTitleOverrides(workbook?.[TITLE_OVERRIDES_SECTION]?.overrides).overrides;
}

/** Rules from a request body — anything malformed is dropped, never thrown. */
export function cleanTitleOverrides(v: unknown): TitleOverride[] {
  if (!Array.isArray(v)) return [];
  const strs = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string").flatMap(items).slice(0, ITEMS_MAX) : []);
  return v.map((r) => ({ companies: strs((r as TitleOverride | null)?.companies), positive_extra: strs((r as TitleOverride | null)?.positive_extra) }))
    .filter((r) => r.companies.length && r.positive_extra.length).slice(0, RULES_MAX);
}

/** null when there are no rules, so callers skip the work. */
export function makeTitleWidener(overrides: TitleOverride[], exclude: string[]): TitleWidener | null {
  const extra = new Map<string, string[]>();
  for (const r of overrides) for (const c of r.companies) {
    const k = companyKey(c); if (k) extra.set(k, [...(extra.get(k) ?? []), ...r.positive_extra]);
  }
  if (!extra.size) return null;
  return (title, ...companies) => {
    const keywords = [...new Set(companies.flatMap((c) => (c ? extra.get(companyKey(c)) ?? [] : [])))];
    return keywords.length > 0 && matchTitle(title, keywords, exclude).matches;
  };
}
