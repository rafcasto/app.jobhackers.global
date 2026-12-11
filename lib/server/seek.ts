import "server-only";
import { makeHttpCtx, fetchTextWithRetry } from "@/lib/discover/careerops/upstream/providers/_http.mjs";
import { SEEK_PAGES, SEEK_SEARCHES_MAX, scanSeekSearch, seekSite, seekSearchName, seekSearchUrl, type SeekInput, type SeekOffer } from "@/lib/discover/seekSearches";
export { sanitizeSeekInput } from "@/lib/discover/seekSearches";
import type { UpstreamJob } from "@/lib/discover/boardJob";
import type { BoardJob } from "@/lib/posting/ats";
import type { DiscoverBoard } from "@/lib/server/scan";

// SEEK keyword searches (scan-seek.mjs's main loop, hosted): each search paged with upstream's scanSeekSearch through
// upstream's HTTP transport, one after another with a pause between them, as the CLI runs them. Each search becomes
// one "board" row in the scan — its postings name their own employer — and goes through the same title filter.

/** Pause between requests to seek.com (the CLI's default is 2000ms; a hosted scan has a time budget). */
const DELAY_MS = 800;
/** One search may take this long, all its pages included. */
const SEARCH_TIMEOUT_MS = 25_000;


function toJob(o: SeekOffer, judge?: (j: UpstreamJob) => string): BoardJob | null {
  if (!o.title || !/^https?:\/\//.test(o.url)) return null;
  // The teaser is all a results page says about the role; the eligibility judge reads it, the triage fetches the ad.
  const restricted = judge?.({ title: o.title, url: o.url, location: o.location, description: o.teaser ?? "" }) || undefined;
  const location = o.workArrangement && !o.location.toLowerCase().includes(o.workArrangement.toLowerCase()) ? `${o.location}${o.location ? " " : ""}(${o.workArrangement})` : o.location;
  return { ...(restricted ? { restricted } : {}), id: o.url, title: o.title, url: o.url, location, postedAt: o.postedAt || null, company: o.company };
}

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`${what} didn't answer within ${Math.round(ms / 1000)}s`)), ms); })]).finally(() => clearTimeout(timer));
}

/** Every search, one after another; `keep` is the scan's title filter and sort. */
export async function runSeekSearches(input: SeekInput, keep: (all: BoardJob[]) => BoardJob[], judge?: (j: UpstreamJob) => string): Promise<DiscoverBoard[]> {
  const site = seekSite(input.site);
  const ctx = makeHttpCtx();
  const fetchText = (url: string) => fetchTextWithRetry(ctx, url, { headers: { "accept-language": "en" } }) as Promise<string>;
  const out: DiscoverBoard[] = [];
  for (const [i, s] of input.searches.slice(0, SEEK_SEARCHES_MAX).entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, DELAY_MS));
    const base = { name: seekSearchName(input.site, s), url: seekSearchUrl(input.site, s), kind: "board" as const, ats: null, provider: "seek", atsLabel: `SEEK ${site.label}` };
    try {
      const offers = await withTimeout(scanSeekSearch(s, { fetchText, site, maxPages: SEEK_PAGES, delayMs: DELAY_MS }), SEARCH_TIMEOUT_MS, `SEEK ${site.label}`);
      const all = offers.map((o) => toJob(o, judge)).filter((j): j is BoardJob => !!j);
      const kept = keep(all);
      out.push({ ...base, status: "ok", total: all.length, matched: kept.length, jobs: kept, ...(offers.incomplete ? { note: `a later page didn't load: ${offers.error?.message ?? "unknown error"}` } : {}) });
    } catch (err) {
      out.push({ ...base, status: "error", error: err instanceof Error ? err.message : "couldn't read SEEK", total: 0, matched: 0, jobs: [] });
    }
  }
  return out;
}
