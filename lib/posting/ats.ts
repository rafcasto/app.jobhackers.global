// The five ATS platforms with a public, no-auth job-board JSON API — the ones career-ops' zero-token
// scanner reads (providers/greenhouse · ashby · lever · workable · smartrecruiters). Pure: URL in,
// API address out. Nothing here fetches.

import { decodeEntities } from "./html";

export type Ats = "greenhouse" | "ashby" | "lever" | "workable" | "smartrecruiters";
export const ATS_LABEL: Record<Ats, string> = { greenhouse: "Greenhouse", ashby: "Ashby", lever: "Lever", workable: "Workable", smartrecruiters: "SmartRecruiters" };

const SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** A company's board, from its careers URL. */
export interface Board { ats: Ats; slug: string; listUrl: string }
/** One posting, from its URL. */
export interface PostingRef { ats: Ats; slug: string; id: string; apiUrl: string }

function parse(url: string): URL | null {
  try { return new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`); } catch { return null; }
}
const segs = (u: URL) => u.pathname.split("/").filter(Boolean);

export function detectBoard(careersUrl: string): Board | null {
  const u = parse(careersUrl); if (!u) return null;
  const h = u.hostname.toLowerCase(), p = segs(u);
  const slug = p[0];
  if (!slug || !SLUG.test(slug)) return null;
  if (/^(boards|job-boards)(\.eu)?\.greenhouse\.io$/.test(h)) return { ats: "greenhouse", slug, listUrl: `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs` };
  if (h === "jobs.ashbyhq.com") return { ats: "ashby", slug, listUrl: `https://api.ashbyhq.com/posting-api/job-board/${slug}` };
  const lever = h.match(/^jobs\.((?:eu\.)?lever\.co)$/);
  if (lever) return { ats: "lever", slug, listUrl: `https://api.${lever[1]}/v0/postings/${slug}?mode=json` };
  if (h === "apply.workable.com") return { ats: "workable", slug, listUrl: `https://apply.workable.com/api/v1/widget/accounts/${slug}?details=true` };
  if (h === "careers.smartrecruiters.com" || h === "jobs.smartrecruiters.com") return { ats: "smartrecruiters", slug, listUrl: `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100&offset=0` };
  return null;
}

export function detectPosting(postingUrl: string): PostingRef | null {
  const u = parse(postingUrl); if (!u) return null;
  const h = u.hostname.toLowerCase(), p = segs(u);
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

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** portals.yml title_filter: a positive list (any match keeps; empty keeps everything) and a negative list (any match drops). */
export function titlePasses(title: string, include: string[], exclude: string[]): boolean {
  const t = norm(title);
  if (exclude.some((k) => k && t.includes(norm(k)))) return false;
  return include.length === 0 || include.some((k) => k && t.includes(norm(k)));
}

/** One open role on a board, in the shape Discover shows. */
export interface BoardJob { id: string; title: string; url: string; location: string; postedAt: string | null }

type Rec = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const iso = (v: unknown): string | null => { if (typeof v === "number") return new Date(v).toISOString().slice(0, 10); const s = str(v); if (!s) return null; const d = new Date(s); return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10); };

/** Each ATS's list payload → BoardJob[]. Tolerant: a malformed row is dropped, never thrown. */
export function parseBoardJobs(board: Board, json: unknown): BoardJob[] {
  const out: BoardJob[] = [];
  const rows: unknown[] = board.ats === "lever" ? (Array.isArray(json) ? json : []) : board.ats === "smartrecruiters" ? ((json as Rec)?.content as unknown[] ?? []) : ((json as Rec)?.jobs as unknown[] ?? []);
  for (const r of rows) {
    const j = r as Rec; if (!j || typeof j !== "object") continue;
    try {
      switch (board.ats) {
        case "greenhouse": out.push({ id: String(j.id ?? ""), title: str(j.title), url: str(j.absolute_url), location: str((j.location as Rec)?.name), postedAt: iso(j.first_published ?? j.updated_at) }); break;
        case "ashby": if (j.isListed === false) break; out.push({ id: str(j.id), title: str(j.title), url: str(j.jobUrl) || `https://jobs.ashbyhq.com/${board.slug}/${str(j.id)}`, location: [str(j.location), j.isRemote ? "Remote" : ""].filter(Boolean).join(" · "), postedAt: iso(j.publishedAt) }); break;
        case "lever": out.push({ id: str(j.id), title: str(j.text), url: str(j.hostedUrl), location: str((j.categories as Rec)?.location), postedAt: iso(j.createdAt) }); break;
        case "workable": out.push({ id: str(j.shortcode), title: str(j.title), url: str(j.url) || `https://apply.workable.com/${board.slug}/j/${str(j.shortcode)}`, location: [str(j.city), str(j.country), j.telecommuting ? "Remote" : ""].filter(Boolean).join(", "), postedAt: iso(j.published_on) }); break;
        case "smartrecruiters": { const loc = j.location as Rec; const id = str(j.id); const slugTitle = str(j.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); out.push({ id, title: str(j.name), url: `https://jobs.smartrecruiters.com/${board.slug}/${id}${slugTitle ? `-${slugTitle}` : ""}`, location: [str(loc?.city), str(loc?.country).toUpperCase(), loc?.remote ? "Remote" : ""].filter(Boolean).join(", "), postedAt: iso(j.releasedDate) }); break; }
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
  }
}
