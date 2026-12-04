import { requireUser, isResponse } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";

export const runtime = "nodejs";
export const maxDuration = 15;

// Disconnect the extension, from Settings. Stamps `revokedAt`; every extension token authenticated before now is
// refused by requireUser from here on, and the extension drops its local session on the next 401. The member's web
// sessions are untouched — this is not revokeRefreshTokens. Only a web session can call it: the extension can't
// disconnect itself server-side (it signs out locally instead).

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  if (user.claims.ext === true) return new Response("Disconnect from Settings in JobHackers.", { status: 403 });
  try {
    await adminDb().doc(`users/${user.uid}/extension/connection`).set({ revokedAt: Date.now() }, { merge: true });
    console.info(JSON.stringify({ at: "extension.disconnect", uid: user.uid }));
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(`Couldn't disconnect: ${e instanceof Error ? e.message : "unknown error"}`, { status: 500 });
  }
}
