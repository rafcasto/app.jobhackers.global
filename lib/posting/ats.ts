// The ATS platforms with a public, no-auth job-board API — the ones career-ops' zero-token scanner
// reads (providers/greenhouse · ashby · lever · workable · smartrecruiters · workday) — plus the two
// ways a company's own careers page resolves to one of them (discover-ats.mjs): a board embedded in the
// page, or a board found by probing the vendors with the company's name. Pure: URL in, API address out.
// Nothing here fetches.

import { decodeEntities } from "./html";
import { matchTitle, type SearchArchetype } from "../search/archetypes";

/** The six public job-board APIs, plus `page`: a careers page read as a listing (browser-extract.mjs --mode listing). */
export type Ats = "greenhouse" | "ashby" | "lever" | "workable" | "smartrecruiters" | "workday" | "page";
export const ATS_LABEL: Record<Ats, string> = { greenhouse: "Greenhouse", ashby: "Ashby", lever: "Lever", workable: "Workable", smartrecruiters: "SmartRecruiters", workday: "Workday", page: "the careers page itself" };

const SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
/** Workday's public search API pages by this many; it wants a browser's headers or it answers with a maintenance page. */
export const WORKDAY_PAGE = 20;

/** A company's board, from its careers URL. */
export interface Board {
  ats: Ats; slug: string; listUrl: string;
  /** Workday lists through a POST with this body; the others are plain GETs. */
  method?: "POST"; body?: string;
  /** Workday: a posting's `externalPath` is relative to the site, not the host. */
  jobBase?: string;
}
/** One posting, from its URL. */
export interface PostingRef { ats: Ats; slug: string; id: string; apiUrl: string }

function parse(url: string): URL | null {
  try { return new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`); } catch { return null; }
}
const segs = (u: URL) => u.pathname.split("/").filter(Boolean);
const LOCALE = /^[a-z]{2}(-[A-Z]{2})?$/;
const WORKDAY_HOST = /^([\w-]+)\.(wd[\w-]*)\.myworkdayjobs\.com$/i;

export const workdayBody = (offset: number) => JSON.stringify({ appliedFacets: {}, limit: WORKDAY_PAGE, offset, searchText: "" });

export function detectBoard(careersUrl: string): Board | null {
  const u = parse(careersUrl); if (!u) return null;
  const h = u.hostname.toLowerCase(), p = segs(u);
  const wd = u.hostname.match(WORKDAY_HOST);
  if (wd) {
    // https://{tenant}.{wdN}.myworkdayjobs.com[/{locale}]/{site}[/…]  or  …/wday/cxs/{tenant}/{site}[/jobs]
    const tenant = wd[1];
    let site: string | undefined, locale = "";
    if (p[0] === "wday" && p[1] === "cxs" && p[3]) site = p[3];
    else if (p[0] && LOCALE.test(p[0]) && p[1]) { locale = p[0]; site = p[1]; }
    else site = p[0];
    if (!site || !SLUG.test(site)) return null;
    return { ats: "workday", slug: `${tenant}/${site}`, listUrl: `${u.origin}/wday/cxs/${tenant}/${site}/jobs`, method: "POST", body: workdayBody(0), jobBase: `${u.origin}${locale ? `/${locale}` : ""}/${site}` };
  }
  const slug = p[0];
  if (!slug || !SLUG.test(slug)) return null;
  if (/^(boards|job-boards)(\.eu)?\.greenhouse\.io$/.test(h)) {
    // The embed form carries the board token in a query: boards.greenhouse.io/embed/job_board?for={token}
    if (slug === "embed") { const token = u.searchParams.get("for"); return token && SLUG.test(token) ? { ats: "greenhouse", slug: token, listUrl: `https://boards-api.greenhouse.io/v1/boards/${token}/jobs` } : null; }
    return { ats: "greenhouse", slug, listUrl: `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs` };
  }
  if (h === "boards-api.greenhouse.io" && p[0] === "v1" && p[1] === "boards" && p[2] && SLUG.test(p[2])) return { ats: "greenhouse", slug: p[2], listUrl: `https://boards-api.greenhouse.io/v1/boards/${p[2]}/jobs` };
  if (h === "jobs.ashbyhq.com") return { ats: "ashby", slug, listUrl: `https://api.ashbyhq.com/posting-api/job-board/${slug}` };
  const lever = h.match(/^jobs\.((?:eu\.)?lever\.co)$/);
  if (lever) return { ats: "lever", slug, listUrl: `https://api.${lever[1]}/v0/postings/${slug}?mode=json` };
  if (h === "apply.workable.com") return { ats: "workable", slug, listUrl: `https://apply.workable.com/api/v1/widget/accounts/${slug}?details=true` };
  if (h === "careers.smartrecruiters.com" || h === "jobs.smartrecruiters.com") return { ats: "smartrecruiters", slug, listUrl: `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100&offset=0` };
  return null;
}

