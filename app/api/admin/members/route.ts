import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { isMailProvider } from "@/lib/mail/types";
import { removeConnection } from "@/lib/server/mail/store";

export const runtime = "nodejs";
export const maxDuration = 60;

// The admin portal's one API: who the members are, three switches per member (admin, editor, disabled),
// and one irreversible action — remove a member with everything they stored.
// Every call needs a Firebase ID token whose custom claims carry `admin: true`.

async function requireAdmin(req: Request): Promise<{ uid: string } | Response> {
  const authz = req.headers.get("authorization") ?? "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7) : null;
  if (!token) return new Response("Sign in.", { status: 401 });
  // A server that isn't configured is a 500, never "your session expired".
  let auth: ReturnType<typeof adminAuth>;
  try { auth = adminAuth(); } catch (e) { return new Response(`The server isn't configured: ${e instanceof Error ? e.message : "Firebase Admin"}`, { status: 500 }); }
  try {
    const decoded = await auth.verifyIdToken(token);
    if (decoded.admin !== true) return new Response("Admins only.", { status: 403 });
    return { uid: decoded.uid };
  } catch { return new Response("Your session expired. Sign in again.", { status: 401 }); }
}

export interface MemberRow {
  uid: string;
  email: string;
  name: string;
  createdAt: string;
  lastSignIn: string | null;
  providers: string[];
  admin: boolean;
  /** May reword the app's text (app/(app)/editor). Admins can anyway. */
  editor: boolean;
  disabled: boolean;
  applications: number;
  contacts: number;
  touches: number;
  sections: number;
  /** Set when this member's counts couldn't be read; the row still lists. */
  error?: string;
}

const COLLECTIONS = ["applications", "statusEvents", "contacts", "touches", "workbook", "settings", "intake"] as const;

async function memberRow(u: Awaited<ReturnType<ReturnType<typeof adminAuth>["getUser"]>>): Promise<MemberRow> {
  const db = adminDb();
  const base: MemberRow = {
    uid: u.uid, email: u.email ?? "", name: u.displayName ?? "",
    createdAt: u.metadata.creationTime, lastSignIn: u.metadata.lastSignInTime ?? null,
    providers: u.providerData.map((d) => d.providerId), admin: u.customClaims?.admin === true, editor: u.customClaims?.editor === true, disabled: u.disabled,
    applications: 0, contacts: 0, touches: 0, sections: 0,
  };
  try {
    const [profile, apps, contacts, touches, workbook] = await Promise.all([
      db.doc(`users/${u.uid}`).get(),
      db.collection(`users/${u.uid}/applications`).count().get(),
      db.collection(`users/${u.uid}/contacts`).count().get(),
      db.collection(`users/${u.uid}/touches`).count().get(),
      db.doc(`users/${u.uid}/workbook/sections`).get(),
    ]);
    const p = profile.data() ?? {};
    const wb = workbook.data() ?? {};
    return {
      ...base,
      name: [p.firstName, p.lastName].filter(Boolean).join(" ") || base.name,
      applications: apps.data().count, contacts: contacts.data().count, touches: touches.data().count,
      sections: Object.values(wb).filter((s) => s && typeof s === "object" && Object.values(s as Record<string, string>).some((v) => typeof v === "string" && v.trim())).length,
    };
  } catch (e) {
    return { ...base, error: e instanceof Error ? e.message : "Couldn't read this member's data." };
  }
}

export async function GET(req: Request) {
  const gate = await requireAdmin(req);
  if (gate instanceof Response) return gate;
  try {
    const auth = adminAuth();
    const users: MemberRow[] = [];
    let pageToken: string | undefined;
    do {
      const page = await auth.listUsers(1000, pageToken);
      // Ten members at a time: each needs five reads, and one slow member must not stall the page.
      for (let i = 0; i < page.users.length; i += 10) users.push(...(await Promise.all(page.users.slice(i, i + 10).map(memberRow))));
      pageToken = page.pageToken;
    } while (pageToken);
    users.sort((a, b) => (b.lastSignIn ?? b.createdAt).localeCompare(a.lastSignIn ?? a.createdAt));
    return Response.json({ members: users });
  } catch (e) {
    return new Response(`Couldn't list members: ${e instanceof Error ? e.message : "unknown error"}`, { status: 500 });
  }
}

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (gate instanceof Response) return gate;
  const body = await req.json().catch(() => null) as { uid?: string; admin?: boolean; editor?: boolean; disabled?: boolean } | null;
  if (!body?.uid) return new Response("uid required", { status: 400 });
  if (body.uid === gate.uid && (body.admin === false || body.disabled === true)) return new Response("You can't lock yourself out.", { status: 400 });
  const auth = adminAuth();
  const user = await auth.getUser(body.uid);
  if (typeof body.admin === "boolean" || typeof body.editor === "boolean") {
    await auth.setCustomUserClaims(body.uid, { ...(user.customClaims ?? {}), ...(typeof body.admin === "boolean" && { admin: body.admin }), ...(typeof body.editor === "boolean" && { editor: body.editor }), member: true });
    if (typeof body.admin === "boolean") await adminDb().doc(`users/${body.uid}`).set({ admin: body.admin }, { merge: true });
  }
  if (typeof body.disabled === "boolean") await auth.updateUser(body.uid, { disabled: body.disabled });
  return Response.json({ ok: true });
}

// Remove a member: every document under users/{uid} (the profile, the tracker, contacts, messages,
// settings, intake records), the profile document, their mailbox credentials and AI usage records, then the Auth account. The
// member is signed out everywhere because their account no longer exists. There is no undo.
export async function DELETE(req: Request) {
  const gate = await requireAdmin(req);
  if (gate instanceof Response) return gate;
  const body = await req.json().catch(() => null) as { uid?: string } | null;
  if (!body?.uid) return new Response("uid required", { status: 400 });
  if (body.uid === gate.uid) return new Response("You can't remove yourself.", { status: 400 });
  const auth = adminAuth(), db = adminDb();
  try {
    const target = await auth.getUser(body.uid);
    if (target.customClaims?.admin === true) return new Response("Revoke admin first, then remove.", { status: 400 });
    // Outside users/{uid}: linked-mailbox credentials (revoked at Google first) and the member's AI usage records —
    // the Privacy Policy promises both go with the account.
    for (const t of (await db.collection("mailTokens").where("uid", "==", body.uid).get()).docs) {
      const provider = t.get("provider");
      if (isMailProvider(provider)) await removeConnection(body.uid, provider).catch(() => t.ref.delete());
      else await t.ref.delete();
    }
    const usage = await db.collection("usage").where("uid", "==", body.uid).select().get();
    for (let i = 0; i < usage.docs.length; i += 400) {
      const batch = db.batch();
      for (const d of usage.docs.slice(i, i + 400)) batch.delete(d.ref);
      await batch.commit();
    }
    await db.doc(`passwordResets/${body.uid}`).delete();
    // recursiveDelete takes the profile document and every subcollection beneath it in one pass. Last, so nothing above re-creates a document under the member (removeConnection updates their mailbox settings).
    await db.recursiveDelete(db.doc(`users/${body.uid}`));
    await auth.deleteUser(body.uid);
    return Response.json({ ok: true, removed: body.uid, collections: COLLECTIONS });
  } catch (e) {
    return new Response(`Couldn't remove the member: ${e instanceof Error ? e.message : "unknown error"}`, { status: 500 });
  }
}
