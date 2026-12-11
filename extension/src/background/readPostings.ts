// read-postings (lib/extension/contract.ts): ads the server can't fetch — SEEK challenges our servers, not a member's
// browser — read here before triage. A plain fetch from the background (the member's own connection and cookies), only
// on an origin they already allowed; the HTML goes to /api/capture like any page, and the posting's text comes back.
// Pure over its deps, so it runs under test with fakes.

import { READ_POSTINGS_MAX, type CaptureRequest, type CaptureResult, type ReadPostingResult } from "../../../lib/extension/contract";
import { seekFetchUrl } from "../../../lib/discover/seekUrls";

export interface ReadDeps {
  hasPermission(origin: string): Promise<boolean>;
  /** The page's HTML, or throw with the reason (status, network). */
  fetchHtml(url: string): Promise<string>;
  capture(req: CaptureRequest): Promise<CaptureResult>;
}

/** Minimum characters of text to count as a read ad (triage asks for 200). */
const MIN_TEXT = 200;

export async function fetchPage(url: string): Promise<string> {
  const res = await fetch(url, { credentials: "include", headers: { accept: "text/html" } });
  if (!res.ok) throw new Error(`the site answered ${res.status}`);
  return res.text();
}

export async function readPostings(urls: string[], deps: ReadDeps): Promise<ReadPostingResult[]> {
  const out: ReadPostingResult[] = [];
  for (const url of (Array.isArray(urls) ? urls : []).filter((u) => typeof u === "string").slice(0, READ_POSTINGS_MAX)) {
    const from = seekFetchUrl(url);
    let origin: string;
    try { const u = new URL(from); if (u.protocol !== "https:") throw new Error(); origin = u.origin; } catch { out.push({ url, ok: false, error: "not an https address" }); continue; }
    try {
      if (!(await deps.hasPermission(origin))) { out.push({ url, ok: false, error: `needs your OK to read ${new URL(origin).host}` }); continue; }
      const html = await deps.fetchHtml(from);
      const res = await deps.capture({ url: from, html });
      if (res.kind !== "posting") { out.push({ url, ok: false, error: res.kind === "none" ? res.reason : "the page was a list, not one ad" }); continue; }
      const p = res.posting;
      if (p.liveness.result === "closed") { out.push({ url, ok: false, error: `the ad is closed — ${p.liveness.evidence}` }); continue; }
      const body = p.text.trim();
      if (body.length < MIN_TEXT) { out.push({ url, ok: false, error: "the ad gave no description to read" }); continue; }
      const header = [p.title && p.company ? `${p.title} — ${p.company}` : p.title, p.location ? `Location: ${p.location}` : ""].filter(Boolean).join("\n");
      out.push({ url, ok: true, text: `${header}\n\n${body}`.trim() });
    } catch (e) {
      out.push({ url, ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return out;
}
