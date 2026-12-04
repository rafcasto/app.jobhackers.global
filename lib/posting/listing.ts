// A company's own careers page, read as a listing — career-ops' browser-extract.mjs `--mode listing`
// (scan.md Level 1): the visible anchors that look like individual postings, outside nav / header /
// footer, deduped by URL. Server-rendered HTML only; a page that draws its list with script gives
// nothing here, and says so. Pure — no fetching.

import { decodeEntities, htmlToText } from "./html";
import type { BoardJob } from "./ats";

/** A posting URL almost always carries the posting's identity: a numeric id or a UUID (liveness-core.mjs JOB_ID_TOKEN). */
const JOB_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d{5,}/i;
/** Or a path that says what it is. */
const JOB_PATH = /\/(jobdetails?|jobs?|job-?details?|vacanc(y|ies)|positions?|openings?|postings?|careers?\/[^/]+\/[^/]+|opportunit(y|ies)|roles?|requisitions?|offres?|stellen|empleos?|vagas?)(\/|$|\?|,|\.)|[?&](job|jobid|job_id|id|req|requisition|posting|vacancy|ajid)=/i;
const NAV_STOPWORDS = new Set(["home", "about", "about us", "contact", "contact us", "login", "log in", "sign in", "sign up", "register", "search", "search jobs", "view all", "view all jobs", "all jobs", "see all", "more", "read more", "learn more", "apply", "apply now", "next", "previous", "prev", "back", "privacy", "privacy policy", "terms", "help", "faq", "faqs", "benefits", "our teams", "teams", "life at", "careers", "jobs", "menu", "skip to content", "skip to main content", ">", ">>", "<", "<<", "›", "»", "‹", "«"]);
/** A posting page's own controls — print, share, email a friend, back to search — point at posting-shaped URLs without being postings. */
const UTILITY_LABEL = /^(print|share|tweet|save|save (this )?job|bookmark|copy link|refer( a friend)?|report( this)? job|e-?mail( this)?( job)?( to a friend)?|email a friend|back to (search|results?|search results?|listings?|jobs?)|apply( now)?)$/i;
const UTILITY_PATH = /print|email-?to-?friend|email-?a-?friend|share|refer|bookmark/i;
const CONTAINER_HINT = /\b(job|vacanc|position|opening|posting|listing|result|role|opportunit|card|item|row|tile)\b/i;

interface Anchor { href: string; label: string; attrs: string; before: string; after: string; inChrome: boolean }

