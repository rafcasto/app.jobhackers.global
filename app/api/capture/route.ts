import { requireUser, isResponse } from "@/lib/server/auth";
import { FetchRefused, safeFetch } from "@/lib/server/safeFetch";
import { readAtsPosting } from "@/lib/server/atsPosting";
import { captureFromHtml, normalizeUrl } from "@/lib/posting/capture";
import { detectPosting } from "@/lib/posting/ats";
import { metaRefreshTarget } from "@/lib/posting/html";
import { CAPTURE_HTML_MAX_BYTES, EXTENSION_MIN_VERSION, HEADER_EXTENSION_VERSION, versionAtLeast, type CaptureRequest, type CaptureResult, type UpgradeRequired } from "@/lib/extension/contract";
import { cleanArchetypes } from "@/lib/search/archetypes";

export const runtime = "nodejs";
export const maxDuration = 30;

// Capture — the page the member is on, handed over by the extension (or the PWA share target) as rendered,
// classified as one posting / a listing / nothing. The one network call is the ATS API when the URL is a known
// posting (cleaner text, a liveness verdict the page can't give); everything else is read from the HTML sent.
// Without `html` (the PWA share target has only a link) the page is fetched here, as /api/posting fetches — which
// can't get past a script-drawn list or a bot wall; the extension can, and that is the difference between them.
// Nothing is stored: the browser decides what to put in the inbox, through /api/extension/*.

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;

  const yours = req.headers.get(HEADER_EXTENSION_VERSION);
  if (yours !== null && !versionAtLeast(yours, EXTENSION_MIN_VERSION)) {
    const body: UpgradeRequired = { error: "upgrade_required", minVersion: EXTENSION_MIN_VERSION, yours };
    return Response.json(body, { status: 426 });
  }

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > CAPTURE_HTML_MAX_BYTES * 1.1) return new Response(`The page is too large to send (${Math.round(declared / 1024)} KB; the limit is ${CAPTURE_HTML_MAX_BYTES / 1024} KB).`, { status: 413 });

  const body = (await req.json().catch(() => null)) as Partial<CaptureRequest> | null;
  if (!body || typeof body.url !== "string" || (body.html !== undefined && typeof body.html !== "string")) return new Response("Send { url, html? }.", { status: 400 });
  const url = normalizeUrl(body.url);
  if (!url) return new Response("That isn't a web address we can read.", { status: 400 });
  if (body.html !== undefined && body.html.length > CAPTURE_HTML_MAX_BYTES) return new Response(`The page is too large to send (${Math.round(body.html.length / 1024)} KB; the limit is ${CAPTURE_HTML_MAX_BYTES / 1024} KB).`, { status: 413 });
  const list = (v: unknown) => (Array.isArray(v) ? v.map((s) => String(s).trim()).filter(Boolean).slice(0, 50) : []);
  const include = list(body.include), exclude = list(body.exclude), archetypes = cleanArchetypes(body.archetypes);
  const title = typeof body.title === "string" ? body.title.slice(0, 300) : "";

  let result: CaptureResult;
  try {
    const ats = detectPosting(url) ? await readAtsPosting(url).catch(() => null) : null;
    if (ats) result = { v: 1, url, capturedAt: new Date().toISOString(), kind: "posting", confidence: "high", posting: ats };
    else if (body.html !== undefined) result = captureFromHtml({ url, html: body.html, title, include, exclude, archetypes });
    else {
      let page = await safeFetch(url, { timeoutMs: 15_000 });
      const refresh = page.status === 200 ? metaRefreshTarget(page.text, page.finalUrl) : null;
      if (refresh) page = await safeFetch(refresh, { timeoutMs: 15_000 });
      const isHtml = /text\/html|application\/xhtml/i.test(page.contentType) || /^\s*<!doctype html|<html/i.test(page.text.slice(0, 500));
      if (!isHtml && page.status < 400) return new Response(`That link isn't a web page (${page.contentType.split(";")[0] || "unknown type"}).`, { status: 415 });
      result = captureFromHtml({ url, html: page.text, title, include, exclude, archetypes, status: page.status, finalUrl: page.finalUrl });
    }
  } catch (e) {
    if (e instanceof FetchRefused) return new Response(e.message, { status: e.status });
    return new Response(`Couldn't read that page: ${e instanceof Error ? e.message : "unknown error"}`, { status: 502 });
  }

  console.info(JSON.stringify({ at: "capture", uid: user.uid, host: new URL(url).hostname, fetched: body.html === undefined, kind: result.kind, method: result.kind === "posting" ? result.posting.method : undefined, confidence: result.kind === "posting" ? result.confidence : undefined, jobs: result.kind === "listing" ? result.total : undefined, ext: yours ?? "none" }));
  return Response.json(result, { headers: { "cache-control": "no-store" } });
}
