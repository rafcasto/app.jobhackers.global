import { adminAuth, adminDb } from "@/lib/firebase/admin";
import type { UsageRecord } from "@/lib/server/usage";
import { MODE_LABEL, isModeName } from "@/lib/anthropic/models";

export const runtime = "nodejs";
export const maxDuration = 60;

// The usage ledger, summed for the admin: per member, per mode, per model and per day over a window. Reads the
// top-level `usage` collection through the Admin SDK (no client can). GET ?days=30 (7 · 30 · 90).

async function requireAdmin(req: Request): Promise<{ uid: string } | Response> {
  const authz = req.headers.get("authorization") ?? "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7) : null;
  if (!token) return new Response("Sign in.", { status: 401 });
  let auth: ReturnType<typeof adminAuth>;
  try { auth = adminAuth(); } catch (e) { return new Response(`The server isn't configured: ${e instanceof Error ? e.message : "Firebase Admin"}`, { status: 500 }); }
  try { const d = await auth.verifyIdToken(token); if (d.admin !== true) return new Response("Admins only.", { status: 403 }); return { uid: d.uid }; }
  catch { return new Response("Your session expired. Sign in again.", { status: 401 }); }
}

export interface UsageBucket { key: string; label: string; calls: number; inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; webSearches: number; costUsd: number; lastAt: number | null }
export interface UsageReport {
  days: number; from: string; to: string; truncated: boolean;
  total: UsageBucket;
  byUser: (UsageBucket & { email: string | null; byMode: Record<string, number> })[];
  byMode: UsageBucket[];
  byModel: UsageBucket[];
  byDay: { day: string; calls: number; costUsd: number }[];
}

const MAX_ROWS = 20_000;
const emptyBucket = (key: string, label: string): UsageBucket => ({ key, label, calls: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, webSearches: 0, costUsd: 0, lastAt: null });
function add(b: UsageBucket, r: UsageRecord) {
  b.calls++; b.inputTokens += r.inputTokens; b.outputTokens += r.outputTokens; b.cacheReadTokens += r.cacheReadTokens; b.cacheWriteTokens += r.cacheWriteTokens; b.webSearches += r.webSearches; b.costUsd += r.costUsd;
  b.lastAt = Math.max(b.lastAt ?? 0, r.at);
}
const round = (b: UsageBucket) => ({ ...b, costUsd: Math.round(b.costUsd * 10_000) / 10_000 });

export async function GET(req: Request) {
  const gate = await requireAdmin(req);
  if (gate instanceof Response) return gate;
  const url = new URL(req.url);
  const days = [7, 30, 90].includes(Number(url.searchParams.get("days"))) ? Number(url.searchParams.get("days")) : 30;
  const to = Date.now(), from = to - days * 86_400_000;
  try {
    const snap = await adminDb().collection("usage").where("at", ">=", from).orderBy("at", "desc").limit(MAX_ROWS).get();
    const rows = snap.docs.map((d) => d.data() as UsageRecord);
    const total = emptyBucket("total", "Everyone");
    const users = new Map<string, UsageBucket & { email: string | null; byMode: Record<string, number> }>();
    const modes = new Map<string, UsageBucket>(), models = new Map<string, UsageBucket>(), daysMap = new Map<string, { day: string; calls: number; costUsd: number }>();
    for (const r of rows) {
      add(total, r);
      const u = users.get(r.uid) ?? users.set(r.uid, { ...emptyBucket(r.uid, r.email ?? r.uid), email: r.email ?? null, byMode: {} }).get(r.uid)!;
      add(u, r); u.byMode[r.mode] = (u.byMode[r.mode] ?? 0) + r.costUsd; if (r.email && !u.email) { u.email = r.email; u.label = r.email; }
      add(modes.get(r.mode) ?? modes.set(r.mode, emptyBucket(r.mode, isModeName(r.mode) ? MODE_LABEL[r.mode] : r.mode)).get(r.mode)!, r);
      add(models.get(r.model) ?? models.set(r.model, emptyBucket(r.model, r.model)).get(r.model)!, r);
      const d = daysMap.get(r.day) ?? daysMap.set(r.day, { day: r.day, calls: 0, costUsd: 0 }).get(r.day)!;
      d.calls++; d.costUsd += r.costUsd;
    }
    const byCost = (a: UsageBucket, b: UsageBucket) => b.costUsd - a.costUsd;
    const out: UsageReport = {
      days, from: new Date(from).toISOString(), to: new Date(to).toISOString(), truncated: rows.length >= MAX_ROWS,
      total: round(total),
      byUser: [...users.values()].sort(byCost).map((u) => ({ ...round(u), email: u.email, byMode: Object.fromEntries(Object.entries(u.byMode).map(([k, v]) => [k, Math.round(v * 10_000) / 10_000])) })),
      byMode: [...modes.values()].sort(byCost).map(round),
      byModel: [...models.values()].sort(byCost).map(round),
      byDay: [...daysMap.values()].sort((a, b) => a.day.localeCompare(b.day)).map((d) => ({ ...d, costUsd: Math.round(d.costUsd * 10_000) / 10_000 })),
    };
    return Response.json(out, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(`Couldn't read the usage ledger: ${e instanceof Error ? e.message : "unknown error"}`, { status: 500 });
  }
}