/** Every <a href> with its text, whether it sits in nav/header/footer, and ~300 chars of the markup around it. */
function anchors(html: string): Anchor[] {
  const out: Anchor[] = [];
  // Regions to treat as chrome: the spans of <nav>, <header>, <footer>.
  const chrome: [number, number][] = [];
  for (const m of html.matchAll(/<(nav|header|footer)\b[^>]*>[\s\S]*?<\/\1>/gi)) chrome.push([m.index!, m.index! + m[0].length]);
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = decodeEntities(m[1].match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1] ?? "").trim();
    if (!href || /^(#|javascript:|mailto:|tel:)/i.test(href)) continue;
    const label = htmlToText(m[2]).replace(/\s+/g, " ").trim();
    const at = m.index!;
    // `before`: the markup between the previous link and this one — the row's own opening tags, not another row's.
    const rawBefore = html.slice(Math.max(0, at - 400), at);
    const before = rawBefore.slice(rawBefore.lastIndexOf("</a>") + 1);
    out.push({ href, label, attrs: m[1], before, after: html.slice(at + m[0].length, Math.min(html.length, at + m[0].length + 900)), inChrome: chrome.some(([s, e]) => at >= s && at < e) });
  }
  return out;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const monthNo = (name: string) => { const i = MONTHS.indexOf(name.slice(0, 3).toLowerCase()); return i >= 0 ? i + 1 : null; };
const ymd = (y: string, m: number | null, d: string) => { const day = Number(d); return m && day >= 1 && day <= 31 ? `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}` : null; };

/** The posting date a row states — "Posted on 04 Dec 2026" · "Date posted: December 3, 2026" · "Published 2026-11-30" — else null. A closing date is not a posting date. */
export function dateNear(text: string): string | null {
  const t = text.replace(/\s+/g, " ");
  const lead = /(?:posted|published|listed|advertised)[^0-9A-Za-z]{0,20}(?:on\s+|at\s+)?/i.source;
  const dmy = t.match(new RegExp(`${lead}(\\d{1,2})(?:st|nd|rd|th)?\\s+([A-Za-z]{3,9})\\.?,?\\s+(\\d{4})`, "i"));
  if (dmy) { const r = ymd(dmy[3], monthNo(dmy[2]), dmy[1]); if (r) return r; }
  const mdy = t.match(new RegExp(`${lead}([A-Za-z]{3,9})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`, "i"));
  if (mdy) { const r = ymd(mdy[3], monthNo(mdy[1]), mdy[2]); if (r) return r; }
  const iso = t.match(new RegExp(`${lead}(\\d{4}-\\d{2}-\\d{2})`, "i"));
  return iso ? iso[1] : null;
}

/** The text after the link, up to the next link — the row's own facts (location, dates, type), not the page's. */
function metaNear(after: string): { location: string; line: string } {
  const own = after.slice(0, after.search(/<a\b/i) === -1 ? undefined : after.search(/<a\b/i));
  const text = htmlToText(own);
  // Pieces — one per line, bullet or separator — short enough to be a fact, not a blurb.
  const pieces = text.split(/\n|\s*[|·•]\s*/).map((s) => s.replace(/^-\s*/, "").replace(/\s+/g, " ").trim()).filter((s) => s && s.length <= 60 && !/^(apply|apply now|read more|view|details?|save|share)$/i.test(s));
  const location = pieces.find((s) => !/posted|closing|closes|full[- ]time|part[- ]time|contract|permanent|casual|\d{4}/i.test(s) && /^[A-Z][A-Za-z .,'()/&-]{2,50}$/.test(s)) ?? "";
  return { location, line: pieces.slice(0, 4).join(" · ").slice(0, 120) };
}

export interface Listing { jobs: BoardJob[]; next: string | null; anchorsSeen: number }

/** The postings a careers page lists, and the link to its next page if it has one. */
export function extractListing(html: string, pageUrl: string, max = 200): Listing {
  const base = new URL(pageUrl);
  const all = anchors(html);
  const jobs: BoardJob[] = [];
  const seen = new Set<string>();
  let next: string | null = null;
  for (const a of all) {
    let url: URL;
    try { url = new URL(a.href, base); } catch { continue; }
    if (!/^https?:$/.test(url.protocol)) continue;
    const label = a.label;
    const lower = label.toLowerCase();
    // The next page — rel=next, or the usual glyphs and words — same site only.
    if (!next && url.host === base.host && url.href !== base.href && (/\brel\s*=\s*["']next["']/i.test(a.attrs) || /^(>|›|»|next|next page|older)$/i.test(label) || /\baria-label\s*=\s*["']next/i.test(a.attrs))) { next = url.href; continue; }
    if (a.inChrome || label.length < 3 || label.length > 140 || NAV_STOPWORDS.has(lower)) continue;
    if (UTILITY_LABEL.test(lower) || UTILITY_PATH.test(url.pathname)) continue;
    const path = url.pathname + url.search;
    // The row's own container says it's a job (class="job", "vacancy", "position"…), or the URL does.
    const classes = [...a.before.matchAll(/\bclass\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]).join(" ");
    const looksLikeJob = JOB_PATH.test(path) || JOB_ID.test(path) || CONTAINER_HINT.test(classes);
    if (!looksLikeJob) continue;
    // The listing's own page, its filters and its pagination are not postings.
    if (url.host === base.host && url.pathname.replace(/\/+$/, "") === base.pathname.replace(/\/+$/, "")) continue;
    if (/\/page\/\d+|[?&](page|p|offset|start)=/i.test(path)) continue;
    url.hash = "";
    const key = url.href;
    if (seen.has(key)) continue;
    seen.add(key);
    const meta = metaNear(a.after);
    jobs.push({ id: key, title: label, url: key, location: meta.location, postedAt: dateNear(meta.line) ?? dateNear(htmlToText(a.after.slice(0, 600))) });
    if (jobs.length >= max) break;
  }
  return { jobs, next, anchorsSeen: all.length };
}

/**
 * Whether a URL carries the shape of one posting, before its page is read: an id token in the path, a posting
 * parameter, or a posting path with something after it (/jobdetails/ajid/2dm9x/…, /vacancy/senior-engineer).
 * A bare /jobs or /careers is a listing's address, not a posting's.
 */
export function looksLikePostingUrl(url: string): boolean {
  try {
    const u = new URL(url);
    if (JOB_ID.test(u.pathname) || /[?&](job|jobid|job_id|id|req|requisition|posting|vacancy|ajid)=/i.test(u.search)) return true;
    // Every posting word in the path, not just the first: /careers/jobs/999 matches "careers/x/y" whole (that form
    // already carries two segments, so it counts) and "/jobs/" with "999" after it.
    for (const m of u.pathname.matchAll(new RegExp(JOB_PATH.source, "gi"))) {
      if (/^\/careers?\//i.test(m[0])) return true;
      if (u.pathname.slice((m.index ?? 0) + m[0].length).replace(/^\/+|\/+$/g, "").length > 0) return true;
    }
    return false;
  } catch { return false; }
}

/** What a careers home calls the way to its job list. */
const LISTING_LABEL = /^(search( all)?( our)? (jobs?|roles?|vacancies|positions|opportunities|openings)|(view|see|show|browse|explore|find)( all)?( our)?( current| open)? ?(jobs?|roles?|vacancies|positions|opportunities|openings)|all (jobs|roles|vacancies|positions|openings)|current (vacancies|openings|opportunities)|open (roles|positions)|job search|jobs?|vacancies|opportunities|careers? search)$/i;
const LISTING_PATH = /\/(search|jobs?|vacanc(y|ies)|positions?|openings?|opportunit(y|ies)|roles?|job-?search|careers?\/(search|jobs?|all))\/?$/i;

/**
 * The link from a careers home to its job list — "Search jobs", "View all roles", "/search" — when the page itself lists
 * nothing. Same host only, never the page itself, the first by label then by path. Null when there isn't one.
 */
export function listingLinkFrom(html: string, pageUrl: string): { url: string; label: string } | null {
  const base = new URL(pageUrl);
  const here = base.pathname.replace(/\/+$/, "");
  let byPath: { url: string; label: string } | null = null;
  for (const a of anchors(html)) {
    let url: URL;
    try { url = new URL(a.href, base); } catch { continue; }
    if (!/^https?:$/.test(url.protocol) || url.host !== base.host || url.pathname.replace(/\/+$/, "") === here || url.hash && url.pathname === base.pathname) continue;
    if (/[?&](isSignedIn|login|signin)/i.test(url.search)) continue;
    const label = a.label.replace(/\s+/g, " ").trim();
    url.hash = "";
    if (LISTING_LABEL.test(label)) return { url: url.href, label };
    if (!byPath && LISTING_PATH.test(url.pathname) && !url.search) byPath = { url: url.href, label: label || url.pathname };
  }
  return byPath;
}
