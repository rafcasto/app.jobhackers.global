import { requireUser, isResponse } from "@/lib/server/auth";
import { HEADER_CV_FILE_NAME } from "@/lib/extension/contract";
import { cvPdfFor } from "@/lib/server/applyPrefill";

export const runtime = "nodejs";
export const maxDuration = 60;

// The role's CV PDF, for the extension to attach to an application form's résumé field — career-ops' fill route
// resolves the tailored CV server-side and attaches it the same way. The member's own row, their own CV, rendered as the
// kit's CV PDF renders it; the bytes go to their browser and nowhere else. Nothing is stored.

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const body = (await req.json().catch(() => null)) as { applicationId?: unknown } | null;
  const applicationId = typeof body?.applicationId === "string" ? body.applicationId : "";
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(applicationId)) return new Response("Which role is this CV for?", { status: 400 });
  const out = await cvPdfFor(user.uid, applicationId);
  if (!out.ok) return new Response(out.error, { status: out.status });
  console.info(JSON.stringify({ at: "extension.apply.cv", uid: user.uid, bytes: out.pdf.byteLength }));
  // A fresh ArrayBuffer-backed view: puppeteer's Uint8Array<ArrayBufferLike> is not a BodyInit for the Response types.
  return new Response(new Uint8Array(out.pdf), { headers: { "content-type": "application/pdf", [HEADER_CV_FILE_NAME]: encodeURIComponent(out.name), "cache-control": "no-store" } });
}
