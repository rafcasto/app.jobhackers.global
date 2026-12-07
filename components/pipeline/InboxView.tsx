"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Inbox, RotateCw, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { createDoc, mergeDoc, paths, useLiveCollection } from "@/lib/firestore/db";
import type { usePipeline } from "@/lib/pipeline/usePipeline";
import { TRIAGE_PASS_MIN } from "@/lib/pipeline/stages";
import type { DiscoverCandidate } from "@/lib/discover/candidates";
import { EmptyState, Mono, SectionHeading, fmtDate } from "./shared";
import PipelineRow from "./PipelineRow";

// The Pipeline's inbox — career-ops' data/pipeline.md. Explore's scan feeds it; career-ops' pipeline mode runs
// liveness → triage on every new role. Those at or above the triage gate (3.5, or a priority company) are already
// here as rows; the rest wait under "Needs review" for you to keep or skip (lib/discover/candidates.ts). Nothing is
// evaluated, applied to or discarded on your behalf.
export function useInboxCandidates(uid: string | undefined) {
  const { data: candidates } = useLiveCollection<DiscoverCandidate>(uid, paths.discoverCandidates, "foundAt");
  const review = useMemo(() => candidates.filter((c) => c.status === "decide" || c.status === "error")
    .sort((a, b) => (a.status === "error" ? 1 : 0) - (b.status === "error" ? 1 : 0) || (b.triage?.score ?? -1) - (a.triage?.score ?? -1)), [candidates]);
  return { candidates, review };
}

export default function InboxView({ p, review }: { p: ReturnType<typeof usePipeline>; review: DiscoverCandidate[] }) {
  const { user } = useAuth();
  const uid = user?.uid;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const passed = useMemo(() => p.applications.filter((a) => a.state === "discovered")
    .sort((a, b) => (b.triage?.score ?? -1) - (a.triage?.score ?? -1) || b.stateAt.localeCompare(a.stateAt)), [p.applications]);

  /** A "needs review" role into the inbox, carrying its triage — no second fetch, no second model call. */
  async function keep(c: DiscoverCandidate) {
    if (!uid) return;
    setBusy(c.id);
    try {
      const ref = await createDoc(paths.applications(uid), { company: c.company, role: c.role, url: c.url, source: c.source || "scan", industry: "", score: null, state: "discovered", stateAt: p.today, discoveredAt: c.postedAt ?? p.today, appliedAt: null, discardReason: null, notes: c.location ? `Location: ${c.location}` : "", triage: c.triage ?? null, triageStatus: c.triage ? "done" : "pending", ...(c.jd ? { jd: c.jd } : {}), ...(c.liveness ? { liveness: c.liveness } : {}), updatedAt: Date.now() });
      await createDoc(paths.statusEvents(uid), { applicationId: ref.id, from: null, to: "discovered", at: p.today, source: "user", note: `Kept from Needs review${c.triage ? ` — triage ${c.triage.score ?? "?"}/5` : ""}` });
      await mergeDoc(paths.discoverCandidate(uid, c.id), { status: "inbox", applicationId: ref.id, updatedAt: Date.now() });
      // No triage yet (it failed): run it on the row.
      if (!c.triage && user) void user.getIdToken().then((token) => fetch("/api/triage", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ ids: [ref.id] }) })).catch(() => { /* shown as pending on the row */ });
    } finally { setBusy(null); }
  }
  async function skip(c: DiscoverCandidate) {
    if (!uid) return;
    await mergeDoc(paths.discoverCandidate(uid, c.id), { status: "dismissed", updatedAt: Date.now() });
  }
  async function retry(c: DiscoverCandidate) {
    if (!user) return;
    setBusy(c.id); setError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/discover/score", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ roles: [{ url: c.url, company: c.company, role: c.role, location: c.location, postedAt: c.postedAt, source: c.source }], today: p.today }) });
      if (!res.ok) throw new Error((await res.text()) || `Triage answered ${res.status}.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Triage didn't complete."); }
    finally { setBusy(null); }
  }

  if (p.loading) return <p className="text-jh-mute animate-pulse">Loading inbox…</p>;
  if (passed.length === 0 && review.length === 0) {
    return <div className="card p-5"><EmptyState title="Your inbox is empty." body="Find roles that match your profile — free, no tokens spent. Every new role gets career-ops' triage; those that pass land here." action={<Link href="/explore" className="btn-secondary btn-sm">Find roles</Link>} /></div>;
  }
  return (
    <div className="space-y-8">
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      {passed.length > 0 && (
        <section className="space-y-3" aria-label="Passed triage">
          <SectionHeading count={passed.length}>Passed triage — {TRIAGE_PASS_MIN} or more</SectionHeading>
          <ol className="rows">{passed.map((a) => <PipelineRow key={a.id} app={a} today={p.today} />)}</ol>
        </section>
      )}
      {review.length > 0 && (
        <section className="space-y-3" aria-label="Needs review">
          <SectionHeading count={review.length}>Needs review — under {TRIAGE_PASS_MIN}</SectionHeading>
          <ol className="rows">
            {review.map((c) => (
              <li key={c.id} className="row grid-cols-[minmax(0,1fr)_auto]">
                <a href={c.url} target="_blank" rel="noopener noreferrer" className="min-w-0 -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                  <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{c.role}</span>
                  <span className="block truncate text-sm text-jh-mute">{[c.company, c.location, c.postedAt ? `posted ${fmtDate(c.postedAt)}` : ""].filter(Boolean).join(" · ")}</span>
                  <span className="block truncate text-sm">{c.status === "error" ? <span className="text-jh-red">Triage didn&rsquo;t complete: {c.error}</span> : <><Mono className="text-jh-ink">{c.triage?.score ?? "–"}/5</Mono> <span className="text-jh-mute">{c.triage?.verdict}{c.triage?.reason ? ` — ${c.triage.reason}` : ""}</span></>}</span>
                </a>
                <span className="flex items-center gap-1">
                  {c.status === "error" && <button type="button" onClick={() => retry(c)} disabled={busy === c.id} className="icon-btn" aria-label={`Triage ${c.role} again`} title="Run triage again"><RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>}
                  <button type="button" onClick={() => keep(c)} disabled={busy === c.id} className="btn-secondary btn-sm"><Inbox className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {busy === c.id ? "Keeping…" : "Keep"}</button>
                  <button type="button" onClick={() => skip(c)} className="icon-btn" aria-label={`Skip ${c.company} ${c.role}`} title="Skip — hide from the inbox"><X className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
