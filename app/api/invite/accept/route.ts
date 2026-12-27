import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { isEmail, normalizeEmail } from "@/lib/access/invites";
import { redeemInvite } from "@/lib/server/invites";
import { grantMembership, hasAccess } from "@/lib/server/membership";

export const runtime = "nodejs";
export const maxDuration = 30;

// The only way in for a new member. Two shapes: { token, email, password } makes the account here; { token } with a
// Google session's ID token turns that account into a member. Either way the email must be the invited one.

class Taken extends Error {}
const TAKEN = "You already have an account with this email. Sign in instead.";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null) as { token?: unknown; email?: unknown; password?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token : "";
  if (!token) return new Response("Open the invitation link you were sent.", { status: 400 });
  let auth: ReturnType<typeof adminAuth>;
  try { auth = adminAuth(); } catch (e) { return new Response(`The server isn't configured: ${e instanceof Error ? e.message : "Firebase Admin"}`, { status: 500 }); }

  const authz = req.headers.get("authorization") ?? "";
  try {
    let refusal: string | null;
    if (authz.startsWith("Bearer ")) {
      let d: Awaited<ReturnType<typeof auth.verifyIdToken>>;
      try { d = await auth.verifyIdToken(authz.slice(7)); } catch { return new Response("Your session expired. Try again.", { status: 401 }); }
      // Google has proved the address; a password account made outside this route has not.
      if (d.firebase.sign_in_provider !== "google.com" || d.email_verified !== true) return new Response("Continue with Google, or choose a password.", { status: 403 });
      refusal = await redeemInvite(token, normalizeEmail(d.email), async () => {
        await grantMembership(d.uid);
        const [firstName = "", ...rest] = String(d.name ?? "").split(" ");
        await adminDb().doc(`users/${d.uid}`).set({ email: d.email, firstName, lastName: rest.join(" "), createdAt: Date.now() }, { merge: true });
        return d.uid;
      });
    } else {
      const email = normalizeEmail(body?.email), password = typeof body?.password === "string" ? body.password : "";
      if (!isEmail(email)) return new Response("Enter your email address.", { status: 400 });
      if (password.length < 8 || password.length > 1000) return new Response("Choose a password of at least 8 characters.", { status: 400 });
      refusal = await redeemInvite(token, email, async () => {
        const found = await auth.getUserByEmail(email).catch((e: { code?: string }) => { if (e.code === "auth/user-not-found") return null; throw e; });
        if (found && (hasAccess(found.customClaims) || found.disabled)) throw new Taken();
        // An account someone made without an invitation: the invited person takes it over, and its old sessions end.
        if (found) { await auth.updateUser(found.uid, { password }); await auth.revokeRefreshTokens(found.uid); }
        const uid = found?.uid ?? (await auth.createUser({ email, password })).uid;
        await grantMembership(uid);
        await adminDb().doc(`users/${uid}`).set({ email, createdAt: Date.now() }, { merge: true });
        return uid;
      });
    }
    return refusal ? new Response(refusal, { status: 403 }) : Response.json({ ok: true });
  } catch (e) {
    if (e instanceof Taken) return new Response(TAKEN, { status: 409 });
    console.error(JSON.stringify({ at: "invite.accept", error: e instanceof Error ? e.message : String(e) }));
    return new Response("Couldn't create your account. Try again.", { status: 500 });
  }
}
