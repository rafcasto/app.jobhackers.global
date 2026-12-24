import { requireUser, isResponse } from "@/lib/server/auth";
import { isMailProvider, providerOffered, PROVIDER_LABEL } from "@/lib/mail/types";
import { PROVIDERS } from "@/lib/server/mail/providers";
import { signState } from "@/lib/server/mail/crypto";
import { callbackUri } from "@/lib/server/mail/origin";

export const runtime = "nodejs";

// Step 1 of linking a mailbox: the signed-in member asks for the provider's consent URL; the browser then goes there.
// (A plain link can't carry the Firebase ID token, so the state carries who asked, signed.)
export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const { provider, ret } = (await req.json().catch(() => ({}))) as { provider?: string; ret?: string };
  if (!isMailProvider(provider) || provider === "imap") return new Response("Pick a mailbox to connect.", { status: 400 });
  if (!providerOffered(provider)) return new Response(`Connecting ${PROVIDER_LABEL[provider]} isn't available.`, { status: 403 });
  const api = PROVIDERS[provider];
  if (!api.configured()) return new Response(`${PROVIDER_LABEL[provider]} isn't set up on this server yet.`, { status: 501 });
  try {
    const state = signState({ uid: user.uid, provider, ret: typeof ret === "string" && ret.startsWith("/") && !ret.startsWith("//") ? ret : "/settings" });
    return Response.json({ url: api.authorizeUrl(callbackUri(req), state, user.email) }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(e instanceof Error ? e.message : "Couldn't start.", { status: 500 });
  }
}
