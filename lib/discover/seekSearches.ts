// career-ops' `seek_site` + `seek_searches` (portals.yml, read by scan-seek.mjs): keyword searches on SEEK NZ or AU,
// for employers and recruiters with no public ATS board. Portals › SEEK searches holds them, one "keyword — location"
// line each, with upstream's own URL builder and parser (./careerops/seek.mjs, vendored by scripts/sync-careerops.mjs).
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
import type { BoardJob } from "../posting/ats";
import { hostOf, isSeekSearchUrl } from "./seekUrls";
export { isSeekPostingUrl, isSeekSearchUrl, seekFetchUrl } from "./seekUrls";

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

/** The scan's name for one search, shown on its row: "SEEK NZ · data analyst — Wellington". */
export function seekSearchName(site: SeekSiteKey, s: SeekSearch): string {
  return `SEEK ${seekSite(site).label} · ${s.keyword}${s.location ? ` — ${s.location}` : ""}`;
}

/** The results page a member can open for one search (page 1). */
export function seekSearchUrl(site: SeekSiteKey, s: SeekSearch): string {
  return buildSeekUrl(s, { site: seekSite(site), page: 1 });
}


/** One results-page offer as the BoardJob Discover shows; SEEK's work arrangement rides on the location, as the board shows it. */
function boardJob(o: SeekOffer): BoardJob | null {
  if (!o.title || !/^https?:\/\//.test(o.url)) return null;
  const location = o.workArrangement && !o.location.toLowerCase().includes(o.workArrangement.toLowerCase()) ? `${o.location}${o.location ? " " : ""}(${o.workArrangement})` : o.location;
  return { id: o.url, title: o.title, url: o.url, location, postedAt: o.postedAt || null, company: o.company };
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
  const jobs = offers.map(boardJob).filter((j): j is BoardJob => !!j);
  const u = new URL(url);
  const page = Math.max(1, Number(u.searchParams.get("page")) || 1);
  let next: string | null = null;
  if (jobs.length && page < SEEK_PAGES) { u.searchParams.set("page", String(page + 1)); next = u.href; }
  return { jobs, next };
}
