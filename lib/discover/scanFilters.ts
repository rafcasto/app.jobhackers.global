// Discover's scan filters: career-ops' `location_filter`, `max_posting_age_days`, `salary_filter`, `workplace_filter` and
// `employment_type_filter` and `skip_tiers` (portals.yml), applied with
// career-ops' own code (./careerops/, vendored by scripts/sync-careerops.mjs). Only the config is built here, the way
// onboard-write.mjs builds it from the onboarding answers: countries go under both `always_allow` and `allow`, cities
// under `allow` only, and a work arrangement ("Remote", "Hybrid") is not a place, so it never goes in. `block` is the
// portals.yml tier onboarding leaves for the member to add.
//
// Portals › Scan filters holds the answers. A field the member leaves empty follows Targets, live — never a copy that
// goes stale (`targetDefaults`): countries are Visa status › Authorized in, cities the Location city (only alongside
// countries, so a city never narrows a search that had no place limit), skip levels the ones below the Targets level,
// the salary floor the Compensation minimum. "Anywhere" in countries turns the place limit off; "None" in skip levels
// skips nothing. The age limit is onboarding's default of 45 days.

import { buildLocationFilter, buildPostingAgeFilter } from "./careerops/location-filter.mjs";
import { buildEmploymentTypeFilter, buildSalaryFilter, buildWorkplaceFilter } from "./careerops/job-filters.mjs";
import { normalizeWorkplaceType } from "./careerops/upstream/providers/_workplace-type.mjs";
import { normalizeEmploymentType } from "./careerops/upstream/providers/_employment-type.mjs";
import { parseAnnualCompensation } from "./careerops/upstream/providers/_salary-text.mjs";
import { classifyTier } from "./careerops/classify-tier.mjs";
import type { JobSalary } from "../posting/ats";
import { DEFAULT_MAX_AGE_DAYS, NOT_A_PLACE } from "./careerops/onboard.mjs";
import type { SectionValues, Workbook } from "../pipeline/types";
import { cityOf, targetLocations } from "../compass/location";
import { cvYears } from "../compass/cvYears";

export const SCAN_FILTERS_SECTION = "scan-filters";
/** Portals › Salary, workplace & job type: salary_filter, workplace_filter, employment_type_filter. */
export const JOB_FILTERS_SECTION = "job-filters";
/** The switch's stored values. Anything but "off" (an older save without the field included) is on. */
export const ELIGIBILITY_ON = "on", ELIGIBILITY_OFF = "off";
export { DEFAULT_MAX_AGE_DAYS };

export interface LocationFilterConfig { always_allow?: string[]; allow?: string[]; block?: string[]; block_hard?: string[] }
/** portals.yml salary_filter (min + currency), workplace_filter and employment_type_filter (allow; unknown passes). */
export interface SalaryFilterConfig { min: number; currency: string }
export interface AllowFilterConfig { allow: string[] }
export interface ScanFilterConfig {
  /** null: no places given, so every location passes, as with no `location_filter` block in portals.yml. */
  location_filter: LocationFilterConfig | null;
  /** 0: off. */
  max_posting_age_days: number;
  /** Entries left out because they aren't places (onboard-write.mjs refuses them). */
  notPlaces: string[];
  /**
   * career-ops' country_eligibility_filter (lib/discover/eligibility.ts): hide roles whose description restricts them
   * away from the countries above. On unless the member turns it off — to look at roles they'd need work rights for.
   */
  eligibility: boolean;
  /** True while the section has never been saved: the values are the defaults above. */
  defaults: boolean;
  /** null: off. `fromCompensation`: the floor is Targets › Compensation's minimum, the member didn't set one here. */
  salary_filter: (SalaryFilterConfig & { fromCompensation: boolean }) | null;
  workplace_filter: AllowFilterConfig | null;
  employment_type_filter: AllowFilterConfig | null;
  /** portals.yml skip_tiers: the title levels to drop ([] off). */
  skip_tiers: Tier[];
  /** Which values came from Targets because the member left the field empty. */
  fromTargets?: { countries: boolean; cities: boolean; skip_tiers: boolean };
}

