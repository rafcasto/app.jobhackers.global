import { adminDb } from "@/lib/firebase/admin";
import { readMember, triagePosting } from "@/lib/server/triage";
import { CANDIDATES_COLLECTION, candidateId, companyRoleKey, goesToInbox, newRoles, urlKey, type CandidateStatus, type DiscoverCandidate, type ScanRole } from "@/lib/discover/candidates";
import { makeScanFilter, scanFilterConfig } from "@/lib/discover/scanFilters";
import { makeDescriptionFilter, scanDescriptionFilterConfig } from "@/lib/discover/descriptionFilters";

// career-ops' pipeline step on what a scan found: each new role gets the triage (fetched, liveness-checked, scored
// against the brief — lib/server/triage.ts) and is routed by its score. 3.5 or more → the inbox, already scored
// (career-ops' TRIAGE_PASS_MIN); below → Needs review. Dedup and the scan filters are checked here, against what is
// stored. Shared by /api/discover/score (the browser, a few roles per request) and the scheduled scan.

const PARALLEL = 3;

export interface ScoreResult { url: string; id: string; status: CandidateStatus | "duplicate" | "filtered"; score?: number | null; error?: string; filtered?: DiscoverCandidate["filtered"] }

/** `explicit`: roles the member picked one by one (a pasted LinkedIn alert) — dedup still applies, the scan's title and
 *  location filters do not (career-ops' linkedin-import.mjs adds every new posting in the paste). */
export async function scoreRoles(uid: string, email: string | null, roles: ScanRole[], today: string, opts: { explicit?: boolean } = {}): Promise<ScoreResult[]> {
  const db = adminDb();
  const base = `users/${uid}`;
  const [member, apps, existing] = await Promise.all([
    readMember(uid),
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
  // The description filters run inside the triage, once the text is read and before the model call.
  const gate = opts.explicit ? undefined : makeDescriptionFilter(scanDescriptionFilterConfig(member.workbook));

  const results: ScoreResult[] = roles.map((r) => ({ url: r.url, id: candidateId(r.url), status: freshUrls.has(urlKey(r.url)) ? "decide" : "duplicate" }));
  const queue = opts.explicit ? fresh : fresh.filter((r) => verdict({ title: r.role, url: r.url, location: r.location, postedAt: r.postedAt, restricted: r.restricted, salary: r.salary, workplaceType: r.workplaceType, employmentType: r.employmentType }) === "pass");
  for (const r of fresh) if (!queue.includes(r)) results.find((x) => x.url === r.url)!.status = "filtered";

  let next = 0;
  async function worker() {
    for (;;) {
      const r = queue[next++]; if (!r) return;
      const id = candidateId(r.url);
      const out = results.find((x) => x.url === r.url)!;
      const t = await triagePosting(uid, email, { company: r.company, role: r.role, url: r.url, ...(r.jd ? { jd: r.jd } : {}) }, member, gate);
      // Text the browser read is kept like text the server fetched, so "Inbox" and the evaluation never need to fetch it.
      if (!t.jd && r.jd) t.jd = r.jd;
      const now = Date.now();
      const candidate: Omit<DiscoverCandidate, "id"> = {
        url: r.url, company: r.company, role: r.role, location: r.location, postedAt: r.postedAt, source: r.source,
        status: t.liveness?.result === "closed" ? "closed" : t.filtered ? "dismissed" : t.triage ? (goesToInbox(t.triage) ? "inbox" : "decide") : "error",
        triage: t.triage ?? null, error: t.error ?? null, jd: t.jd ?? null, liveness: t.liveness ?? null,
        applicationId: null, foundAt: now, updatedAt: now,
        ...(t.filtered ? { filtered: t.filtered } : {}), ...(t.years ? { years: t.years } : {}),
      };
      const ref = db.doc(`${base}/${CANDIDATES_COLLECTION}/${id}`);
      // Written in a transaction that first checks no other request kept this role meanwhile (two overlapping
      // requests for one scan), so a role is never sent to the inbox twice.
      const app = db.collection(`${base}/applications`).doc();
      const note = [r.location ? `Location: ${r.location}` : "", t.years ?? ""].filter(Boolean).join("\n");
      const wrote = await db.runTransaction(async (tx) => {
        const cur = await tx.get(ref);
        if (cur.exists && (cur.data() as DiscoverCandidate).status !== "error") return false;
        if (candidate.status !== "inbox") { tx.set(ref, candidate); return true; }
        {
          // Straight to the inbox: the row carries the pass it was routed by, so the inbox shows the score at once.
          tx.set(app, { company: r.company, role: r.role, url: r.url, source: r.source || "scan", market: "visible", industry: "", score: null, state: "discovered", stateAt: today, discoveredAt: r.postedAt ?? today, appliedAt: null, discardReason: null, notes: note, triage: t.triage, triageStatus: "done", triageError: null, ...(t.jd ? { jd: t.jd } : {}), ...(t.liveness ? { liveness: t.liveness } : {}), createdAt: now, updatedAt: now });
          tx.set(db.collection(`${base}/statusEvents`).doc(), { applicationId: app.id, from: null, to: "discovered", at: today, source: "mode", note: `Found by Discover on ${r.source || "a careers page"} — quick score ${t.triage!.score ?? "?"}/5, sent to the inbox`, createdAt: now });
          tx.set(ref, { ...candidate, applicationId: app.id });
          return true;
        }
      });
      Object.assign(out, wrote ? (t.filtered ? { status: "filtered", filtered: t.filtered } : { status: candidate.status, score: t.triage?.score ?? null, ...(t.error ? { error: t.error } : {}) }) : { status: "duplicate" });
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker));
  console.info(JSON.stringify({ at: "discover.score", uid: uid, sent: roles.length, scored: queue.length, inbox: results.filter((x) => x.status === "inbox").length }));
  return results;
}
