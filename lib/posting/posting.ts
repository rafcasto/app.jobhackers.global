// One posting, read from a page — career-ops' fetch-jd.mjs tiers 2 and 3 (schema.org JobPosting, else
// the page's text) plus the liveness verdict. Pure: the HTML comes in, nothing is fetched. Shared by
// /api/posting (which fetches the page itself) and /api/capture (which is handed the page by the browser).

import { jobPostingFromLd, pageBodyText } from "./html";
import { classifyLiveness, type Liveness } from "./liveness";

export const TEXT_CAP = 40_000;

export interface PostingFetch {
  url: string; finalUrl: string; method: "ats" | "ld+json" | "html";
  title: string; company: string; location: string; postedAt: string | null; closesAt: string | null;
  text: string; liveness: Liveness; note?: string;
}

/** The text, cut at TEXT_CAP with a marker — every posting leaves the server this way. */
export function capText(p: PostingFetch): PostingFetch {
  return { ...p, text: p.text.length > TEXT_CAP ? `${p.text.slice(0, TEXT_CAP)}\n\n[… cut at ${TEXT_CAP.toLocaleString()} characters]` : p.text };
}

/** The page's title with the site name stripped — "Head of AI | Acme Careers" → "Head of AI". */
export const bareTitle = (title: string) => title.split(/\s[|·–—-]\s/)[0].trim();

export function postingFromPage({ url, finalUrl = url, html, status = 200, truncated = false, today }: { url: string; finalUrl?: string; html: string; status?: number; truncated?: boolean; today?: string }): PostingFetch {
  const ld = jobPostingFromLd(html);
  const page = pageBodyText(html);
  const text = ld?.description && ld.description.length >= 400 ? ld.description : page.text;
  const liveness = classifyLiveness({ status, text: page.text || text, title: page.title, validThrough: ld?.validThrough ?? null, today });
  return capText({
    url, finalUrl, method: ld ? "ld+json" : "html",
    title: ld?.title || bareTitle(page.title), company: ld?.company ?? "", location: ld?.location ?? "", postedAt: ld?.datePosted ?? null, closesAt: ld?.validThrough ?? null,
    text, liveness, note: truncated ? "The page was larger than we read; the text may be cut short." : undefined,
  });
}
