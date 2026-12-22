import { requireUser, isResponse } from "@/lib/server/auth";
import { CONTRACT_VERSION, type ApplyPrefillRequest, type ApplyPrefillResponse } from "@/lib/extension/contract";
import { formHasPassword, handoffVendor, sanitizeFields } from "@/lib/apply/form";
import { prefillForm } from "@/lib/server/applyPrefill";

export const runtime = "nodejs";
export const maxDuration = 300;

// An application form, read by the extension in the member's own tab → a drafted answer per field. career-ops' web
// /api/apply/prefill: the planner drafts from the tailored CV and the profile; legal, visa, salary and demographic
// questions come back blank unless the profile states the answer or the member's answer library holds what they typed
// for that question before. Nothing is written anywhere, and nothing is typed
// into the form by this route — the member reviews first.

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const body = (await req.json().catch(() => null)) as Partial<ApplyPrefillRequest> | null;
  const applicationId = str(body?.applicationId, 128), url = str(body?.url, 2000), title = str(body?.title, 300);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(applicationId)) return new Response("Which role is this form for? Start from the Application kit.", { status: 400 });
  if (!/^https?:\/\//i.test(url)) return new Response("The form's address is missing.", { status: 400 });
  const vendor = handoffVendor(url);
  if (vendor) return new Response(`${vendor} forms are filled by hand: they run over several signed-in pages. Use the Apply checklist to paste from.`, { status: 422 });
  const fields = sanitizeFields(body?.fields);
  if (!fields.length) return new Response("No form fields came with that page.", { status: 400 });
  if (formHasPassword(fields)) return new Response("This page wants you to sign in or create an account first. Do that, open the application form itself, then click the icon again.", { status: 422 });

  const out = await prefillForm({ uid: user.uid, email: user.email, applicationId, title, url, fields });
  if (!out.ok) return new Response(out.error, { status: out.status });
  const needs = Object.values(out.answers).filter((a) => a.needs_confirmation).length;
  console.info(JSON.stringify({ at: "extension.apply.prefill", uid: user.uid, fields: fields.length, drafted: Object.values(out.answers).filter((a) => a.value).length, needs, reused: out.reused, cv: out.cv, truncated: out.truncated }));
  const res: ApplyPrefillResponse = { v: CONTRACT_VERSION, company: out.company, role: out.role, answers: out.answers, truncated: out.truncated, cv: out.cv, cvPdf: out.cvPdf };
  return Response.json(res, { headers: { "cache-control": "no-store" } });
}
