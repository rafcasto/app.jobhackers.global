import type { Workbook } from "@/lib/pipeline/types";
import type { SearchArchetype } from "@/lib/search/archetypes";
import { trackedCompaniesText } from "./starter";
import { jobBoardNames } from "./jobBoards";
import { scanFilterConfig } from "./scanFilters";
import { jobFields } from "./boardJob";
import type { DiscoverResult } from "@/lib/server/scan";
import type { ScanRole } from "./candidates";

// What one member's scan reads, from their profile: Target companies' tracked companies (or the starter list) with a
// careers URL, any unfolded Watchlist URL, the job boards, and the title match. Explore and the scheduled scan build the
// scan from here, so the two never read different lists.

/** A URL, or a bare host like careers.acme.com — the thing on a company line that isn't the name. */
export const URL_RE = /^(https?:\/\/\S+|[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?)$/i;
const lines = (v: string | undefined) => (v ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
const parts = (l: string) => l.split(/\s+[—–|]\s+|\s+-\s+/).map((s) => s.trim()).filter(Boolean);
export const hostOf = (url: string) => { try { return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, ""); } catch { return url; } };

/**
 * The scan's title match: the archetypes the AI read from Targets › Target roles — primary, secondary and adjacent
 * (analog) roles, each with its own titles and exclusions. Until any are read, Targets › Primary role stands in, so a
 * scan never returns every role a board lists. The retired Title filter (roles.keywords / roles.exclude) is not read.
 */
export function titleMatchFor(workbook: Workbook | null | undefined, archetypes: readonly SearchArchetype[] = []): { include: string[]; exclude: string[]; archetypes: SearchArchetype[] } {
  const role = (workbook?.roles?.role ?? "").trim();
  return { include: archetypes.length || !role ? [] : [role], exclude: [], archetypes: [...archetypes] };
}

/** archetypes: the member's AI-read archetypes (lib/search/expand.ts toSearchArchetypes) — what every title is matched against. */
export function scanInputFor(workbook: Workbook | null | undefined, archetypes: readonly SearchArchetype[] = []) {
  const tracked = trackedCompaniesText(workbook?.tracked?.companies, { reserve: lines(workbook?.watchlist?.urls).length });
  const boards: { name: string; url: string }[] = [];
  for (const l of lines(tracked.text)) { const ps = parts(l); const url = ps.find((x) => URL_RE.test(x)); if (url) boards.push({ name: ps.find((x) => x !== url) ?? hostOf(url), url }); }
  for (const u of lines(workbook?.watchlist?.urls)) boards.push({ name: "", url: u });
  return {
    tracked, boards,
    companiesWithoutUrl: lines(tracked.text).filter((l) => !parts(l).some((x) => URL_RE.test(x))).length,
    jobBoards: jobBoardNames(workbook).names as string[],
    ...titleMatchFor(workbook, archetypes),
    /** For the country-eligibility flag; empty while the switch is off, so nothing is flagged. */
    countries: eligibilityCountries(workbook),
  };
}

/** The countries a scan judges eligibility against: the countries in Targets › Location. */
export function eligibilityCountries(workbook: Workbook | null | undefined): string[] {
  return scanFilterConfig(workbook).location_filter?.always_allow ?? [];
}

/** The key a skipped scan role is remembered under (users/{uid}/discover/seen): FNV-1a of the URL plus its length. */
export function seenKey(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36) + s.length.toString(36);
}

/** Every role a scan returned, minus the ones the member skipped — what the triage step receives. */
export function scanRoles(result: DiscoverResult, dismissed: Record<string, unknown> = {}): ScanRole[] {
  const out: ScanRole[] = [];
  for (const b of result.boards) if (b.status === "ok") for (const j of b.jobs) if (!dismissed[seenKey(j.url)]) out.push({ url: j.url, company: j.company || b.name, role: j.title, location: j.location, postedAt: j.postedAt, source: b.atsLabel ?? "a careers page", ...(j.restricted ? { restricted: j.restricted } : {}), ...jobFields(j) });
  return out;
}
