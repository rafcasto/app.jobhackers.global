import { isStepKey, parseTemplate, renderEmail, sampleData } from "@/lib/access/inviteEmails";
import { isResponse } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";
import { readTemplates, saveTemplate } from "@/lib/server/inviteEmails";
import { recordEmail } from "@/lib/server/siteEmails";
import { appOrigin } from "@/lib/server/mail/origin";
import { resendConfigured, sendWithResend } from "@/lib/server/resend";

export const runtime = "nodejs";

// What the invitation emails say: read, save one (or put the original back), send one to yourself as a test.

const answer = async () => Response.json({ ...(await readTemplates()), configured: resendConfigured() }, { headers: { "cache-control": "no-store" } });

export async function GET(req: Request) {
  const gate = await requireAdmin(req);
  return isResponse(gate) ? gate : answer();
}

export async function PUT(req: Request) {
  const gate = await requireAdmin(req);
  if (isResponse(gate)) return gate;
  const body = await req.json().catch(() => null) as { step?: unknown; template?: unknown } | null;
  if (!isStepKey(body?.step)) return new Response("Which email?", { status: 400 });
  const t = body.template === null ? null : parseTemplate(body.template);
  if (typeof t === "string") return new Response(t, { status: 400 });
  const { templates, edited } = await readTemplates();
  await saveTemplate(body.step, t);
  // In the editor's history too, so either screen's change can be undone. The save stands if this note fails.
  await recordEmail(body.step, edited.includes(body.step) ? templates[body.step] : null, t, gate.uid).catch(() => {});
  return answer();
}

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (isResponse(gate)) return gate;
  const body = await req.json().catch(() => null) as { step?: unknown; template?: unknown } | null;
  if (!isStepKey(body?.step)) return new Response("Which email?", { status: 400 });
  if (!gate.email) return new Response("Your account has no email address to send a test to.", { status: 400 });
  const t = parseTemplate(body.template);
  if (typeof t === "string") return new Response(t, { status: 400 });
  const mail = renderEmail(t, sampleData(body.step, appOrigin(req), gate.email));
  try { await sendWithResend(gate.email, { ...mail, subject: `[Test] ${mail.subject}` }); }
  catch (e) { return new Response(e instanceof Error ? e.message : "Couldn't send the test.", { status: 502 }); }
  return Response.json({ to: gate.email });
}
