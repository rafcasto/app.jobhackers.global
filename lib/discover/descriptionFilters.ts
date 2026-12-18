// The scan filters that read a role's DESCRIPTION: career-ops' `content_filter`, `visa_filter` and `experience_filter`
// (portals.yml), applied with career-ops' own code (./careerops/jd-filters.mjs, jd-years.mjs — vendored by
// scripts/sync-careerops.mjs). Upstream runs them on the description a provider returns, or (experience) on the JD it
// fetches; here they run on the text triage reads — the fetched ad, or the browser's copy — after it is read and before
// the model call, so a role they drop costs no tokens. Only on a scan's roles (lib/server/scoreRoles.ts): a role the
// member adds to the inbox themself is never filtered.
//
// Portals › Description filters holds the answers. Every one is off until the member sets it — except the years: left
// empty, they are read from cv.md's experience dates (lib/compass/cvYears.ts), so each role is marked "yrs: 3-5" without
// the member typing their career length a second time. Marking only, unless they switched above-band roles off.

import { buildContentFilter, buildVisaFilter } from "./careerops/jd-filters.mjs";
import { classifyYears, formatYearsSegment, parseYearsRequirement, resolveExperienceFilter } from "./careerops/jd-years.mjs";
import type { Workbook } from "../pipeline/types";
import { cvYears } from "../compass/cvYears";

export const DESCRIPTION_FILTERS_SECTION = "description-filters";
/** The "Show …" switches: on (or never saved) keeps the roles, "off" hides them. */
const hides = (v: string | undefined) => (v ?? "").trim() === "off";
const lines = (v: string | undefined) => (v ?? "").split("\n").map((l) => l.trim()).filter(Boolean);

export interface DescriptionFilterConfig {
  /** portals.yml content_filter: null when both lists are empty. */
  content_filter: { positive: string[]; negative: string[] } | null;
  /** portals.yml visa_filter: null when off. */
  visa_filter: { enabled: true; require_mention: boolean } | null;
  /** portals.yml experience_filter: null when no years are given. `label` keeps every role and marks it; `drop` hides above-band ones. */
  experience_filter: { enabled: true; years: number; stretch_years: number; action: "label" | "drop" } | null;
  /** The years came from the CV, the member left the field empty. */
  yearsFromCv?: boolean;
}

export function descriptionFilterConfig(workbook: Workbook | null | undefined): DescriptionFilterConfig {
  const v = workbook?.[DESCRIPTION_FILTERS_SECTION] ?? {};
  const positive = lines(v.contentPositive), negative = lines(v.contentNegative);
  const noRefusals = hides(v.visaRefusals), onlyMentions = hides(v.visaUnstated);
  const fromCv = !v.years?.trim() ? cvYears(workbook?.["master-cv"]?.cv) : null;
  const years = v.years?.trim() ? Number(v.years.trim()) : fromCv ? fromCv.years : NaN;
  const stretch = v.stretchYears?.trim() ? Number(v.stretchYears.trim()) : 1;
  return {
    content_filter: positive.length || negative.length ? { positive, negative } : null,
    visa_filter: noRefusals || onlyMentions ? { enabled: true, require_mention: onlyMentions } : null,
    experience_filter: Number.isFinite(years) && years >= 0 && years <= 60
      ? { enabled: true, years, stretch_years: Number.isFinite(stretch) && stretch >= 0 ? stretch : 1, action: hides(v.aboveBand) ? "drop" : "label" }
      : null,
    ...(fromCv ? { yearsFromCv: true } : {}),
  };
}

/**
 * What a scan applies now that Description filters is no longer a section the member edits: none of its stored
 * answers (content, visa, years, stretch, above-band) — only the years read from the CV, to mark each role "yrs: …"
 * without hiding any. A member's old settings stay in the workbook, unread.
 */
export function scanDescriptionFilterConfig(workbook: Workbook | null | undefined): DescriptionFilterConfig {
  return descriptionFilterConfig({ ...(workbook ?? {}), [DESCRIPTION_FILTERS_SECTION]: {} });
}

export type DescriptionVerdict = "pass" | "content" | "visa" | "years";
/** What each filter hid, as the member reads it. */
export const DESCRIPTION_LABELS: Record<Exclude<DescriptionVerdict, "pass">, string> = { content: "missing your description keywords", visa: "no visa sponsorship", years: "above your experience" };

/**
 * One verdict per description, in upstream's order (content, visa, then the experience band), plus the `yrs:` segment
 * upstream writes on the pipeline row whenever experience_filter is on ("yrs: 5+ above band", "yrs: none stated").
 * A filter whose config is invalid upstream (it would exit the scanner) is left off rather than guessed.
 */
export function makeDescriptionFilter(config: DescriptionFilterConfig): (text: string) => { verdict: DescriptionVerdict; years?: string } {
  let content: (d: string) => boolean = () => true;
  try { if (config.content_filter) content = buildContentFilter(config.content_filter) as (d: string) => boolean; } catch { /* off */ }
  const visa = buildVisaFilter(config.visa_filter) as (d: string) => boolean;
  const band = resolveExperienceFilter(config.experience_filter, undefined) as { enabled: boolean; years?: number; stretchYears?: number; action?: string };
  return (text) => {
    if (!content(text)) return { verdict: "content" };
    if (!visa(text)) return { verdict: "visa" };
    if (!band.enabled) return { verdict: "pass" };
    const req = parseYearsRequirement(text);
    const v = classifyYears(req, { years: band.years!, stretchYears: band.stretchYears! }) as "in" | "out" | "unknown";
    const years = formatYearsSegment(req, v) as string;
    return { verdict: v === "out" && band.action === "drop" ? "years" : "pass", years };
  };
}
