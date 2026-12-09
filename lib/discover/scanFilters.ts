// Discover's scan filters: career-ops' `location_filter` and `max_posting_age_days` (portals.yml), applied with
// career-ops' own code (./careerops/, vendored by scripts/sync-careerops.mjs). Only the config is built here, the way
// onboard-write.mjs builds it from the onboarding answers: countries go under both `always_allow` and `allow`, cities
// under `allow` only, and a work arrangement ("Remote", "Hybrid") is not a place, so it never goes in. `block` is the
// portals.yml tier onboarding leaves for the member to add.
//
// Portals › Scan filters holds the answers. Until the member saves that section, the countries
// are their Work rights › Authorised to work in, and the age limit is onboarding's default of 45 days.

import { buildLocationFilter, buildPostingAgeFilter } from "./careerops/location-filter.mjs";
import { DEFAULT_MAX_AGE_DAYS, NOT_A_PLACE } from "./careerops/onboard.mjs";
import type { SectionValues, Workbook } from "../pipeline/types";

export const SCAN_FILTERS_SECTION = "scan-filters";
/** The switch's stored values. Anything but "off" (an older save without the field included) is on. */
export const ELIGIBILITY_ON = "on", ELIGIBILITY_OFF = "off";
export { DEFAULT_MAX_AGE_DAYS };

export interface LocationFilterConfig { always_allow?: string[]; allow?: string[]; block?: string[] }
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
}

const lines = (v: string | undefined) => (v ?? "").split("\n").map((l) => l.trim()).filter(Boolean);

/** The section's values: what the member saved, or the defaults until they have. */
export function scanFilterValues(workbook: Workbook | null | undefined): { values: SectionValues; defaults: boolean } {
  const saved = workbook?.[SCAN_FILTERS_SECTION];
  if (saved) return { values: saved, defaults: false };
  return { values: { countries: lines(workbook?.["work-rights"]?.authorizedIn).join("\n"), cities: "", block: "", maxAgeDays: String(DEFAULT_MAX_AGE_DAYS), eligibility: ELIGIBILITY_ON }, defaults: true };
}

export function scanFilterConfig(workbook: Workbook | null | undefined): ScanFilterConfig {
  const { values, defaults } = scanFilterValues(workbook);
  const notPlaces: string[] = [];
  const places = (v: string | undefined) => lines(v).filter((p) => (NOT_A_PLACE.test(p) ? (notPlaces.push(p), false) : true));
  const countries = places(values.countries), cities = places(values.cities), block = lines(values.block);
  const lf: LocationFilterConfig = {};
  if (countries.length) lf.always_allow = countries;
  if (countries.length || cities.length) lf.allow = [...countries, ...cities];
  if (block.length) lf.block = block;
  const age = values.maxAgeDays?.trim() ? Number(values.maxAgeDays.trim()) : DEFAULT_MAX_AGE_DAYS;
  return { location_filter: Object.keys(lf).length ? lf : null, max_posting_age_days: Number.isInteger(age) && age >= 0 ? age : DEFAULT_MAX_AGE_DAYS, eligibility: values.eligibility !== ELIGIBILITY_OFF, notPlaces, defaults };
}

export type ScanVerdict = "pass" | "location" | "eligibility" | "age";
export interface ScanJob { title: string; url: string; location: string; postedAt: string | null; restricted?: string }

/** One verdict per job, in scan.mjs's order: the location filter, the country-eligibility flag, then the posting age. */
export function makeScanFilter(config: ScanFilterConfig, now = Date.now()): (job: ScanJob) => ScanVerdict {
  const location = buildLocationFilter(config.location_filter);
  const age = buildPostingAgeFilter(config.max_posting_age_days, now);
  return (job) => {
    if (!location(job.location ?? "", job.url ?? "", job.title ?? "", undefined)) return "location";
    if (config.eligibility && job.restricted) return "eligibility";
    const posted = job.postedAt ? Date.parse(job.postedAt) : NaN;
    if (!age(Number.isFinite(posted) ? posted : undefined, undefined)) return "age";
    return "pass";
  };
}
