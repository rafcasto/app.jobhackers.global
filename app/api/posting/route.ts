import { adminAuth } from "@/lib/firebase/admin";
import { FetchRefused, safeFetch, safeFetchJson } from "@/lib/server/safeFetch";
import { detectPosting, parseAtsPosting, ATS_LABEL } from "@/lib/posting/ats";
import { htmlToText, jobPostingFromLd, pageBodyText } from "@/lib/posting/html";
import { classifyLiveness, type Liveness } from "@/lib/posting/liveness";

export const runtime = "nodejs";
export const maxDuration = 60;

// Paste a URL, get the posting — career-ops' fetch-jd.mjs and check-liveness.mjs in one call.
// Tier 1: the ATS's own public API (the full body, and whether the ATS says it's gone).
// Tier 2: the page's schema.org JobPosting. Tier 3: the page's text. Then the liveness verdict.
// Nothing is stored: the text goes back to the browser, which holds it until the member saves a row.

const TEXT_CAP = 40_000;

export interface PostingFetch {
  url: string; finalUrl: string; method: "ats" | "ld+json" | "html";
  title: string; company: string; location: string; postedAt: string | null; closesAt: string | null;
  text: string; liveness: Liveness; note?: string;
}

export async function POST(req: Request) {
  const authz = req.headers.get("authorization") ?? "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7) : null;
  if (!token) return new Response("Sign in.", { status: 401 });
  let auth: ReturnType<typeof adminAuth>;
  try { auth = adminAuth(); } catch (e) { return new Response(`The server isn't configured: ${e instanceof Error ? e.message : "Firebase Admin"}`, { status: 500 }); }
  try { await auth.verifyIdToken(token); } catch { return new Response("Your session expired. Sign in again.", { status: 401 }); }

  const body = await req.json().catch(() => null) as { url?: string } | null;
  const raw = (body?.url ?? "").trim();
  if (!raw) return new Response("Give me the posting's URL.", { status: 400 });
  const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;

  try {
    // ---- Tier 1: the ATS API ----
    const ref = detectPosting(url);
    if (ref) {
      const { status, json } = await safeFetchJson(ref.apiUrl);
      if (status === 404 || status === 410) {
        return Response.json(out({ url, finalUrl: url, method: "ats", title: "", company: "", location: "", postedAt: null, closesAt: null, text: "", liveness: { result: "closed", code: `http_${status}`, evidence: `${ATS_LABEL[ref.ats]} no longer has this posting` } }));
      }
      const posting = status === 200 ? parseAtsPosting(ref, json, htmlToText) : null;
      if (posting) {
        const liveness: Liveness = posting.closed ? { result: "closed", code: "ats_closed", evidence: posting.evidence } : posting.text.length < 200 ? { result: "uncertain", code: "insufficient_content", evidence: "the ATS returned the posting with almost no text" } : { result: "active", code: "ats_listed", evidence: `${ATS_LABEL[ref.ats]} lists it as open` };
        return Response.json(out({ url, finalUrl: url, method: "ats", title: posting.title, company: posting.company, location: posting.location, postedAt: posting.postedAt, closesAt: null, text: posting.text, liveness, note: `Read from ${ATS_LABEL[ref.ats]}'s public API.` }));
      }
      // The API didn't answer usefully — fall through to the page itself.
    }

    // ---- Tier 2 and 3: the page ----
    const page = await safeFetch(url);
    const isHtml = /text\/html|application\/xhtml/i.test(page.contentType) || /^\s*<!doctype html|<html/i.test(page.text.slice(0, 500));
    if (!isHtml && page.status < 400) return new Response(`That URL isn't a web page (${page.contentType.split(";")[0] || "unknown type"}). Paste the posting's text instead.`, { status: 415 });
    const ld = jobPostingFromLd(page.text);
    const pageText = pageBodyText(page.text);
    const text = (ld?.description && ld.description.length >= 400 ? ld.description : pageText.text);
    const liveness = classifyLiveness({ status: page.status, text: pageText.text || text, title: pageText.title, validThrough: ld?.validThrough ?? null });
    return Response.json(out({
      url, finalUrl: page.finalUrl, method: ld ? "ld+json" : "html",
      title: ld?.title || pageText.title.split(/\s[|·–-]\s/)[0].trim(), company: ld?.company ?? "", location: ld?.location ?? "", postedAt: ld?.datePosted ?? null, closesAt: ld?.validThrough ?? null,
      text, liveness, note: page.truncated ? "The page was larger than we read; the text may be cut short." : undefined,
    }));
  } catch (e) {
    if (e instanceof FetchRefused) return new Response(e.message, { status: e.status });
    return new Response(`Couldn't read that page: ${e instanceof Error ? e.message : "unknown error"}`, { status: 502 });
  }
}

function out(p: PostingFetch): PostingFetch {
  return { ...p, text: p.text.length > TEXT_CAP ? `${p.text.slice(0, TEXT_CAP)}\n\n[… cut at ${TEXT_CAP.toLocaleString()} characters]` : p.text };
}