/** classify-tier.mjs's tiers. A plain title ("Data Analyst") reads as mid, so skipping mid skips most roles. */
export const TIERS = ["intern", "entry", "mid", "senior"] as const;
export type Tier = (typeof TIERS)[number];
/** Words members write for a tier ("Junior", "Graduate") as well as upstream's names. */
const TIER_WORDS: Record<string, Tier> = { intern: "intern", internship: "intern", entry: "entry", "entry level": "entry", "entry-level": "entry", junior: "entry", graduate: "entry", mid: "mid", "mid level": "mid", "mid-level": "mid", senior: "senior" };

const lines = (v: string | undefined) => (v ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
const blank = (v: string | undefined) => !(v ?? "").trim();
/** Written in Countries: no place limit, and nothing taken from Targets. */
export const ANYWHERE = /^anywhere$/i;
/** Written in Skip levels: skip nothing, and nothing taken from Targets. */
const NO_TIERS = /^(none|no|off|0)$/i;


/** The levels below the member's own (Targets › Level), read the way a title is. Never mid: a plain title reads as mid. */
export function tiersBelow(level: string | undefined): Tier[] {
  if (blank(level)) return [];
  const t = classifyTier(level!.trim()) as Tier;
  // A level with no level word ("Manager", "Analyst") reads as mid only by default — skip nothing on a guess.
  if (t === "mid" && !/\b(mid|intermediate|ii|l4|l5)\b/i.test(level!)) return [];
  return t === "senior" ? ["intern", "entry"] : t === "mid" ? ["intern"] : [];
}
const TIER_LABEL: Record<Tier, string> = { intern: "Intern", entry: "Entry", mid: "Mid", senior: "Senior" };

/** What an empty filter field reads from Targets, per section and field, with where it came from — for the scan and for the placeholder. */
export interface Inherited { value: string; from: string }
export function targetDefaults(workbook: Workbook | null | undefined): Record<string, Record<string, Inherited>> {
  const countries = lines(workbook?.["work-rights"]?.authorizedIn).filter((p) => !NOT_A_PLACE.test(p));
  // Each Targets location's city ("Auckland, New Zealand" → "Auckland"), so a job that names only its city still matches.
  const cities = [...new Set(targetLocations(workbook).map(cityOf).filter((c) => c && !NOT_A_PLACE.test(c)))];
  const tiers = tiersBelow(workbook?.seniority?.seniority);
  const floor = (workbook?.salary?.floor ?? "").trim();
  const currency = (workbook?.salary?.currency ?? "").trim();
  const scan: Record<string, Inherited> = {}, jobs: Record<string, Inherited> = {};
  if (countries.length) scan.countries = { value: countries.join("\n"), from: "Targets › Visa status › Authorized in" };
  if (cities.length) scan.cities = { value: cities.join("\n"), from: "Targets › Location" };
  if (tiers.length) jobs.skipTiers = { value: tiers.map((t) => TIER_LABEL[t]).join("\n"), from: `Targets › Level (${workbook!.seniority!.seniority!.trim()})` };
  if (floor) jobs.salaryMin = { value: [floor, currency].filter(Boolean).join(" "), from: "Targets › Compensation › Minimum" };
  const fromCv = cvYears(workbook?.["master-cv"]?.cv);
  const description: Record<string, Inherited> = fromCv ? { years: { value: String(fromCv.years), from: `CV (experience since ${fromCv.since})` } } : {};
  return { [SCAN_FILTERS_SECTION]: scan, [JOB_FILTERS_SECTION]: jobs, "description-filters": description };
}

/**
 * The section's values as the scan applies them: what the member wrote, and for each field left empty, Targets
 * (`targetDefaults`). `saved` is only what the member wrote — the editor shows that, with Targets as the placeholder.
 */
export function scanFilterValues(workbook: Workbook | null | undefined): { values: SectionValues; saved: SectionValues; defaults: boolean; fromTargets: { countries: boolean; cities: boolean } } {
  const stored = workbook?.[SCAN_FILTERS_SECTION];
  const saved: SectionValues = stored ?? {};
  const inherit = targetDefaults(workbook)[SCAN_FILTERS_SECTION];
  const fromCountries = blank(saved.countries) && !!inherit.countries;
  const countries = fromCountries ? inherit.countries.value : saved.countries ?? "";
  const hasCountries = lines(countries).some((p) => !NOT_A_PLACE.test(p));
  const fromCities = blank(saved.cities) && hasCountries && !!inherit.cities;
  return {
    values: { countries, cities: fromCities ? inherit.cities.value : saved.cities ?? "", block: saved.block ?? "", blockHard: saved.blockHard ?? "", maxAgeDays: stored ? saved.maxAgeDays ?? "" : String(DEFAULT_MAX_AGE_DAYS), eligibility: stored ? saved.eligibility ?? "" : ELIGIBILITY_ON },
    saved, defaults: !stored, fromTargets: { countries: fromCountries, cities: fromCities },
  };
}

export function scanFilterConfig(workbook: Workbook | null | undefined): ScanFilterConfig {
  const { values, defaults, fromTargets } = scanFilterValues(workbook);
  const jobs = workbook?.[JOB_FILTERS_SECTION] ?? {};
  const notPlaces: string[] = [];
  const places = (v: string | undefined) => lines(v).filter((p) => (ANYWHERE.test(p) ? false : NOT_A_PLACE.test(p) ? (notPlaces.push(p), false) : true));
  const countries = places(values.countries), cities = places(values.cities), block = lines(values.block), blockHard = lines(values.blockHard);
  const skipFromTargets = blank(jobs.skipTiers);
  const tierLines = skipFromTargets ? tiersBelow(workbook?.seniority?.seniority) : lines(jobs.skipTiers).some((l) => NO_TIERS.test(l)) ? [] : lines(jobs.skipTiers);
  const lf: LocationFilterConfig = {};
  if (countries.length) lf.always_allow = countries;
  if (countries.length || cities.length) lf.allow = [...countries, ...cities];
  if (block.length) lf.block = block;
  if (blockHard.length) lf.block_hard = blockHard;
  const age = values.maxAgeDays?.trim() ? Number(values.maxAgeDays.trim()) : DEFAULT_MAX_AGE_DAYS;
  return {
    location_filter: Object.keys(lf).length ? lf : null, max_posting_age_days: Number.isInteger(age) && age >= 0 ? age : DEFAULT_MAX_AGE_DAYS, eligibility: values.eligibility !== ELIGIBILITY_OFF, notPlaces, defaults,
    salary_filter: salaryConfig(jobs.salaryMin, workbook), workplace_filter: allowConfig(jobs.workplace, normalizeWorkplaceType), employment_type_filter: allowConfig(jobs.employment, normalizeEmploymentType),
    skip_tiers: [...new Set(tierLines.map((l) => TIER_WORDS[l.toLowerCase()]).filter((t): t is Tier => !!t))],
    fromTargets: { ...fromTargets, skip_tiers: skipFromTargets && tierLines.length > 0 },
  };
}

/** A written amount ("160,000", "160k") as a number, or NaN. */
function amount(v: string | undefined): number {
  const s = (v ?? "").trim();
  if (!s) return NaN;
  if (/^\d+$/.test(s)) return Number(s);
  const p = parseAnnualCompensation(s) as { min: number } | null;
  return p ? p.min : NaN;
}

/**
 * The salary floor: what the member wrote here ("0" turns it off), else Targets › Compensation's walk-away minimum and
 * its currency — the same number the evaluation's hard gate uses, so a scan doesn't feed triage roles it would fail.
 */
function salaryConfig(written: string | undefined, workbook: Workbook | null | undefined): ScanFilterConfig["salary_filter"] {
  const here = amount(written);
  const fromCompensation = !Number.isFinite(here);
  const min = fromCompensation ? amount(workbook?.salary?.floor) : here;
  if (!Number.isFinite(min) || min <= 0) return null;
  const currency = (workbook?.salary?.currency ?? "").trim().toUpperCase().match(/\b[A-Z]{3}\b/)?.[0] ?? "";
  return { min, currency, fromCompensation };
}

/** One type per line, career-ops' names or the member's ("On-site", "Contract"); none known: off. */
function allowConfig(v: string | undefined, normalize: (x: unknown) => string | undefined): AllowFilterConfig | null {
  // "On site" reads as on-site; the employment normaliser already takes labels like "Full time" or "Contractor".
  const allow = [...new Set(lines(v).map((l) => normalize(l) ?? normalize(l.replace(/\s+/g, "-"))).filter((x): x is string => !!x))];
  return allow.length ? { allow } : null;
}

export type ScanVerdict = "pass" | "location" | "eligibility" | "level" | "workplace" | "employment" | "salary" | "age";
export interface ScanJob { title: string; url: string; location: string; postedAt: string | null; restricted?: string; salary?: JobSalary; workplaceType?: string; employmentType?: string }

/** What each filter hid, as the member reads it. */
export const HIDDEN_LABELS: Record<Exclude<ScanVerdict, "pass">, string> = { location: "elsewhere", eligibility: "restricted to other countries", level: "at a level you skip", workplace: "not your workplace type", employment: "not your job type", salary: "below your pay floor", age: "older" };
export type HiddenCounts = Record<Exclude<ScanVerdict, "pass">, number>;
export const noneHidden = (): HiddenCounts => ({ location: 0, eligibility: 0, level: 0, workplace: 0, employment: 0, salary: 0, age: 0 });
export const hiddenTotal = (h: HiddenCounts) => Object.values(h).reduce((a, b) => a + b, 0);
/** "3 elsewhere, 2 below your pay floor" — the non-zero counts. */
export const hiddenLine = (h: HiddenCounts) => (Object.keys(HIDDEN_LABELS) as (keyof HiddenCounts)[]).filter((k) => h[k] > 0).map((k) => `${h[k]} ${HIDDEN_LABELS[k]}`).join(", ");

/**
 * One verdict per job: the location filter, the country-eligibility flag, skip_tiers on the title, then the job-field filters (workplace,
 * employment type, salary — career-ops' own predicates; a job whose source says nothing passes each), then the posting age.
 */
export function makeScanFilter(config: ScanFilterConfig, now = Date.now()): (job: ScanJob) => ScanVerdict {
  const location = buildLocationFilter(config.location_filter);
  const age = buildPostingAgeFilter(config.max_posting_age_days, now);
  const workplace = buildWorkplaceFilter(config.workplace_filter);
  const employment = buildEmploymentTypeFilter(config.employment_type_filter);
  const salary = buildSalaryFilter(config.salary_filter ? { min: config.salary_filter.min, currency: config.salary_filter.currency } : null);
  const skip = new Set<string>(config.skip_tiers ?? []);
  return (job) => {
    if (!location(job.location ?? "", job.url ?? "", job.title ?? "", undefined)) return "location";
    if (config.eligibility && job.restricted) return "eligibility";
    if (skip.size && skip.has(classifyTier(job.title ?? ""))) return "level";
    if (!workplace(job.workplaceType)) return "workplace";
    if (!employment(job.employmentType)) return "employment";
    if (!salary(job.salary ?? null)) return "salary";
    const posted = job.postedAt ? Date.parse(job.postedAt) : NaN;
    if (!age(Number.isFinite(posted) ? posted : undefined, undefined)) return "age";
    return "pass";
  };
}
