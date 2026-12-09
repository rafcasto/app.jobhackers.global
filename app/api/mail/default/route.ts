import { requireUser, isResponse } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { isMailProvider } from "@/lib/mail/types";

export const runtime = "nodejs";

// Which linked mailbox Send uses.
export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const { provider } = (await req.json().catch(() => ({}))) as { provider?: string };
  if (!isMailProvider(provider)) return new Response("Pick a linked mailbox.", { status: 400 });
  await adminDb().doc(`users/${user.uid}/settings/mailbox`).set({ defaultProvider: provider }, { merge: true });
  return Response.json({ ok: true });
}
