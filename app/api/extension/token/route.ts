import { requireUser, isResponse } from "@/lib/server/auth";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { CONTRACT_VERSION, STATE_RE, type TokenRequest, type TokenResponse } from "@/lib/extension/contract";

export const runtime = "nodejs";
export const maxDuration = 15;

// The connect page, with the member signed in and having said yes, asks for a custom token the extension can sign
// in with. Minted for the caller only — there is no way to name another member — and marked `ext: true` so every
// ID token the extension holds afterwards says where it came from. The connection is recorded under the member so
// Settings can show it. A token that already carries `ext` can't mint another: the extension can't fan out.

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  if (user.claims.ext === true) return new Response("Open this page in your browser, signed in as yourself — an extension session can't connect another one.", { status: 403 });

  const body = (await req.json().catch(() => null)) as Partial<TokenRequest> | null;
  const state = typeof body?.state === "string" ? body.state : "";
  if (!STATE_RE.test(state)) return new Response("Open this page from the extension.", { status: 400 });
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  const client = { browser: str(body?.client?.browser, 40), version: str(body?.client?.version, 20), userAgent: str(body?.client?.userAgent ?? req.headers.get("user-agent"), 300) };

  try {
    const customToken = await adminAuth().createCustomToken(user.uid, { ext: true });
    const now = Date.now();
    await adminDb().doc(`users/${user.uid}/extension/connection`).set({ connectedAt: now, lastSeenAt: now, ...client }, { merge: true });
    const out: TokenResponse = { v: CONTRACT_VERSION, state, customToken, uid: user.uid, email: user.email, expiresInSeconds: 3600 };
    console.info(JSON.stringify({ at: "extension.connect", uid: user.uid, browser: client.browser, version: client.version }));
    return Response.json(out, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(`Couldn't connect the extension: ${e instanceof Error ? e.message : "unknown error"}`, { status: 500 });
  }
}
