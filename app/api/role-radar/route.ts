import { requireUser, isResponse } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { fetchPosting } from "@/lib/server/postingFetch";
import { radarStep, type RadarInput, type RadarState } from "@/lib/server/roleRadar";

export const runtime = "nodejs";
export const maxDuration = 60;

// career-ops' Role Change Radar (web /api/role-change-radar → role-change-radar.mjs), on the member's application row.
// Body: { id, action: load | check | baseline | review, source?: public | paste, text?, comparisonId? }. A check that
// fails is recorded (lastCheck.status = failed) and the state returned, as upstream does; nothing else is written.

const ACTIONS = new Set(["load", "check", "baseline", "review"]);

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const body = (await req.json().catch(() => null)) as { id?: unknown; action?: unknown; source?: unknown; text?: unknown; comparisonId?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  const action = typeof body?.action === "string" && ACTIONS.has(body.action) ? (body.action as RadarInput["action"]) : null;
  if (!id || !action) return Response.json({ error: "Unknown Radar action" }, { status: 400 });
  const text = typeof body?.text === "string" ? body.text.slice(0, 60_000) : undefined;
  const input: RadarInput = { action, source: body?.source === "paste" ? "paste" : body?.source === "public" ? "public" : undefined, text, comparisonId: typeof body?.comparisonId === "string" ? body.comparisonId : undefined };

  const ref = adminDb().doc(`users/${user.uid}/applications/${id}`);
  const snap = await ref.get();
  if (!snap.exists) return Response.json({ error: "A tracked application with company and title is required" }, { status: 404 });
  const app = snap.data() as { url?: string; company?: string; role?: string; jd?: string; roleRadar?: RadarState };
  if (!app.company || !app.role) return Response.json({ error: "A tracked application with company and title is required" }, { status: 400 });
  const radarApp = { url: app.url ?? null, company: app.company, role: app.role, jd: app.jd ?? null };
  const extract = async (url: string) => { const p = await fetchPosting(url); return { text: p.text, url: p.finalUrl || p.url, title: p.title, company: p.company }; };

  let state: RadarState;
  try {
    state = await radarStep(app.roleRadar, radarApp, input, { extract });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unable to check";
    if (action === "load" || action === "review") return Response.json({ error: message }, { status: 400 });
    // upstream: a failed check is recorded on the state and the state returned.
    state = await radarStep(app.roleRadar, radarApp, { action: "load" }, { extract });
    state.lastCheck = { at: new Date().toISOString(), status: "failed", error: message };
  }
  if (action !== "load" || !app.roleRadar) await ref.set({ roleRadar: JSON.parse(JSON.stringify(state)), updatedAt: Date.now() }, { merge: true });
  return Response.json(state, { headers: { "cache-control": "no-store" } });
}
