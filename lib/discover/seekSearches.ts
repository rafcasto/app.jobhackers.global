// career-ops' `seek_site` + `seek_searches` (portals.yml, read by scan-seek.mjs): keyword searches on SEEK NZ or AU,
// for employers and recruiters with no public ATS board. Portals › SEEK searches holds them, one "keyword — location"
// line each; the server runs them beside the job boards (lib/server/seek.ts) with upstream's own URL builder and parser
// (./careerops/seek.mjs, vendored by scripts/sync-careerops.mjs).
//
// Hosted limits, tighter than the CLI's: SEEK_SEARCHES_MAX searches a scan, SEEK_PAGES pages each (upstream's default
// is 5) so a scan stays inside the route's time budget.

import * as vendored from "./careerops/seek.mjs";
import type { Workbook } from "../pipeline/types";

export const SEEK_SECTION = "seek";
/** Searches one scan runs. */
export const SEEK_SEARCHES_MAX = 5;
/** Result pages read per search (SEEK shows about 22 roles a page). */
export const SEEK_PAGES = 3;

export type SeekSiteKey = "nz" | "au";
export interface SeekSearch { keyword: string; location: string; daterange?: number }
/** What a scan sends the server: the site and the searches, already parsed. */
export interface SeekInput { site: SeekSiteKey; searches: SeekSearch[] }
export interface SeekSite { base: string; postingBase: string; label: string; locations: Record<string, string>; countrySlugs: string[] }
/** One posting off a results page (parseSeekPage). */
export interface SeekOffer { id: string; url: string; title: string; company: string; location: string; salary: string; teaser: string; workTypes: string[]; workArrangement?: string; postedAt: string; source: string }

/** The vendored module's surface, typed (upstream is plain JavaScript; TypeScript would infer NZ's slug table as the only site). */
interface SeekModule {
  SEEK_SITES: { nz: SeekSite; au: SeekSite };
  resolveSeekSite(value: unknown): SeekSite;
  loadSearches(portals: { seek_searches?: unknown[] }): SeekSearch[];
  seekSearchConfigError(search: SeekSearch, opts?: { site?: SeekSite; daterange?: number | null; maxPages?: number | null }): string | null;
  buildSeekUrl(search: SeekSearch, opts: { site?: SeekSite; daterange?: number | null; page?: number }): string;
  parseSeekPage(html: string, site?: SeekSite): SeekOffer[];
  scanSeekSearch(search: SeekSearch, opts: { fetchText: (url: string) => Promise<string>; site?: SeekSite; daterange?: number | null; maxPages?: number | null; delayMs?: number }): Promise<SeekOffer[] & { incomplete?: boolean; error?: Error }>;
}
const upstream = vendored as unknown as SeekModule;
export const { SEEK_SITES, parseSeekPage, scanSeekSearch } = upstream;
const { loadSearches, resolveSeekSite, seekSearchConfigError, buildSeekUrl } = upstream;

const lines = (v: string | undefined) => (v ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
/** "data analyst — Wellington": the same separators as a Tracked companies line. */
const parts = (l: string) => l.split(/\s+[—–|]\s+|\s+-\s+/).map((s) => s.trim()).filter(Boolean);

/** "nz" unless the member picked AU; anything unreadable falls back to NZ, as an absent seek_site does upstream. */
export function seekSiteKey(value: string | undefined): SeekSiteKey {
  try { return resolveSeekSite(value) === SEEK_SITES.au ? "au" : "nz"; } catch { return "nz"; }
}

export const seekSite = (key: SeekSiteKey): SeekSite => (key === "au" ? SEEK_SITES.au : SEEK_SITES.nz);

/** The days limit as upstream's `daterange`: a positive whole number, else none. */
function daterangeOf(v: string | undefined): number | undefined {
  const s = (v ?? "").trim();
  return /^[1-9]\d{0,2}$/.test(s) ? Number(s) : undefined;
}

/**
 * The member's searches, checked the way scan-seek.mjs checks portals.yml before its first request
 * (seekSearchConfigError): a line with an unknown location is returned in `invalid` with upstream's message, never run.
 */
export function seekSearches(workbook: Workbook | null | undefined): SeekInput & { invalid: { line: string; error: string }[]; dropped: number } {
  const v = workbook?.[SEEK_SECTION];
  const site = seekSiteKey(v?.site);
  const daterange = daterangeOf(v?.days);
  const searches: SeekSearch[] = [], invalid: { line: string; error: string }[] = [];
  for (const line of lines(v?.searches)) {
    const [keyword = "", location = ""] = parts(line);
    const [s] = loadSearches({ seek_searches: [{ keyword, location, ...(daterange ? { daterange } : {}) }] });
    const error = s ? seekSearchConfigError(s, { site: seekSite(site), maxPages: SEEK_PAGES }) : "no keyword";
    if (error) invalid.push({ line, error }); else searches.push(s);
  }
  return { site, searches: searches.slice(0, SEEK_SEARCHES_MAX), invalid, dropped: Math.max(0, searches.length - SEEK_SEARCHES_MAX) };
}

/** The searches a scan request may run (the server never trusts the body): well-formed entries only, capped. */
export function sanitizeSeekInput(raw: unknown): SeekInput | null {
  const r = raw as { site?: unknown; searches?: unknown } | null;
  if (!r || !Array.isArray(r.searches)) return null;
  const searches: SeekSearch[] = [];
  for (const s of r.searches as Record<string, unknown>[]) {
    if (!s || typeof s.keyword !== "string" || !s.keyword.trim() || s.keyword.length > 100) continue;
    const location = typeof s.location === "string" ? s.location.trim().slice(0, 60) : "";
    const daterange = typeof s.daterange === "number" && Number.isInteger(s.daterange) && s.daterange > 0 && s.daterange < 1000 ? s.daterange : undefined;
    searches.push({ keyword: s.keyword.trim(), location, ...(daterange ? { daterange } : {}) });
    if (searches.length >= SEEK_SEARCHES_MAX) break;
  }
  return searches.length ? { site: seekSiteKey(typeof r.site === "string" ? r.site : undefined), searches } : null;
}

/** The scan's name for one search, shown on its row: "SEEK NZ · data analyst — Wellington". */
export function seekSearchName(site: SeekSiteKey, s: SeekSearch): string {
  return `SEEK ${seekSite(site).label} · ${s.keyword}${s.location ? ` — ${s.location}` : ""}`;
}

/** The results page a member can open for one search (page 1). */
export function seekSearchUrl(site: SeekSiteKey, s: SeekSearch): string {
  return buildSeekUrl(s, { site: seekSite(site), page: 1 });
}

/**
 * The URL to fetch a SEEK AU posting from. scan-seek.mjs records AU postings under www.seek.com.au (so they dedup with
 * jobstreet's), which answers 403 to a plain fetch; au.seek.com serves the same ad. The row keeps the recorded URL.
 */
export function seekFetchUrl(url: string): string {
  const m = /^https?:\/\/(?:www\.)?seek\.com\.au(\/job\/\d+)(?:[/?#].*)?$/i.exec(url.trim());
  return m ? `${SEEK_SITES.au.base}${m[1]}` : url;
}
