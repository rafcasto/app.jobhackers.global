import { adminAuth } from "@/lib/firebase/admin";
import { isEmail, normalizeEmail } from "@/lib/access/invites";
import { isResponse } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";
import { cancelInvite, createInvite, listInvites } from "@/lib/server/invites";
import { deliverInviteEmail } from "@/lib/server/inviteEmails";
import { checkMembership } from "@/lib/server/membership";
import { appOrigin } from "@/lib/server/mail/origin";

export const runtime = "nodejs";

// The admin's invitations: list, make a link for one email and send it (the link is also returned, once), cancel an unused one.

export async function GET(req: Request) {
  const gate = await requireAdmin(req);
  if (isResponse(gate)) return gate;
  return Response.json({ invites: await listInvites() }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (isResponse(gate)) return gate;
  const body = await req.json().catch(() => null) as { email?: unknown; firstName?: unknown } | null;
  const email = normalizeEmail(body?.email), firstName = typeof body?.firstName === "string" ? body.firstName.replace(/\s+/g, " ").trim().slice(0, 60) : "";
  if (!isEmail(email)) return new Response("Enter a valid email address.", { status: 400 });
  const found = await adminAuth().getUserByEmail(email).catch((e: { code?: string }) => { if (e.code === "auth/user-not-found") return null; throw e; });
  if (found?.disabled) return new Response(`${email} has a disabled account. Re-enable it under Members.`, { status: 409 });
  if (found && await checkMembership(found.uid)) return new Response(`${email} is already a member.`, { status: 409 });
  const origin = appOrigin(req);
  const { id, token } = await createInvite({ email, firstName, createdBy: gate.uid, origin });
  // The link is good whether or not the email goes: say which, so the admin can send it by hand.
  let emailError: string | null = null;
  try { if (await deliverInviteEmail(id) !== "sent") emailError = "MAIL_TOKEN_KEY is missing or wrong where this site runs."; }
  catch (e) { emailError = e instanceof Error ? e.message : "Unknown error"; }
  return Response.json({ email, link: `${origin}/invite/${token}`, emailError }, { headers: { "cache-control": "no-store" } });
}

export async function DELETE(req: Request) {
  const gate = await requireAdmin(req);
  if (isResponse(gate)) return gate;
  const id = (await req.json().catch(() => null) as { id?: unknown } | null)?.id;
  if (typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id)) return new Response("id required", { status: 400 });
  return (await cancelInvite(id)) ? Response.json({ ok: true }) : new Response("That invitation was already used or cancelled.", { status: 409 });
}
