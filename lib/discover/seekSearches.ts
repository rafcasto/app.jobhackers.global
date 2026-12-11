// career-ops' `seek_site` + `seek_searches` (portals.yml, read by scan-seek.mjs): keyword searches on SEEK NZ or AU,
// for employers and recruiters with no public ATS board. The searches come from what the member already set for Explore —
// title filter (or target roles), Location filter, posting age — with optional custom lines on Portals › SEEK; upstream's
// own URL builder and parser run them (./careerops/seek.mjs, vendored by scripts/sync-careerops.mjs).
//
// SEEK sits behind Cloudflare, which challenges requests from datacenter addresses — our server's — and not a member's
// browser. So the searches run in the browser, through the extension: each search is a board its scan opens in a tab
// (/api/extension/read-boards answers "skip" for it), /api/capture reads the rendered page here (seekListing), and the
// ads themselves are read by the extension too before triage (the bridge's read-postings), so the server never fetches
// from SEEK. No bot wall is worked around: the member's own browser reads what it can read.
//
// Limits: SEEK_SEARCHES_MAX searches a scan, SEEK_PAGES result pages each (upstream's default is 5).

import * as vendored from "./careerops/seek.mjs";
import type { Workbook } from "../pipeline/types";
import { scanFilterValues } from "./scanFilters";
import type { BoardJob } from "../posting/ats";
import { hostOf, isSeekSearchUrl } from "./seekUrls";
import { normalizeWorkplaceType } from "./careerops/upstream/providers/_workplace-type.mjs";
import { normalizeEmploymentType } from "./careerops/upstream/providers/_employment-type.mjs";
import { parseAnnualCompensation } from "./careerops/upstream/providers/_salary-text.mjs";
export { isSeekPostingUrl, isSeekSearchUrl, seekFetchUrl } from "./seekUrls";

export const SEEK_SECTION = "seek";
/** Searches one scan runs. */
export const SEEK_SEARCHES_MAX = 5;
/** Result pages read per search (SEEK shows about 22 roles a page). */
export const SEEK_PAGES = 3;

export type SeekSiteKey = "nz" | "au";
/** One search as upstream's seek_searches entry, plus the site it runs on (upstream has one seek_site per file). */
export interface SeekSearch { site: SeekSiteKey; keyword: string; location: string; daterange?: number }
/** Where a search came from: built from the member's settings, or a custom line on Portals › SEEK. */
export type SeekOrigin = "derived" | "custom";
export interface SeekInput { searches: SeekSearch[] }
export interface SeekSite { base: string; postingBase: string; label: string; locations: Record<string, string>; countrySlugs: string[] }
/** One posting off a results page (parseSeekPage). */
export interface SeekOffer { id: string; url: string; title: string; company: string; location: string; salary: string; teaser: string; workTypes: string[]; workArrangement?: string; postedAt: string; source: string }

/** The vendored module's surface, typed (upstream is plain JavaScript; TypeScript would infer NZ's slug table as the only site). */
interface SeekModule {
  SEEK_SITES: { nz: SeekSite; au: SeekSite };
  resolveSeekSite(value: unknown): SeekSite;
  loadSearches(portals: { seek_searches?: unknown[] }): Omit<SeekSearch, "site">[];
  formatSeekLocation(location: string, site?: SeekSite): string;
  seekSearchConfigError(search: Omit<SeekSearch, "site">, opts?: { site?: SeekSite; daterange?: number | null; maxPages?: number | null }): string | null;
  buildSeekUrl(search: Omit<SeekSearch, "site">, opts: { site?: SeekSite; daterange?: number | null; page?: number }): string;
  parseSeekPage(html: string, site?: SeekSite): SeekOffer[];
  scanSeekSearch(search: Omit<SeekSearch, "site">, opts: { fetchText: (url: string) => Promise<string>; site?: SeekSite; daterange?: number | null; maxPages?: number | null; delayMs?: number }): Promise<SeekOffer[] & { incomplete?: boolean; error?: Error }>;
}
const upstream = vendored as unknown as SeekModule;
export const { SEEK_SITES, parseSeekPage, scanSeekSearch } = upstream;
const { loadSearches, formatSeekLocation, seekSearchConfigError, buildSeekUrl } = upstream;

