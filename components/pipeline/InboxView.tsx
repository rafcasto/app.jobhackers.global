"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Inbox, Layers, RotateCw, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { createDoc, mergeDoc, paths, useLiveCollection, useLiveDoc } from "@/lib/firestore/db";
import { evaluateRowHeadless, type BatchResult } from "@/lib/pipeline/evaluateRun";
import { loadScope } from "@/lib/pipeline/evaluationScope";
import type { Workbook } from "@/lib/pipeline/types";
import type { usePipeline } from "@/lib/pipeline/usePipeline";
import { TRIAGE_PASS_MIN } from "@/lib/pipeline/stages";
import type { DiscoverCandidate } from "@/lib/discover/candidates";
import { EmptyState, Mono, SectionHeading, fmtDate } from "./shared";
import PipelineRow from "./PipelineRow";

// The Pipeline's inbox — career-ops' data/pipeline.md. Explore's scan feeds it; career-ops' pipeline mode runs
// liveness → triage on every new role. Those at or above the triage gate (3.5, or a priority company) are already
// here as rows; the rest wait under "Needs review" for you to keep or skip (lib/discover/candidates.ts). Nothing is
// evaluated, applied to or discarded on your behalf.
/** At most this many evaluations per batch run — each one is a full A–H evaluation on the standard model. */
const BATCH_MAX = 10;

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
  const { data: workbook } = useLiveDoc<Workbook>(uid ? paths.workbook(uid) : null);
  // career-ops' batch: evaluate the passed rows one after another, headless, with the unattended gate defaults.
  const [batch, setBatch] = useState<{ done: number; total: number; current: string; results: { company: string; result: BatchResult }[] } | null>(null);
  const stopRef = useRef(false);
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

  async function runBatch(rows: typeof passed) {
    if (!user || !uid) return;
    stopRef.current = false;
    const results: { company: string; result: BatchResult }[] = [];
    setBatch({ done: 0, total: rows.length, current: rows[0]?.company ?? "", results });
    for (let i = 0; i < rows.length && !stopRef.current; i++) {
      setBatch({ done: i, total: rows.length, current: `${rows[i].company} — ${rows[i].role}`, results: [...results] });
      let result: BatchResult;
      try { result = await evaluateRowHeadless(rows[i], { user, uid, today: p.today, applications: p.applications, workbook: workbook ?? null, sections: loadScope() }); }
      catch (e) { result = { kind: "error", message: e instanceof Error ? e.message : "The evaluation didn't complete." }; }
      results.push({ company: `${rows[i].company} — ${rows[i].role}`, result });
    }
    setBatch({ done: results.length, total: rows.length, current: "", results: [...results] });
  }
  const batchRows = passed.slice(0, BATCH_MAX);
  const running = !!batch && !!batch.current;

  if (p.loading) return <p className="text-jh-mute animate-pulse">Loading inbox…</p>;
  if (passed.length === 0 && review.length === 0) {
    return <div className="card p-5"><EmptyState title="Your inbox is empty." body="Find roles that match your profile — free, no tokens spent. Every new role gets career-ops' triage; those that pass land here." action={<Link href="/explore" className="btn-secondary btn-sm">Find roles</Link>} /></div>;
  }
  return (
    <div className="space-y-8">
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      {passed.length > 0 && (
        <section className="space-y-3" aria-label="Passed triage">
          <SectionHeading count={passed.length} right={running ? <button type="button" onClick={() => { stopRef.current = true; }} className="btn-secondary btn-sm">Stop after this one</button> : <button type="button" onClick={() => runBatch(batchRows)} className="btn-secondary btn-sm" title="career-ops' batch: one full A–H evaluation per row, one after another"><Layers className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Evaluate {batchRows.length}</button>}>Passed triage — {TRIAGE_PASS_MIN} or more</SectionHeading>
          {batch && (
            <div className="space-y-1 text-sm" role="status">
              {running ? <p className="text-jh-mute">Evaluating <Mono className="text-jh-ink">{batch.done + 1}</Mono> of <Mono>{batch.total}</Mono> — {batch.current}. Each is a full evaluation; it takes a minute or two.</p> : <p className="text-jh-mute">Batch done: <Mono className="text-jh-ink">{batch.results.filter((r) => r.result.kind === "evaluated").length}</Mono> evaluated of <Mono>{batch.total}</Mono>. Evaluated rows moved to Tracked applications.</p>}
              {batch.results.length > 0 && <ul className="space-y-0.5">{batch.results.map((r, i) => <li key={i} className={r.result.kind === "error" ? "text-jh-red" : "text-jh-mute"}>{r.company}: {r.result.kind === "evaluated" ? `${r.result.score ?? "—"} / 5 · ${r.result.decision}` : r.result.kind === "skip" ? `Skip — ${r.result.note}` : r.result.kind === "closed" ? `posting closed — ${r.result.evidence}` : r.result.kind === "needs-answer" ? r.result.note : r.result.message}</li>)}</ul>}
            </div>
          )}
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
