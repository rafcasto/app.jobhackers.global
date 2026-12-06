import { requireUser, isResponse } from "@/lib/server/auth";
import { htmlToPdf } from "@/lib/server/chromium";
import { cvFileStem, experienceOrderProblem, normalizePageFormat, renderCvHtml, type CvPayload } from "@/lib/pdf/cvHtml";

export const runtime = "nodejs";
export const maxDuration = 60;

// career-ops' generate-pdf.mjs as a route: the render payload the `pdf` mode emitted (modes/pdf.md's JSON Input Schema)
// is filled into cv-template.html (lib/pdf/cvHtml.ts), checked — valid payload, no unresolved placeholder, roles
// newest-first — and printed by headless Chromium. The bytes go straight back to the browser as a download; nothing is
// stored on the server. The payload stays on the tracker row, so the member can download the same CV again.

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;

  const body = await req.json().catch(() => null) as { payload?: unknown; format?: unknown; fileName?: unknown } | null;
  if (!body?.payload || typeof body.payload !== "object") return new Response("Send the CV payload (modes/pdf.md's JSON Input Schema).", { status: 400 });
  const payload = body.payload as CvPayload;

  let html: string, format: string;
  try {
    const r = renderCvHtml(payload, { format: normalizePageFormat(body.format) ?? undefined });
    html = r.html; format = r.format;
  } catch (e) {
    return new Response(e instanceof Error ? e.message : "The CV payload could not be rendered.", { status: 422 });
  }
  const order = experienceOrderProblem(html);
  if (order) return new Response(order, { status: 422 });

  let pdf: Uint8Array;
  try { pdf = await htmlToPdf(html); }
  catch (e) {
    console.error("[pdf] render failed", e);
    return new Response(`The PDF renderer failed: ${e instanceof Error ? e.message : String(e)}`, { status: 502 });
  }

  const requested = typeof body.fileName === "string" ? body.fileName.replace(/\.pdf$/i, "") : "";
  const stem = /^[a-z0-9-]{1,120}$/.test(requested) ? requested : cvFileStem(payload.candidate?.name ?? "", "cv", new Date().toISOString().slice(0, 10));
  // A fresh ArrayBuffer-backed view: puppeteer's Uint8Array<ArrayBufferLike> is not a BodyInit for the Response types.
  return new Response(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${stem}.pdf"`,
      "x-cv-page-format": format,
      "cache-control": "no-store",
    },
  });
}
