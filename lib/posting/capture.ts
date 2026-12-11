// A page the member is looking at, classified — one posting, a listing of postings, or nothing — from the
// HTML their own browser rendered. This is what the extension and the share target are for: the pages the
// server can't read (lists drawn by script, bot walls, LinkedIn) arrive already rendered. Pure: no fetching;
// the ATS API enrichment for a known posting URL happens in the route.

import { detectBoard, detectPosting, boardFromPage, ATS_LABEL } from "./ats";
import { matchTitle, type SearchArchetype } from "../search/archetypes";
import { jobPostingFromLd, pageBodyText } from "./html";
import { extractListing, listingLinkFrom, looksLikePostingUrl } from "./listing";
import { bareTitle, postingFromPage } from "./posting";
import type { CaptureBoard, CaptureResult } from "../extension/contract";
import { CONTRACT_VERSION } from "../extension/contract";
import { seekListing } from "../discover/seekSearches";

/** Fewer posting links than this and a page is not a listing — two is a list, one is a "related roles" box. */
const LISTING_MIN = 2;
/** A posting with less page text than this, no structured data and no posting-shaped URL is nothing we'd keep. */
const NONE_BELOW = 200;
/** A posting page often carries a "similar roles" box; fewer links than this on a posting-shaped URL don't make it a listing. */
const RELATED_MAX = 6;

export interface CaptureInput { url: string; html: string; title?: string; include?: string[]; exclude?: string[]; archetypes?: SearchArchetype[]; today?: string; now?: Date; /** The HTTP status the page answered with, when the server fetched it; the browser's copy is 200. */ status?: number; finalUrl?: string }

export function normalizeUrl(raw: string): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) return null;
    u.hash = "";
    return u.href;
  } catch { return null; }
}

export function captureFromHtml({ url: raw, html, title: docTitle = "", include = [], exclude = [], archetypes = [], today, now = new Date(), status = 200, finalUrl }: CaptureInput): CaptureResult {
  const url = normalizeUrl(raw) ?? raw;
  finalUrl = finalUrl ?? url;
  const base = { v: CONTRACT_VERSION, url, capturedAt: now.toISOString() } as const;
  const page = pageBodyText(html);
  const title = bareTitle(page.title || docTitle);

  // A SEEK results page (Portals › SEEK searches, read in the extension's tab): career-ops' scan-seek.mjs parser reads the
  // jobs out of the page's own data, with each employer, and says which page comes next.
  const seek = seekListing(url, html);
  if (seek) {
    const jobs = seek.jobs.map((j) => { const m = matchTitle(j.title, include, exclude, archetypes); return { ...j, matches: m.matches, ...(m.archetype ? { archetype: m.archetype, fit: m.fit } : {}) }; });
    return { ...base, kind: "listing", board: null, jobs, total: jobs.length, matched: jobs.filter((j) => j.matches).length, next: seek.next, title };
  }

  // One posting, said by the data: an ATS posting URL, or a schema.org JobPosting in the page.
  const ref = detectPosting(url);
  const ld = jobPostingFromLd(html);
  if (ref || ld) {
    const posting = postingFromPage({ url, finalUrl, html, status, today });
    if (!posting.title) posting.title = title;
    if (ref && !posting.note) posting.note = `A ${ATS_LABEL[ref.ats]} posting — the browser's copy of the page.`;
    return { ...base, kind: "posting", confidence: "high", posting };
  }

  // A listing: a known board, or enough posting-shaped links on the page — unless the page's own address says it is
  // one posting and the links are just its "similar roles" box.
  const boardRef = detectBoard(url) ?? boardFromPage(html);
  const listing = extractListing(html, url);
  const postingShaped = looksLikePostingUrl(url);
  if (boardRef || (listing.jobs.length >= LISTING_MIN && !(postingShaped && listing.jobs.length < RELATED_MAX))) {
    const board: CaptureBoard | null = boardRef && boardRef.ats !== "page" ? { ats: boardRef.ats, label: ATS_LABEL[boardRef.ats], slug: boardRef.slug, listUrl: boardRef.listUrl } : null;
    const jobs = listing.jobs.map((j) => { const m = matchTitle(j.title, include, exclude, archetypes); return { ...j, matches: m.matches, ...(m.archetype ? { archetype: m.archetype, fit: m.fit } : {}) }; });
    return { ...base, kind: "listing", board, jobs, total: jobs.length, matched: jobs.filter((j) => j.matches).length, next: listing.next, title };
  }

  // A page with text, read as a posting — the URL's shape says how sure we are.
  if (!postingShaped && page.text.length < NONE_BELOW) {
    const hop = listingLinkFrom(html, url);
    return { ...base, kind: "none", title, reason: page.text.length === 0 ? "the page has no readable text" : "the page carries too little text to be a posting, and no posting links", ...(hop ? { listingUrl: hop.url, listingLabel: hop.label } : {}) };
  }
  const posting = postingFromPage({ url, finalUrl, html, status, today });
  if (!posting.title) posting.title = title;
  if (posting.liveness.code === "listing_page") return { ...base, kind: "listing", board: null, jobs: [], total: 0, matched: 0, next: listing.next, title };
  return { ...base, kind: "posting", confidence: postingShaped ? "medium" : "low", posting };
}
