import { adminAuth, adminDb } from "@/lib/firebase/admin";

export const runtime = "nodejs";

// The admin portal's one API: who the members are, and two switches per member (admin, disabled).
// Every call needs a Firebase ID token whose custom claims carry `admin: true`.

async function requireAdmin(req: Request): Promise<{ uid: string } | Response> {
  const authz = req.headers.get("authorization") ?? "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7) : null;
  if (!token) return new Response("Sign in.", { status: 401 });
  try {
    const decoded = await adminAuth().verifyIdToken(token);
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
  disabled: boolean;
  applications: number;
  contacts: number;
  touches: number;
  sections: number;
}

export async function GET(req: Request) {
  const gate = await requireAdmin(req);
  if (gate instanceof Response) return gate;
  const auth = adminAuth(), db = adminDb();
  const users: MemberRow[] = [];
  let pageToken: string | undefined;
  do {
    const page = await auth.listUsers(1000, pageToken);
    for (const u of page.users) {
      const [profile, apps, contacts, touches, workbook] = await Promise.all([
        db.doc(`users/${u.uid}`).get(),
        db.collection(`users/${u.uid}/applications`).count().get(),
        db.collection(`users/${u.uid}/contacts`).count().get(),
        db.collection(`users/${u.uid}/touches`).count().get(),
        db.doc(`users/${u.uid}/workbook/sections`).get(),
      ]);
      const p = profile.data() ?? {};
      const wb = workbook.data() ?? {};
      users.push({
        uid: u.uid, email: u.email ?? "", name: [p.firstName, p.lastName].filter(Boolean).join(" ") || u.displayName || "",
        createdAt: u.metadata.creationTime, lastSignIn: u.metadata.lastSignInTime ?? null,
        providers: u.providerData.map((d) => d.providerId), admin: u.customClaims?.admin === true, disabled: u.disabled,
        applications: apps.data().count, contacts: contacts.data().count, touches: touches.data().count,
        sections: Object.values(wb).filter((s) => s && typeof s === "object" && Object.values(s as Record<string, string>).some((v) => typeof v === "string" && v.trim())).length,
      });
    }
    pageToken = page.pageToken;
  } while (pageToken);
  users.sort((a, b) => (b.lastSignIn ?? b.createdAt).localeCompare(a.lastSignIn ?? a.createdAt));
  return Response.json({ members: users });
}

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (gate instanceof Response) return gate;
  const body = await req.json().catch(() => null) as { uid?: string; admin?: boolean; disabled?: boolean } | null;
  if (!body?.uid) return new Response("uid required", { status: 400 });
  if (body.uid === gate.uid && (body.admin === false || body.disabled === true)) return new Response("You can't lock yourself out.", { status: 400 });
  const auth = adminAuth();
  const user = await auth.getUser(body.uid);
  if (typeof body.admin === "boolean") {
    await auth.setCustomUserClaims(body.uid, { ...(user.customClaims ?? {}), admin: body.admin });
    await adminDb().doc(`users/${body.uid}`).set({ admin: body.admin }, { merge: true });
  }
  if (typeof body.disabled === "boolean") await auth.updateUser(body.uid, { disabled: body.disabled });
  return Response.json({ ok: true });
}
