import { requireUser, isResponse } from "@/lib/server/auth";
import { isMailProvider } from "@/lib/mail/types";
import { removeConnection } from "@/lib/server/mail/store";

export const runtime = "nodejs";

// Unlink a mailbox: revoke the token at the provider, delete it here. Touches already recorded stay.
export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const { provider } = (await req.json().catch(() => ({}))) as { provider?: string };
  if (!isMailProvider(provider)) return new Response("Pick a linked mailbox.", { status: 400 });
  try { await removeConnection(user.uid, provider); return Response.json({ ok: true }); }
  catch (e) { return new Response(e instanceof Error ? e.message : "Couldn't disconnect.", { status: 500 }); }
}
