import { requireUser, isResponse } from "@/lib/server/auth";
import { ROLE_JD_MAX, SCORE_BATCH, type ScanRole } from "@/lib/discover/candidates";
import { scoreRoles } from "@/lib/server/scoreRoles";
import { jobFields } from "@/lib/discover/boardJob";

export const runtime = "nodejs";
export const maxDuration = 120;

// career-ops' pipeline step on what a Discover scan found: each new role gets the triage (fetched, liveness-checked,
// scored against the brief — lib/server/triage.ts) and is routed by its score. 3.5 or more → the inbox, already scored
// (career-ops' TRIAGE_PASS_MIN); below → a candidate the member decides on in Discover. The browser sends what the scan
// returned, a few roles per request; dedup and the scan filters are checked again here, against what is stored.
// A role may carry `jd`, the ad's text read by the member's browser (read-postings), for a site that challenges our server.
// Body: { roles: ScanRole[], today?: "YYYY-MM-DD", explicit?: true } — explicit for roles the member picked (a pasted
// LinkedIn alert): dedup applies, the scan filters do not.

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export type { ScoreResult } from "@/lib/server/scoreRoles";

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const { uid, email } = user;
  const body = (await req.json().catch(() => null)) as { roles?: unknown; today?: unknown; explicit?: unknown } | null;
  const roles: ScanRole[] = (Array.isArray(body?.roles) ? body.roles : []).slice(0, SCORE_BATCH).map((r) => {
    const o = (r ?? {}) as Record<string, unknown>;
    return { url: str(o.url, 2000), company: str(o.company, 200), role: str(o.role, 300), location: str(o.location, 300), postedAt: /^\d{4}-\d{2}-\d{2}/.test(str(o.postedAt, 30)) ? str(o.postedAt, 10) : null, source: str(o.source, 120), ...(str(o.restricted, 200) ? { restricted: str(o.restricted, 200) } : {}), ...(str(o.jd, ROLE_JD_MAX) ? { jd: str(o.jd, ROLE_JD_MAX) } : {}), ...jobFields(o as Parameters<typeof jobFields>[0]) };
  }).filter((r) => /^https?:\/\//i.test(r.url) && r.role);
  if (!roles.length) return new Response("Which roles? Send { roles: [{ url, company, role, … }] }.", { status: 400 });
  const today = typeof body?.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : new Date().toISOString().slice(0, 10);

  const results = await scoreRoles(uid, email, roles, today, { explicit: body?.explicit === true });
  return Response.json({ results }, { headers: { "cache-control": "no-store" } });
}
