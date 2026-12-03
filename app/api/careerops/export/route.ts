import { strToU8, zipSync } from "fflate";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { buildCareerOpsFiles } from "@/lib/careerops/export";
import type { Profile, Workbook } from "@/lib/pipeline/types";

export const runtime = "nodejs";

// GET → a zip of the member's career-ops user layer, built from their Compass and Artefacts.
export async function GET(req: Request) {
  const authz = req.headers.get("authorization") ?? "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7) : null;
  if (!token) return new Response("Sign in.", { status: 401 });
  let uid: string;
  let auth: ReturnType<typeof adminAuth>;
  try { auth = adminAuth(); } catch (e) { return new Response(`The server isn't configured: ${e instanceof Error ? e.message : "Firebase Admin"}`, { status: 500 }); }
  try { uid = (await auth.verifyIdToken(token)).uid; } catch { return new Response("Your session expired. Sign in again.", { status: 401 }); }

  const db = adminDb();
  const [wb, prof] = await Promise.all([db.doc(`users/${uid}/workbook/sections`).get(), db.doc(`users/${uid}`).get()]);
  const files = buildCareerOpsFiles((wb.data() ?? {}) as Workbook, (prof.data() ?? null) as Profile | null);
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([path, text]) => [path, strToU8(text)])), { level: 6 });
  const name = `career-ops-user-layer-${new Date().toISOString().slice(0, 10)}.zip`;
  return new Response(new Uint8Array(zip), { headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });
}