/**
 * A board from its API address — the `listUrl` detectBoard produced, as it comes back from the browser (a capture's
 * `board`). Rebuilt from the vendor's own API host and the slug alone, so a caller can only ever name a board, never
 * an arbitrary address to fetch.
 */
export function boardFromListUrl(listUrl: string): Board | null {
  const u = parse(listUrl); if (!u || u.protocol !== "https:") return null;
  const h = u.hostname.toLowerCase(), p = segs(u);
  const ok = (s: string | undefined): s is string => !!s && SLUG.test(s);
  if (h === "boards-api.greenhouse.io" || WORKDAY_HOST.test(h)) return detectBoard(u.href);
  if (h === "api.ashbyhq.com" && p[0] === "posting-api" && p[1] === "job-board" && ok(p[2])) return detectBoard(`https://jobs.ashbyhq.com/${p[2]}`);
  const lever = h.match(/^api\.((?:eu\.)?lever\.co)$/);
  if (lever && p[0] === "v0" && p[1] === "postings" && ok(p[2])) return detectBoard(`https://jobs.${lever[1]}/${p[2]}`);
  if (h === "apply.workable.com" && p[0] === "api" && p[1] === "v1" && p[2] === "widget" && p[3] === "accounts" && ok(p[4])) return detectBoard(`https://apply.workable.com/${p[4]}`);
  if (h === "api.smartrecruiters.com" && p[0] === "v1" && p[1] === "companies" && ok(p[2])) return detectBoard(`https://careers.smartrecruiters.com/${p[2]}`);
  return null;
}

export function detectPosting(postingUrl: string): PostingRef | null {
  const u = parse(postingUrl); if (!u) return null;
  const h = u.hostname.toLowerCase(), p = segs(u);
  const wd = u.hostname.match(WORKDAY_HOST);
  if (wd) {
    // …/{site}/job/{location}/{title-slug}_{REQ}  →  /wday/cxs/{tenant}/{site}/job/{location}/{title-slug}_{REQ}
    const rest = p[0] && LOCALE.test(p[0]) ? p.slice(1) : p;
    const [site, job, loc, slugReq] = rest;
    if (site && job === "job" && loc && slugReq && SLUG.test(site)) return { ats: "workday", slug: `${wd[1]}/${site}`, id: slugReq, apiUrl: `${u.origin}/wday/cxs/${wd[1]}/${site}/job/${encodeURIComponent(loc)}/${encodeURIComponent(slugReq)}` };
    return null;
  }
  const slug = p[0];
  if (!slug || !SLUG.test(slug)) return null;
  if (/^(boards|job-boards)(\.eu)?\.greenhouse\.io$/.test(h)) {
    const id = p[1] === "jobs" ? p[2] : u.searchParams.get("gh_jid");
    if (id && /^\d+$/.test(id)) return { ats: "greenhouse", slug, id, apiUrl: `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${id}` };
    return null;
  }
  if (h === "jobs.ashbyhq.com" && p[1] && /^[0-9a-f-]{36}$/i.test(p[1])) return { ats: "ashby", slug, id: p[1], apiUrl: `https://api.ashbyhq.com/posting-api/job-board/${slug}` };
  const lever = h.match(/^jobs\.((?:eu\.)?lever\.co)$/);
  if (lever && p[1] && /^[0-9a-f-]{36}$/i.test(p[1])) return { ats: "lever", slug, id: p[1], apiUrl: `https://api.${lever[1]}/v0/postings/${slug}/${p[1]}` };
  if (h === "apply.workable.com" && p[1] === "j" && p[2] && /^[A-Za-z0-9]+$/.test(p[2])) return { ats: "workable", slug, id: p[2].toUpperCase(), apiUrl: `https://apply.workable.com/api/v2/accounts/${slug}/jobs/${p[2].toUpperCase()}` };
  if (h === "jobs.smartrecruiters.com" && p[1]) {
    const id = p[1].split("-")[0];
    if (/^\d+$/.test(id)) return { ats: "smartrecruiters", slug, id, apiUrl: `https://api.smartrecruiters.com/v1/companies/${slug}/postings/${id}` };
  }
  return null;
}