const lines = (v: string | undefined) => (v ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
/** "data analyst — Wellington": the same separators as a Tracked companies line. */
const parts = (l: string) => l.split(/\s+[—–|]\s+|\s+-\s+/).map((s) => s.trim()).filter(Boolean);

export const seekSite = (key: SeekSiteKey): SeekSite => (key === "au" ? SEEK_SITES.au : SEEK_SITES.nz);

/** The country names the member's Location filter may use for each site. */
const SITE_COUNTRIES: Record<SeekSiteKey, RegExp> = { nz: /^(new zealand|nz|aotearoa)$/i, au: /^(australia|au)$/i };
/** Keywords one scan searches: the first few of the member's roles. */
const KEYWORDS_MAX = 3;

/** A place on a site as upstream's slug, or null when that site doesn't know it ("" means the whole country). */
function slugOn(place: string, site: SeekSiteKey): string | null {
  try { return formatSeekLocation(place, seekSite(site)); } catch { return null; }
}

/** What the member already told Explore, read for SEEK: roles, places, posting age. */
export interface SeekBasis { keywords: string[]; keywordsFrom: "title filter" | "target roles" | null; sites: SeekSiteKey[]; places: { site: SeekSiteKey; location: string }[]; daterange?: number }

/**
 * The searches the member's settings imply — no SEEK-only configuration. Roles: Portals › Title filter positives, else
 * Targets › Primary role and the main-target archetypes. Places: Portals › Location filter — a country SEEK serves
 * (New Zealand, Australia) picks the site, each city that site knows is a search of its own, and with no such city the
 * whole country is. Posting age becomes upstream's `daterange`. `primaryArchetypes`: the AI-read archetype names, when
 * the caller has them (users/{uid}/extension/searchProfile).
 */
export function seekBasis(workbook: Workbook | null | undefined, primaryArchetypes: string[] = []): SeekBasis {
  const { values } = scanFilterValues(workbook);
  const fromTitles = lines(workbook?.roles?.keywords);
  const fromTargets = [workbook?.roles?.role ?? "", ...primaryArchetypes].map((x) => x.trim()).filter(Boolean);
  const pick = fromTitles.length ? fromTitles : fromTargets;
  const keywords = pick.filter((k, i) => pick.findIndex((x) => x.toLowerCase() === k.toLowerCase()) === i).slice(0, KEYWORDS_MAX);
  const countries = lines(values.countries), cities = lines(values.cities);
  const places: SeekBasis["places"] = [];
  const sites = new Set<SeekSiteKey>();
  for (const site of ["nz", "au"] as const) {
    // A city this site knows (slugOn gives "" for a country name, which isn't a city search).
    const known = cities.filter((c) => !!slugOn(c, site));
    const country = countries.some((c) => SITE_COUNTRIES[site].test(c));
    if (!country && !known.length) continue;
    sites.add(site);
    if (known.length) for (const location of known) places.push({ site, location });
    else places.push({ site, location: "" });
  }
  const age = Number((values.maxAgeDays ?? "").trim());
  const daterange = Number.isInteger(age) && age > 0 && age < 1000 ? age : undefined;
  return { keywords, keywordsFrom: fromTitles.length ? "title filter" : keywords.length ? "target roles" : null, sites: [...sites], places, ...(daterange ? { daterange } : {}) };
}

/**
 * The searches a scan runs. Off when the member switched SEEK off. Custom lines on Portals › SEEK ("keyword — location")
 * replace the derived ones; each runs on the site that knows its location (NZ first), or the member's site. Every
 * search is checked the way scan-seek.mjs checks portals.yml before its first request (seekSearchConfigError): a custom
 * line it refuses is returned in `invalid` with upstream's message, never run.
 */
export function seekSearches(workbook: Workbook | null | undefined, primaryArchetypes: string[] = []): SeekInput & { origin: SeekOrigin; basis: SeekBasis; invalid: { line: string; error: string }[]; dropped: number; off: boolean } {
  const v = workbook?.[SEEK_SECTION];
  const basis = seekBasis(workbook, primaryArchetypes);
  const off = v?.enabled === "off";
  const custom = lines(v?.searches);
  const all: SeekSearch[] = [], invalid: { line: string; error: string }[] = [];
  const check = (s: SeekSearch, line: string) => {
    const [loaded] = loadSearches({ seek_searches: [{ keyword: s.keyword, location: s.location, ...(s.daterange ? { daterange: s.daterange } : {}) }] });
    const error = loaded ? seekSearchConfigError(loaded, { site: seekSite(s.site), maxPages: SEEK_PAGES }) : "no keyword";
    if (error) invalid.push({ line, error }); else all.push({ site: s.site, ...loaded });
  };
  if (custom.length) {
    for (const line of custom) {
      const [keyword = "", location = ""] = parts(line);
      const site = !location ? basis.sites[0] ?? "nz" : (["nz", "au"] as const).find((x) => slugOn(location, x) !== null) ?? basis.sites[0] ?? "nz";
      check({ site, keyword, location, ...(basis.daterange ? { daterange: basis.daterange } : {}) }, line);
    }
  } else {
    for (const keyword of basis.keywords) for (const p of basis.places) check({ site: p.site, keyword, location: p.location, ...(basis.daterange ? { daterange: basis.daterange } : {}) }, `${keyword} — ${p.location || p.site.toUpperCase()}`);
  }
  const searches = off ? [] : all.slice(0, SEEK_SEARCHES_MAX);
  return { searches, origin: custom.length ? "custom" : "derived", basis, invalid, dropped: off ? 0 : Math.max(0, all.length - SEEK_SEARCHES_MAX), off };
}

/** The scan's name for one search, shown on its row: "SEEK NZ · data analyst — Wellington". */
export function seekSearchName(s: SeekSearch): string {
  return `SEEK ${seekSite(s.site).label} · ${s.keyword}${s.location ? ` — ${s.location}` : ""}`;
}

/** The results page a member can open for one search (page 1). */
export function seekSearchUrl(s: SeekSearch): string {
  return buildSeekUrl(s, { site: seekSite(s.site), page: 1 });
}


/** One results-page offer as the BoardJob Discover shows; SEEK's work arrangement rides on the location, as the board shows it. */
function boardJob(o: SeekOffer, currency: string): BoardJob | null {
  if (!o.title || !/^https?:\/\//.test(o.url)) return null;
  // SEEK writes a bare "$" for its own currency; an explicit code wins. Hourly and monthly figures aren't annual: no salary.
  const pay = o.salary ? (parseAnnualCompensation(o.salary) as { min: number; max: number } | null) : null;
  const code = /\b(NZD|AUD|USD|EUR|GBP)\b/i.exec(o.salary ?? "")?.[1]?.toUpperCase() ?? currency;
  const fields = { ...(pay ? { salary: { min: pay.min, max: pay.max, currency: code } } : {}), ...(normalizeWorkplaceType(o.workArrangement) ? { workplaceType: normalizeWorkplaceType(o.workArrangement) as string } : {}), ...(normalizeEmploymentType(o.workTypes) ? { employmentType: normalizeEmploymentType(o.workTypes) as string } : {}) };
  const location = o.workArrangement && !o.location.toLowerCase().includes(o.workArrangement.toLowerCase()) ? `${o.location}${o.location ? " " : ""}(${o.workArrangement})` : o.location;
  return { id: o.url, title: o.title, url: o.url, location, postedAt: o.postedAt || null, company: o.company, ...fields };
}

/**
 * A rendered SEEK results page, read with upstream's parser: its jobs and the next page to read, up to SEEK_PAGES and
 * only while the page had jobs (upstream's pager stops on an empty page too). Null when it isn't one, or the data the
 * parser reads isn't on the page (a challenge page, a changed layout) — the caller then reads it as any other page.
 */
export function seekListing(url: string, html: string): { jobs: BoardJob[]; next: string | null } | null {
  if (!isSeekSearchUrl(url) || !html.includes("window.SEEK_REDUX_DATA")) return null;
  const site = hostOf(url).startsWith("au.") ? SEEK_SITES.au : SEEK_SITES.nz;
  let offers: SeekOffer[];
  try { offers = parseSeekPage(html, site); } catch { return null; }
  const jobs = offers.map((o) => boardJob(o, site === SEEK_SITES.au ? "AUD" : "NZD")).filter((j): j is BoardJob => !!j);
  const u = new URL(url);
  const page = Math.max(1, Number(u.searchParams.get("page")) || 1);
  let next: string | null = null;
  if (jobs.length && page < SEEK_PAGES) { u.searchParams.set("page", String(page + 1)); next = u.href; }
  return { jobs, next };
}
