import { requireUser, isResponse } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { readMember, triagePosting } from "@/lib/server/triage";
import { CANDIDATES_COLLECTION, SCORE_BATCH, candidateId, companyRoleKey, goesToInbox, newRoles, urlKey, type CandidateStatus, type DiscoverCandidate, type ScanRole } from "@/lib/discover/candidates";
import { makeScanFilter, scanFilterConfig } from "@/lib/discover/scanFilters";

export const runtime = "nodejs";
export const maxDuration = 120;

// career-ops' pipeline step on what a Discover scan found: each new role gets the first pass (fetched, liveness-checked,
// scored against the brief — lib/server/triage.ts) and is routed by its score. 3.5 or more → the inbox, already scored
// (career-ops' TRIAGE_PASS_MIN); below → a candidate the member decides on in Discover. The browser sends what the scan
// returned, a few roles per request; dedup and the scan filters are checked again here, against what is stored.
// Body: { roles: ScanRole[], today?: "YYYY-MM-DD" }.

const PARALLEL = 3;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export interface ScoreResult { url: string; id: string; status: CandidateStatus | "duplicate" | "filtered"; score?: number | null; error?: string }

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const { uid, email } = user;
  const body = (await req.json().catch(() => null)) as { roles?: unknown; today?: unknown } | null;
  const roles: ScanRole[] = (Array.isArray(body?.roles) ? body.roles : []).slice(0, SCORE_BATCH).map((r) => {
    const o = (r ?? {}) as Record<string, unknown>;
    return { url: str(o.url, 2000), company: str(o.company, 200), role: str(o.role, 300), location: str(o.location, 300), postedAt: /^\d{4}-\d{2}-\d{2}/.test(str(o.postedAt, 30)) ? str(o.postedAt, 10) : null, source: str(o.source, 120) };
  }).filter((r) => /^https?:\/\//i.test(r.url) && r.role);
  if (!roles.length) return new Response("Which roles? Send { roles: [{ url, company, role, … }] }.", { status: 400 });
  const today = typeof body?.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : new Date().toISOString().slice(0, 10);

  const db = adminDb();
  const base = `users/${user.uid}`;
  const [member, apps, existing] = await Promise.all([
    readMember(user.uid),
    db.collection(`${base}/applications`).select("url", "company", "role").get(),
    db.getAll(...roles.map((r) => db.doc(`${base}/${CANDIDATES_COLLECTION}/${candidateId(r.url)}`))),
  ]);
  // Known: the tracker (URL and company+role) and the candidates already kept. A candidate whose pass failed is retried.
  const known = { urls: [] as string[], companyRoles: [] as string[] };
  for (const d of apps.docs) {
    const a = d.data() as { url?: string; company?: string; role?: string };
    if (a.url) known.urls.push(a.url);
    const cr = companyRoleKey(a.company ?? "", a.role ?? ""); if (cr) known.companyRoles.push(cr);
  }
  for (const s of existing) if (s.exists && (s.data() as DiscoverCandidate).status !== "error") known.urls.push((s.data() as DiscoverCandidate).url);
  const { fresh } = newRoles(roles, known);
  const freshUrls = new Set(fresh.map((r) => urlKey(r.url)));
  const verdict = makeScanFilter(scanFilterConfig(member.workbook));

  const results: ScoreResult[] = roles.map((r) => ({ url: r.url, id: candidateId(r.url), status: freshUrls.has(urlKey(r.url)) ? "decide" : "duplicate" }));
  const queue = fresh.filter((r) => verdict({ title: r.role, url: r.url, location: r.location, postedAt: r.postedAt }) === "pass");
  for (const r of fresh) if (!queue.includes(r)) results.find((x) => x.url === r.url)!.status = "filtered";

  let next = 0;
  async function worker() {
    for (;;) {
      const r = queue[next++]; if (!r) return;
      const id = candidateId(r.url);
      const out = results.find((x) => x.url === r.url)!;
      const t = await triagePosting(uid, email, { company: r.company, role: r.role, url: r.url }, member);
      const now = Date.now();
      const candidate: Omit<DiscoverCandidate, "id"> = {
        url: r.url, company: r.company, role: r.role, location: r.location, postedAt: r.postedAt, source: r.source,
        status: t.liveness?.result === "closed" ? "closed" : t.triage ? (goesToInbox(t.triage) ? "inbox" : "decide") : "error",
        triage: t.triage ?? null, error: t.error ?? null, jd: t.jd ?? null, liveness: t.liveness ?? null,
        applicationId: null, foundAt: now, updatedAt: now,
      };
      const ref = db.doc(`${base}/${CANDIDATES_COLLECTION}/${id}`);
      // Written in a transaction that first checks no other request kept this role meanwhile (two overlapping
      // requests for one scan), so a role is never sent to the inbox twice.
      const app = db.collection(`${base}/applications`).doc();
      const note = r.location ? `Location: ${r.location}` : "";
      const wrote = await db.runTransaction(async (tx) => {
        const cur = await tx.get(ref);
        if (cur.exists && (cur.data() as DiscoverCandidate).status !== "error") return false;
        if (candidate.status !== "inbox") { tx.set(ref, candidate); return true; }
        {
          // Straight to the inbox: the row carries the pass it was routed by, so the inbox shows the score at once.
          tx.set(app, { company: r.company, role: r.role, url: r.url, source: r.source || "scan", industry: "", score: null, state: "discovered", stateAt: today, discoveredAt: r.postedAt ?? today, appliedAt: null, discardReason: null, notes: note, triage: t.triage, triageStatus: "done", triageError: null, ...(t.jd ? { jd: t.jd } : {}), ...(t.liveness ? { liveness: t.liveness } : {}), createdAt: now, updatedAt: now });
          tx.set(db.collection(`${base}/statusEvents`).doc(), { applicationId: app.id, from: null, to: "discovered", at: today, source: "mode", note: `Found by Discover on ${r.source || "a careers page"} — first pass ${t.triage!.score ?? "?"}/5, sent to the inbox`, createdAt: now });
          tx.set(ref, { ...candidate, applicationId: app.id });
          return true;
        }
      });
      Object.assign(out, wrote ? { status: candidate.status, score: t.triage?.score ?? null, ...(t.error ? { error: t.error } : {}) } : { status: "duplicate" });
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker));
  console.info(JSON.stringify({ at: "discover.score", uid: user.uid, sent: roles.length, scored: queue.length, inbox: results.filter((x) => x.status === "inbox").length }));
  return Response.json({ results }, { headers: { "cache-control": "no-store" } });
}
