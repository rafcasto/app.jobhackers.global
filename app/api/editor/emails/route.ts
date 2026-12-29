import { isEmailKey, parseEmail, previewEmail } from "@/lib/access/siteEmails";
import { isResponse } from "@/lib/server/auth";
import { requireEditor } from "@/lib/server/editor";
import { appOrigin } from "@/lib/server/mail/origin";
import { resendConfigured, sendWithResend } from "@/lib/server/resend";
import { publishEmail, readEmails, saveEmailDraft } from "@/lib/server/siteEmails";

export const runtime = "nodejs";

// What the app's emails say: read, save a draft, publish one (or put the original back), send yourself a test.

const answer = async () => Response.json({ emails: await readEmails(), configured: resendConfigured() }, { headers: { "cache-control": "no-store" } });

export async function GET(req: Request) {
  const gate = await requireEditor(req);
  return isResponse(gate) ? gate : answer();
}

export async function PUT(req: Request) {
  const gate = await requireEditor(req);
  if (isResponse(gate)) return gate;
  const body = await req.json().catch(() => null) as { email?: unknown; action?: unknown; template?: unknown } | null;
  if (!isEmailKey(body?.email)) return new Response("Which email?", { status: 400 });
  if (body.action !== "draft" && body.action !== "publish") return new Response("Save a draft or publish?", { status: 400 });
  const t = body.template === null ? null : parseEmail(body.email, body.template, (await readEmails())[body.email].live);
  if (typeof t === "string") return new Response(t, { status: 400 });
  if (body.action === "draft") await saveEmailDraft(body.email, t); else await publishEmail(body.email, t, gate.uid);
  return answer();
}

export async function POST(req: Request) {
  const gate = await requireEditor(req);
  if (isResponse(gate)) return gate;
  const body = await req.json().catch(() => null) as { email?: unknown; template?: unknown } | null;
  if (!isEmailKey(body?.email)) return new Response("Which email?", { status: 400 });
  if (!gate.email) return new Response("Your account has no email address to send a test to.", { status: 400 });
  const t = parseEmail(body.email, body.template, (await readEmails())[body.email].live);
  if (typeof t === "string") return new Response(t, { status: 400 });
  const mail = previewEmail(body.email, t, appOrigin(req), gate.email);
  try { await sendWithResend(gate.email, { ...mail, subject: `[Test] ${mail.subject}` }); }
  catch (e) { return new Response(e instanceof Error ? e.message : "Couldn't send the test.", { status: 502 }); }
  return Response.json({ to: gate.email });
}
