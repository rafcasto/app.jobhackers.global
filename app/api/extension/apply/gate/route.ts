import { requireUser, isResponse } from "@/lib/server/auth";
import { CONTRACT_VERSION, type ApplyGateRequest, type ApplyGateResponse } from "@/lib/extension/contract";
import { formHasPassword, sanitizeFields } from "@/lib/apply/form";
import { gateForm } from "@/lib/server/applyPrefill";

export const runtime = "nodejs";
export const maxDuration = 30;

// The answers about to be typed into a form, gated once more — career-ops' web /api/apply/fill runs prepareFillAnswers
// on the fill body for the same reason: what the popup holds may be a draft the gate never saw. A legal, visa, salary or
// demographic value survives only when the profile states it or the member typed it themselves (`edited`). No model call.
// What passes is what gets typed, so it is also what the answer library remembers (lib/apply/library.ts).

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const body = (await req.json().catch(() => null)) as Partial<ApplyGateRequest> | null;
  const fields = sanitizeFields(body?.fields);
  if (!fields.length) return new Response("No form fields came with that request.", { status: 400 });
  if (formHasPassword(fields)) return new Response("This page has a password field. Sign in yourself; nothing is filled here.", { status: 422 });
  const answers = body?.answers && typeof body.answers === "object" && !Array.isArray(body.answers) ? Object.fromEntries(Object.entries(body.answers).filter(([, v]) => typeof v === "string")) as Record<string, string> : {};
  const edited = Array.isArray(body?.edited) ? body.edited.filter((x): x is string => typeof x === "string").slice(0, 500) : [];
  const applicationId = typeof body?.applicationId === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(body.applicationId) ? body.applicationId : undefined;
  const out = await gateForm({ uid: user.uid, fields, answers, edited, applicationId });
  console.info(JSON.stringify({ at: "extension.apply.gate", uid: user.uid, fields: fields.length, blanked: out.blanked.length, remembered: out.remembered }));
  const res: ApplyGateResponse = { v: CONTRACT_VERSION, answers: out.answers, blanked: out.blanked };
  return Response.json(res, { headers: { "cache-control": "no-store" } });
}
