import { requireUser, isResponse } from "@/lib/server/auth";
import { FetchRefused, safeFetch } from "@/lib/server/safeFetch";
import { readAtsPosting } from "@/lib/server/atsPosting";
import { postingFromPage } from "@/lib/posting/posting";

export type { PostingFetch } from "@/lib/posting/posting";

export const runtime = "nodejs";
export const maxDuration = 60;

// Paste a URL, get the posting — career-ops' fetch-jd.mjs and check-liveness.mjs in one call.
// Tier 1: the ATS's own public API (the full body, and whether the ATS says it's gone) — lib/server/atsPosting.
// Tier 2: the page's schema.org JobPosting. Tier 3: the page's text. Then the liveness verdict — lib/posting/posting.
// Nothing is stored: the text goes back to the browser, which holds it until the member saves a row.

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;

  const body = await req.json().catch(() => null) as { url?: string } | null;
  const raw = (body?.url ?? "").trim();
  if (!raw) return new Response("Give me the posting's URL.", { status: 400 });
  const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;

  try {
    // ---- Tier 1: the ATS API ----
    const ats = await readAtsPosting(url);
    if (ats) return Response.json(ats);

    // ---- Tier 2 and 3: the page ----
    const page = await safeFetch(url);
    const isHtml = /text\/html|application\/xhtml/i.test(page.contentType) || /^\s*<!doctype html|<html/i.test(page.text.slice(0, 500));
    if (!isHtml && page.status < 400) return new Response(`That URL isn't a web page (${page.contentType.split(";")[0] || "unknown type"}). Paste the posting's text instead.`, { status: 415 });
    return Response.json(postingFromPage({ url, finalUrl: page.finalUrl, html: page.text, status: page.status, truncated: page.truncated }));
  } catch (e) {
    if (e instanceof FetchRefused) return new Response(e.message, { status: e.status });
    return new Response(`Couldn't read that page: ${e instanceof Error ? e.message : "unknown error"}`, { status: 502 });
  }
}
