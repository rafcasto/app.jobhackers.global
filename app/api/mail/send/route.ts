import { requireUser, isResponse } from "@/lib/server/auth";
import { isMailProvider, PROVIDER_LABEL } from "@/lib/mail/types";
import { HostRefused } from "@/lib/server/mail/imap";
import { isEmail } from "@/lib/mail/mime";
import { MailAuthError } from "@/lib/server/mail/providers";
import { sendAndRecord } from "@/lib/server/mail/store";
import type { Touch } from "@/lib/pipeline/types";

export const runtime = "nodejs";
export const maxDuration = 30;

const KINDS: Touch["kind"][] = ["outreach", "followup", "thankyou"];

// Send a follow-up from the member's own mailbox — only ever on their click in the composer — and record it as the
// outbound touch, so the cadence moves on exactly as "Mark sent" does.
export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const to = typeof b.to === "string" ? b.to.trim() : "";
  const subject = typeof b.subject === "string" ? b.subject.trim().slice(0, 300) : "";
  const body = typeof b.body === "string" ? b.body.trim() : "";
  const at = typeof b.at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.at) ? b.at : new Date().toISOString().slice(0, 10);
  const kind = KINDS.includes(b.kind as Touch["kind"]) ? (b.kind as Touch["kind"]) : "followup";
  if (!isMailProvider(b.provider)) return new Response("Pick the mailbox to send from.", { status: 400 });
  if (!isEmail(to)) return new Response("That email address doesn't look right.", { status: 400 });
  if (!body) return new Response("Write the message first.", { status: 400 });
  if (body.length > 50_000) return new Response("That message is too long.", { status: 400 });
  if (!subject) return new Response("Add a subject.", { status: 400 });
  try {
    const out = await sendAndRecord(user.uid, {
      provider: b.provider, to, subject, body, at, kind,
      contactId: typeof b.contactId === "string" ? b.contactId : "",
      applicationId: typeof b.applicationId === "string" ? b.applicationId : null,
    });
    return Response.json(out);
  } catch (e) {
    if (e instanceof HostRefused) return new Response(e.message, { status: 400 });
    if (e instanceof MailAuthError) return new Response(`${PROVIDER_LABEL[b.provider]} needs to be connected again (Settings › Email).`, { status: 409 });
    return new Response(e instanceof Error ? e.message : "Couldn't send.", { status: 502 });
  }
}