// ---- Resolving a company's own careers page to a board (discover-ats.mjs) ----

/** ATS references a careers page may embed — an iframe, a script, a link. First match wins, in this order. */
const EMBEDDED: RegExp[] = [
  /https?:\/\/[\w-]+\.wd[\w-]*\.myworkdayjobs\.com\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?[A-Za-z0-9._-]+/g,
  /https?:\/\/(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io\/(?:embed\/job_board(?:\/js)?\?for=)?[A-Za-z0-9._-]+/g,
  /https?:\/\/boards-api\.greenhouse\.io\/v1\/boards\/[A-Za-z0-9._-]+/g,
  /https?:\/\/jobs\.ashbyhq\.com\/[A-Za-z0-9._-]+/g,
  /https?:\/\/jobs\.(?:eu\.)?lever\.co\/[A-Za-z0-9._-]+/g,
  /https?:\/\/apply\.workable\.com\/[A-Za-z0-9._-]+/g,
  /https?:\/\/(?:careers|jobs)\.smartrecruiters\.com\/[A-Za-z0-9._-]+/g,
];
const NOT_A_SLUG = new Set(["embed", "api", "v1", "static", "assets", "js", "css", "img", "images", "favicon.ico"]);

/** The board a careers page embeds, if any — read from its HTML. */
export function boardFromPage(html: string): Board | null {
  for (const re of EMBEDDED) {
    for (const m of html.matchAll(re)) {
      const url = decodeEntities(m[0]).replace(/[),.;'"]+$/, "");
      const b = detectBoard(url);
      if (b && !NOT_A_SLUG.has(b.slug.split("/").pop() ?? "")) return b;
    }
  }
  return null;
}

/** Slug guesses for a company name — "Trade Me" → trademe, trade-me, TradeMe. Mixed case kept once: Ashby boards are case-sensitive. */
export function slugGuesses(name: string): string[] {
  const clean = name.replace(/\s*[—–|].*$/, "").replace(/\b(ltd|limited|inc|llc|gmbh|plc|pty|co|corp|corporation|group|holdings)\b\.?/gi, "").trim();
  const words = clean.split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (!words.length) return [];
  const joined = words.join(""), hyphen = words.join("-");
  return [...new Set([joined.toLowerCase(), hyphen.toLowerCase(), joined, words[0].toLowerCase()].filter((s) => s.length >= 2 && SLUG.test(s)))];
}

/** Boards to probe for a company that gave no readable URL — the vendors that resolve from a name alone (not Workday: it needs tenant, instance and site). */
export function boardCandidates(name: string): Board[] {
  const out: Board[] = [];
  for (const slug of slugGuesses(name).slice(0, 3)) {
    out.push({ ats: "greenhouse", slug, listUrl: `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs` });
    out.push({ ats: "ashby", slug, listUrl: `https://api.ashbyhq.com/posting-api/job-board/${slug}` });
    out.push({ ats: "lever", slug, listUrl: `https://api.lever.co/v0/postings/${slug}?mode=json` });
    out.push({ ats: "workable", slug, listUrl: `https://apply.workable.com/api/v1/widget/accounts/${slug}?details=true` });
    out.push({ ats: "smartrecruiters", slug, listUrl: `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100&offset=0` });
  }
  return out;
}

/** portals.yml title_filter, by whole words (lib/search/archetypes.ts): a positive list (any match keeps; empty keeps everything), a negative list (any match drops), and the member's archetypes when given. */
export function titlePasses(title: string, include: string[], exclude: string[], archetypes: readonly SearchArchetype[] = []): boolean {
  return matchTitle(title, include, exclude, archetypes).matches;
}

/** One open role on a board, in the shape Discover shows. */
/** `company`: set when the posting names its own employer — a job board's postings do; a company's board leaves it to the board's name. */
export interface BoardJob {
  id: string; title: string; url: string; location: string; postedAt: string | null; company?: string;
  /** The phrase that restricts it away from the member's countries (lib/discover/eligibility.ts), when the scan found one. */
  restricted?: string;
  /** What the source says, in career-ops' Job fields — read by the salary, workplace and employment-type filters. Absent: unknown. */
  salary?: JobSalary; workplaceType?: string; employmentType?: string;
}
/** An annual figure or range (career-ops' Job.salary). */
export interface JobSalary { min?: number; max?: number; currency?: string }

type Rec = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const iso = (v: unknown): string | null => { if (typeof v === "number") return new Date(v).toISOString().slice(0, 10); const s = str(v); if (!s) return null; const d = new Date(s); return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10); };
/** Workday says "Posted Today" / "Posted Yesterday" / "Posted 3 Days Ago" / "Posted 30+ Days Ago" (the last is unknown). */
export function workdayPostedOn(text: unknown, today = new Date()): string | null {
  const s = str(text).toLowerCase();
  if (!s || /\+/.test(s)) return null;
  const days = /today/.test(s) ? 0 : /yesterday/.test(s) ? 1 : (() => { const m = s.match(/(\d+)\s*days?/); return m ? Number(m[1]) : null; })();
  if (days === null) return null;
  const d = new Date(today); d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

/** Workday's `total` — how many postings the board holds, for pagination. */
export const workdayTotal = (json: unknown): number => { const t = (json as Rec)?.total; return typeof t === "number" && Number.isFinite(t) ? t : 0; };

/** Each ATS's list payload → BoardJob[]. Tolerant: a malformed row is dropped, never thrown. */
export function parseBoardJobs(board: Board, json: unknown): BoardJob[] {
  const out: BoardJob[] = [];
  const rows: unknown[] = board.ats === "lever" ? (Array.isArray(json) ? json : []) : board.ats === "smartrecruiters" ? ((json as Rec)?.content as unknown[] ?? []) : board.ats === "workday" ? ((json as Rec)?.jobPostings as unknown[] ?? []) : ((json as Rec)?.jobs as unknown[] ?? []);
  for (const r of rows) {
    const j = r as Rec; if (!j || typeof j !== "object") continue;
    try {
      switch (board.ats) {
        case "greenhouse": out.push({ id: String(j.id ?? ""), title: str(j.title), url: str(j.absolute_url), location: str((j.location as Rec)?.name), postedAt: iso(j.first_published ?? j.updated_at) }); break;
        case "ashby": if (j.isListed === false) break; out.push({ id: str(j.id), title: str(j.title), url: str(j.jobUrl) || `https://jobs.ashbyhq.com/${board.slug}/${str(j.id)}`, location: [str(j.location), j.isRemote ? "Remote" : ""].filter(Boolean).join(" · "), postedAt: iso(j.publishedAt) }); break;
        case "lever": out.push({ id: str(j.id), title: str(j.text), url: str(j.hostedUrl), location: str((j.categories as Rec)?.location), postedAt: iso(j.createdAt) }); break;
        case "workable": out.push({ id: str(j.shortcode), title: str(j.title), url: str(j.url) || `https://apply.workable.com/${board.slug}/j/${str(j.shortcode)}`, location: [str(j.city), str(j.country), j.telecommuting ? "Remote" : ""].filter(Boolean).join(", "), postedAt: iso(j.published_on) }); break;
        case "smartrecruiters": { const loc = j.location as Rec; const id = str(j.id); const slugTitle = str(j.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); out.push({ id, title: str(j.name), url: `https://jobs.smartrecruiters.com/${board.slug}/${id}${slugTitle ? `-${slugTitle}` : ""}`, location: [str(loc?.city), str(loc?.country).toUpperCase(), loc?.remote ? "Remote" : ""].filter(Boolean).join(", "), postedAt: iso(j.releasedDate) }); break; }
        case "page": break; // read from HTML by lib/posting/listing.ts, never from JSON
        case "workday": { const path = str(j.externalPath); if (!path) break; const req = path.split("/").pop()?.split("_").pop() ?? path; out.push({ id: req, title: str(j.title), url: `${board.jobBase ?? ""}${path}`, location: str(j.locationsText) || decodeURIComponent(path.match(/\/job\/([^/]+)\//)?.[1] ?? "").replace(/-/g, " "), postedAt: workdayPostedOn(j.postedOn) }); break; }
      }
    } catch { /* one bad row never loses the board */ }
  }
  return out.filter((j) => j.title && j.url);
}

/** One posting's detail payload → its text, title and whether the ATS itself says it's gone. */
export interface AtsPosting { title: string; company: string; text: string; location: string; postedAt: string | null; closed: boolean; evidence: string }

export function parseAtsPosting(ref: PostingRef, json: unknown, htmlToText: (html: string) => string): AtsPosting | null {
  const j = json as Rec; if (!j || typeof j !== "object") return null;
  switch (ref.ats) {
    case "greenhouse": {
      if (!j.title) return null;
      // Greenhouse ships `content` with its HTML entity-encoded (&lt;p&gt;…), so decode before stripping.
      return { title: str(j.title), company: str((j as Rec).company_name), text: htmlToText(decodeEntities(str(j.content))), location: str((j.location as Rec)?.name), postedAt: iso(j.first_published ?? j.updated_at), closed: false, evidence: "" };
    }
    case "ashby": {
      const job = ((j.jobs as Rec[]) ?? []).find((x) => str(x.id).toLowerCase() === ref.id.toLowerCase());
      if (!job) return { title: "", company: "", text: "", location: "", postedAt: null, closed: true, evidence: "the board no longer lists this posting" };
      return { title: str(job.title), company: "", text: str(job.descriptionPlain) || htmlToText(str(job.descriptionHtml)), location: str(job.location), postedAt: iso(job.publishedAt), closed: job.isListed === false, evidence: job.isListed === false ? "the board marks it unlisted" : "" };
    }
    case "lever": {
      if (!j.text) return null;
      const lists = ((j.lists as Rec[]) ?? []).map((l) => `${str(l.text)}\n${htmlToText(str(l.content))}`).join("\n\n");
      return { title: str(j.text), company: "", text: [str(j.descriptionPlain) || htmlToText(str(j.description)), lists, str(j.additionalPlain) || htmlToText(str(j.additional))].filter(Boolean).join("\n\n"), location: str((j.categories as Rec)?.location), postedAt: iso(j.createdAt), closed: false, evidence: "" };
    }
    case "workable": {
      if (!j.title) return null;
      const loc = j.location as Rec;
      return { title: str(j.title), company: "", text: ["## Description", htmlToText(str(j.description)), "## Requirements", htmlToText(str(j.requirements)), "## Benefits", htmlToText(str(j.benefits))].filter((s) => s.trim()).join("\n\n"), location: [str(loc?.city), str(loc?.country)].filter(Boolean).join(", "), postedAt: iso(j.published), closed: str(j.state) === "closed" || str(j.state) === "archived", evidence: str(j.state) ? `state: ${str(j.state)}` : "" };
    }
    case "smartrecruiters": {
      if (!j.name) return null;
      const sections = ((j.jobAd as Rec)?.sections as Record<string, Rec>) ?? {};
      const text = ["companyDescription", "jobDescription", "qualifications", "additionalInformation"].map((k) => sections[k]).filter(Boolean).map((s) => `## ${str(s.title)}\n${htmlToText(str(s.text))}`).join("\n\n");
      const loc = j.location as Rec;
      return { title: str(j.name), company: str((j.company as Rec)?.name), text, location: [str(loc?.city), str(loc?.country).toUpperCase()].filter(Boolean).join(", "), postedAt: iso(j.releasedDate), closed: str(j.active) === "false" || j.active === false, evidence: j.active === false ? "the posting is no longer active" : "" };
    }
    case "page": return null;
    case "workday": {
      const info = j.jobPostingInfo as Rec | undefined;
      if (!info?.title) return null;
      return { title: str(info.title), company: str((j.hiringOrganization as Rec)?.name), text: htmlToText(str(info.jobDescription)), location: str(info.location), postedAt: workdayPostedOn(info.postedOn) ?? iso(info.startDate), closed: false, evidence: "" };
    }
  }
}
