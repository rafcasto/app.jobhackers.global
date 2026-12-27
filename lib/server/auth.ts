// The bearer check every API route makes: a Firebase ID token in `Authorization`, verified by the Admin SDK.
// An account that isn't a member (lib/server/membership.ts) is refused. Returns the member, or the Response to send back.

import { adminAuth, adminDb } from "../firebase/admin";
import { MEMBERS_ONLY } from "../access/invites";
import { checkMembership, hasAccess } from "./membership";

export interface Member { uid: string; email: string | null; claims: Record<string, unknown> }

export async function requireUser(req: Request): Promise<Member | Response> {
  const authz = req.headers.get("authorization") ?? "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7) : null;
  if (!token) return new Response("Sign in.", { status: 401 });
  let auth: ReturnType<typeof adminAuth>;
  try { auth = adminAuth(); } catch (e) { return new Response(`The server isn't configured: ${e instanceof Error ? e.message : "Firebase Admin"}`, { status: 500 }); }
  let d: Awaited<ReturnType<typeof auth.verifyIdToken>>;
  try { d = await auth.verifyIdToken(token); }
  catch { return new Response("Your session expired. Sign in again.", { status: 401 }); }
  if (!hasAccess(d)) {
    try { if (!(await checkMembership(d.uid))) return new Response(MEMBERS_ONLY, { status: 403 }); }
    catch { return new Response("Couldn't check your membership. Try again.", { status: 503 }); }
  }
  // An extension session (claim `ext`) can be cut off from Settings without touching the member's web sessions:
  // Disconnect stamps `revokedAt` on the connection, and any extension token authenticated before that is refused.
  if (d.ext === true) {
    try {
      const conn = (await adminDb().doc(`users/${d.uid}/extension/connection`).get()).data() as { revokedAt?: number } | undefined;
      if (conn?.revokedAt && d.auth_time * 1000 < conn.revokedAt) return new Response("The extension was disconnected from your account. Connect it again.", { status: 401 });
    } catch { /* the connection record is a courtesy; a read failure doesn't lock the member out */ }
  }
  return { uid: d.uid, email: d.email ?? null, claims: d as unknown as Record<string, unknown> };
}

export const isResponse = (v: unknown): v is Response => v instanceof Response;
