import { adminAuth } from "@/lib/firebase/admin";
import { DEFAULT_MODELS, MODELS, MODE_LABEL, isModeName, isModelId, type ModeName } from "@/lib/anthropic/models";
import { effectiveModels, setModelFor } from "@/lib/server/modelConfig";

export const runtime = "nodejs";
export const maxDuration = 30;

// Which model runs which mode — read and set by the admin. GET lists every mode with its effective model, the default
// and the choices; PUT { mode, model | null } sets one (null restores the default). Takes effect within a minute.

async function requireAdmin(req: Request): Promise<{ uid: string; email: string | null } | Response> {
  const authz = req.headers.get("authorization") ?? "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7) : null;
  if (!token) return new Response("Sign in.", { status: 401 });
  let auth: ReturnType<typeof adminAuth>;
  try { auth = adminAuth(); } catch (e) { return new Response(`The server isn't configured: ${e instanceof Error ? e.message : "Firebase Admin"}`, { status: 500 }); }
  try { const d = await auth.verifyIdToken(token); if (d.admin !== true) return new Response("Admins only.", { status: 403 }); return { uid: d.uid, email: d.email ?? null }; }
  catch { return new Response("Your session expired. Sign in again.", { status: 401 }); }
}

export interface ModelsResponse {
  modes: { mode: ModeName; label: string; model: string; default: string; pinned: boolean; overridden: boolean }[];
  models: typeof MODELS;
}

export async function GET(req: Request) {
  const gate = await requireAdmin(req);
  if (gate instanceof Response) return gate;
  try {
    const modes = (await effectiveModels()).map((m) => ({ ...m, label: MODE_LABEL[m.mode] }));
    const out: ModelsResponse = { modes, models: MODELS };
    return Response.json(out, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(`Couldn't read the model settings: ${e instanceof Error ? e.message : "unknown error"}`, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const gate = await requireAdmin(req);
  if (gate instanceof Response) return gate;
  const body = (await req.json().catch(() => null)) as { mode?: unknown; model?: unknown } | null;
  if (!isModeName(body?.mode)) return new Response(`mode must be one of: ${Object.keys(DEFAULT_MODELS).join(", ")}.`, { status: 400 });
  if (body.model !== null && !isModelId(body.model)) return new Response(`model must be one of: ${MODELS.map((m) => m.id).join(", ")}, or null for the default.`, { status: 400 });
  try {
    await setModelFor(body.mode, body.model as string | null, gate.email ?? gate.uid);
    console.info(JSON.stringify({ at: "admin.models", by: gate.uid, mode: body.mode, model: body.model }));
    return Response.json({ ok: true, mode: body.mode, model: body.model ?? DEFAULT_MODELS[body.mode] });
  } catch (e) {
    return new Response(e instanceof Error ? e.message : "Couldn't save.", { status: 400 });
  }
}
