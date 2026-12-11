import "server-only";
import { FetchRefused, safeFetch } from "./safeFetch";
import { readAtsPosting } from "./atsPosting";
import { postingFromPage, type PostingFetch } from "../posting/posting";
import { seekFetchUrl } from "../discover/seekSearches";

// One posting from its URL — career-ops' fetch-jd.mjs and check-liveness.mjs in one call, shared by /api/posting
// (the member pasted a URL) and the triage (an inbox row has a URL and no text yet).
// Tier 1: the ATS's own public API. Tier 2: the page's schema.org JobPosting. Tier 3: the page's text. Then the verdict.

export class NotAPage extends Error { constructor(public contentType: string) { super(`That URL isn't a web page (${contentType || "unknown type"}). Paste the posting's text instead.`); } }

export async function fetchPosting(raw: string): Promise<PostingFetch> {
  const url = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`;
  const ats = await readAtsPosting(url);
  if (ats) return ats;
  // A SEEK AU ad is recorded under www.seek.com.au, which refuses a plain fetch; read it from au.seek.com (lib/discover/seekSearches.ts).
  const page = await safeFetch(seekFetchUrl(url));
  const isHtml = /text\/html|application\/xhtml/i.test(page.contentType) || /^\s*<!doctype html|<html/i.test(page.text.slice(0, 500));
  if (!isHtml && page.status < 400) throw new NotAPage(page.contentType.split(";")[0]);
  return postingFromPage({ url, finalUrl: page.finalUrl, html: page.text, status: page.status, truncated: page.truncated });
}

/** The error a fetch ends in, as the sentence a member (or a triage line) can carry. */
export function fetchFailure(e: unknown): { status: number; message: string } {
  if (e instanceof NotAPage) return { status: 415, message: e.message };
  if (e instanceof FetchRefused) return { status: e.status, message: e.message };
  return { status: 502, message: `Couldn't read that page: ${e instanceof Error ? e.message : "unknown error"}` };
}
