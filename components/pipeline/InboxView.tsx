"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { RotateCw } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { createDoc, mergeDoc, patchDoc, paths, useLiveCollection, useLiveDoc } from "@/lib/firestore/db";
import type { BatchResult } from "@/lib/pipeline/evaluateRun";
import { BATCH_DOC, BATCH_MAX, batchActive, batchStalled, batchTally, type EvaluationBatch } from "@/lib/pipeline/evaluationBatch";
import { doc } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { isFull, loadScope } from "@/lib/pipeline/evaluationScope";
import { daysBetween, todayISO } from "@/lib/pipeline/cadence";
import type { Application, Workbook } from "@/lib/pipeline/types";
import type { usePipeline } from "@/lib/pipeline/usePipeline";
import { appHref } from "@/lib/pipeline/routes";
import { TRIAGE_PASS_MIN, type TriageVerdict } from "@/lib/pipeline/stages";
import { AGE_WINDOWS, INBOX_SORT_STORAGE_KEY, SENIORITY_LABEL, SENIORITY_ORDER, parseInboxSort, titleSeniority, type AgeWindow, type InboxSort, type Seniority } from "@/lib/pipeline/pipelineTools";
import { useLocalPref } from "@/lib/pipeline/localPref";
import type { DiscoverCandidate } from "@/lib/discover/candidates";
import { EmptyState, Mono, SectionHeading, fmtDate } from "./shared";
import { marketOf, type Market } from "@/lib/pipeline/market";
import CompanyLogo from "@/components/shell/CompanyLogo";
import { isEvaluating, runBadge } from "@/lib/pipeline/evaluationRunState";
import LinkedInPaste from "./LinkedInPaste";
import { AddingWord as Word } from "@/components/pipeline/Words";

// The Pipeline's inbox — career-ops' data/pipeline.md. Explore's scan feeds it; career-ops' pipeline mode runs
// liveness → triage on every new role. Those at or above the triage gate (3.5, or a priority company) are rows here;
// the rest wait under "Needs review" for you to save to the shortlist or skip. Upstream's inbox tools: facet chips (seniority, age, text —
// filtering is free), the sort preference, a shortlist you evaluate together, keyboard (j / k move, s saves, x skips,
// Shift+X skips the checked rows) and an undo for every skip. Nothing is evaluated or discarded on your behalf.
// A row's own Evaluate hands it to the server (app/api/evaluate, `background`) and returns at once: the row reads
// "Evaluating…", the bell says when the report is in, and the role is then on the Evaluate page. The rows carry no
// checkbox (ux-mockup/flow.html): the shortlist is filled with s, or with Save to shortlist under Needs review.


export function useInboxCandidates(uid: string | undefined) {
  const { data: candidates } = useLiveCollection<DiscoverCandidate>(uid, paths.discoverCandidates, "foundAt");
  const review = useMemo(() => candidates.filter((c) => c.status === "decide" || c.status === "error")
    .sort((a, b) => (a.status === "error" ? 1 : 0) - (b.status === "error" ? 1 : 0) || (b.triage?.score ?? -1) - (a.triage?.score ?? -1)), [candidates]);
  return { candidates, review };
}

type Skipped = { kind: "row"; app: Application } | { kind: "candidate"; c: DiscoverCandidate };

/** `market`: the Pipeline's Visible · Hidden switch. Needs-review roles come from scans, so they are all visible. */
/** `onExplore`: rendered on /explore itself, so the empty state points at that page's Scan now instead of linking to it. */
export default function InboxView({ p, review, market = "all", onExplore = false }: { p: ReturnType<typeof usePipeline>; review: DiscoverCandidate[]; market?: "all" | Market; onExplore?: boolean }) {
  const { user } = useAuth();
  const uid = user?.uid;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Rows whose Evaluate was just pressed, until the server has taken them. */
  const [starting, setStarting] = useState<Set<string>>(new Set());
  const { data: workbook } = useLiveDoc<Workbook>(uid ? paths.workbook(uid) : null);
  // career-ops' batch: evaluate rows one after another, headless, with the unattended gate defaults — on the server
  // (lib/server/evaluateBatch.ts), so the page can be closed. This follows its record.
  const { data: batch } = useLiveDoc<EvaluationBatch>(uid ? doc(db, "users", uid, ...(BATCH_DOC.split("/") as [string, string])) : null);
  const [batchClock, setBatchClock] = useState(() => Date.now());

  // Facets (facet-chips.tsx) and the sort preference (inbox-sort-pref.mjs).
  const [levels, setLevels] = useState<Set<Seniority>>(new Set());
  const [age, setAge] = useState<AgeWindow | null>(null);
  const [text, setText] = useState("");
  const [sort, setSort] = useLocalPref<InboxSort>(INBOX_SORT_STORAGE_KEY, parseInboxSort, (v) => v);
  const facetOn = levels.size > 0 || !!age || !!text.trim();
  const ageDays = age ? AGE_WINDOWS.find((w) => w.key === age)!.days : null;
  const needle = text.trim().toLowerCase();
  const keepRole = (title: string, company: string, extra: string, daysOld: number | null) =>
    (levels.size === 0 || levels.has(titleSeniority(title))) && (ageDays === null || (daysOld !== null && daysOld <= ageDays)) && (!needle || `${company} ${title} ${extra}`.toLowerCase().includes(needle));

  const passedAll = useMemo(() => p.applications.filter((a) => a.state === "discovered"), [p.applications]);
  const passed = useMemo(() => passedAll
    .filter((a) => market === "all" || marketOf(a) === market)
    .filter((a) => keepRole(a.role, a.company, a.notes ?? "", daysBetween(a.discoveredAt || a.stateAt, p.today)))
    .sort((a, b) => sort === "newest" ? (b.discoveredAt || b.stateAt).localeCompare(a.discoveredAt || a.stateAt) : (b.triage?.score ?? -1) - (a.triage?.score ?? -1) || b.stateAt.localeCompare(a.stateAt)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [passedAll, levels, age, needle, sort, p.today, market]);
  const reviewShown = useMemo(() => (market === "hidden" ? [] : review)
    .filter((c) => keepRole(c.role, c.company, c.location ?? "", daysBetween(c.postedAt ?? todayISO(new Date(c.foundAt)), p.today)))
    .sort((a, b) => sort === "newest" ? b.foundAt - a.foundAt : 0),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [review, levels, age, needle, sort, p.today, market]);
  const hiddenCount = passedAll.length + review.length - passed.length - reviewShown.length;
  // upstream's list header: the match count while a facet is on, else the slice the sort shows.
  const passedTitle = facetOn ? `${passed.length} ${passed.length === 1 ? "match" : "matches"}` : "Passed the quick score";

  // The shortlist (shortlist-tray.tsx): rows saved together, evaluated together.
  const [shortlist, setShortlist] = useState<Set<string>>(new Set());
  const toggleShort = (id: string) => setShortlist((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const shortRows = passed.filter((a) => shortlist.has(a.id));

  // Skip with undo (inbox-skip): a passed row becomes SKIP; a needs-review role is hidden. Every skip can be undone.
  const [skipped, setSkipped] = useState<Skipped[]>([]);
  async function skipRow(a: Application) {
    if (!uid) return;
    await createDoc(paths.statusEvents(uid), { applicationId: a.id, from: a.state, to: "skip", at: p.today, source: "web", note: "Skipped from the inbox" });
    await patchDoc(paths.application(uid, a.id), { state: "skip", stateAt: p.today });
    setShortlist((s) => { const n = new Set(s); n.delete(a.id); return n; });
    setSkipped((s) => [...s, { kind: "row", app: a }]);
  }
  async function skip(c: DiscoverCandidate) {
    if (!uid) return;
    await mergeDoc(paths.discoverCandidate(uid, c.id), { status: "dismissed", updatedAt: Date.now() });
    setSkipped((s) => [...s, { kind: "candidate", c }]);
  }
  async function undoSkips() {
    if (!uid) return;
    setError(null);
    try {
      for (const s of skipped) {
        if (s.kind === "row") {
          await createDoc(paths.statusEvents(uid), { applicationId: s.app.id, from: "skip", to: "discovered", at: p.today, source: "correction", note: "Skip undone" });
          await patchDoc(paths.application(uid, s.app.id), { state: "discovered", stateAt: s.app.stateAt });
        } else await mergeDoc(paths.discoverCandidate(uid, s.c.id), { status: s.c.status, updatedAt: Date.now() });
      }
      setSkipped([]);
    } catch { setError("Could not undo this skip. Please try again."); }
  }

  /** Save to shortlist: a "needs review" role into the inbox and onto the shortlist, carrying its triage — no second fetch, no second model call. */
  async function keep(c: DiscoverCandidate) {
    if (!uid) return;
    setBusy(c.id);
    try {
      const ref = await createDoc(paths.applications(uid), { company: c.company, role: c.role, url: c.url, source: c.source || "scan", market: "visible", industry: "", score: null, state: "discovered", stateAt: p.today, discoveredAt: c.postedAt ?? p.today, appliedAt: null, discardReason: null, notes: c.location ? `Location: ${c.location}` : "", triage: c.triage ?? null, triageStatus: c.triage ? "done" : "pending", ...(c.jd ? { jd: c.jd } : {}), ...(c.liveness ? { liveness: c.liveness } : {}), updatedAt: Date.now() });
      await createDoc(paths.statusEvents(uid), { applicationId: ref.id, from: null, to: "discovered", at: p.today, source: "user", note: `Saved to shortlist from Needs review${c.triage ? ` — quick score ${c.triage.score ?? "?"}/5` : ""}` });
      await mergeDoc(paths.discoverCandidate(uid, c.id), { status: "inbox", applicationId: ref.id, updatedAt: Date.now() });
      // upstream's Save: the role goes on the shortlist, scored with the rest.
      setShortlist((s) => new Set(s).add(ref.id));
      // No triage yet (it failed): run it on the row.
      if (!c.triage && user) void user.getIdToken().then((token) => fetch("/api/triage", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ ids: [ref.id] }) })).catch(() => { /* shown as pending on the row */ });
    } finally { setBusy(null); }
  }
  async function retry(c: DiscoverCandidate) {
    if (!user) return;
    setBusy(c.id); setError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/discover/score", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ roles: [{ url: c.url, company: c.company, role: c.role, location: c.location, postedAt: c.postedAt, source: c.source }], today: p.today }) });
      if (!res.ok) throw new Error((await res.text()) || `Quick score answered ${res.status}.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Quick score didn't complete."); }
    finally { setBusy(null); }
  }

  async function batchCall(body: Record<string, unknown>) {
    if (!user) return;
    setError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/evaluate/batch", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.text()) || `The batch answered ${res.status}.`);
    } catch (e) { setError(e instanceof Error ? e.message : "The batch didn't start."); }
  }
  /** One row, in the background: career-ops' unattended evaluation of that row, on the server. The page stays here. */
  async function evaluateRow(a: Application) {
    if (!user) return;
    setError(null); setStarting((s) => new Set(s).add(a.id));
    try {
      const token = await user.getIdToken();
      const scope = loadScope();
      const res = await fetch("/api/evaluate", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ applicationId: a.id, background: true, today: p.today, sections: isFull(scope) ? null : scope }) });
      // 409: it is already running — the row says so.
      if (!res.ok && res.status !== 409) throw new Error((await res.text()) || `The evaluation answered ${res.status}.`);
    } catch (e) { setError(e instanceof Error ? e.message : "The evaluation didn't start."); }
    finally { setStarting((s) => { const n = new Set(s); n.delete(a.id); return n; }); }
  }
  async function runBatch(rows: Application[]) {
    if (rows.length === 0) return;
    const scope = loadScope();
    await batchCall({ rows: rows.map((r) => ({ id: r.id, label: `${r.company} — ${r.role}` })), today: p.today, sections: isFull(scope) ? null : scope });
    setShortlist(new Set());
  }
  const running = batchActive(batch);
  const stalled = batchStalled(batch, batchClock);
  // While a batch runs, a clock: a hand-off that never arrived shows as stalled, with Resume.
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setBatchClock(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [running]);

  // Keyboard: j / k move, s saves to the shortlist (a needs-review role too), x skips, Shift+X skips the checked rows.
  const [focus, setFocus] = useState(0);
  const flat: ({ kind: "row"; app: Application } | { kind: "candidate"; c: DiscoverCandidate })[] = [...passed.map((app) => ({ kind: "row" as const, app })), ...reviewShown.map((c) => ({ kind: "candidate" as const, c }))];
  // Re-registered on every render so the handler always sees the current rows and focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (!t || t.closest("input, textarea, select, [contenteditable=true], [role=dialog]") || e.metaKey || e.ctrlKey || e.altKey || flat.length === 0) return;
    const cur = flat[Math.min(focus, flat.length - 1)];
    if (e.key === "j") { setFocus((f) => Math.min(f + 1, flat.length - 1)); e.preventDefault(); }
    else if (e.key === "k") { setFocus((f) => Math.max(f - 1, 0)); e.preventDefault(); }
    else if (e.key === "s" && cur) { if (cur.kind === "row") toggleShort(cur.app.id); else void keep(cur.c); e.preventDefault(); }
    else if (e.key === "x" && cur) { if (cur.kind === "row") void skipRow(cur.app); else void skip(cur.c); e.preventDefault(); }
    else if (e.key === "X") { shortRows.forEach((a) => void skipRow(a)); e.preventDefault(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const focusedId = flat[Math.min(focus, flat.length - 1)];

  if (p.loading) return <p className="text-jh-mute animate-pulse"><Word k="adding.inbox.loading-inbox" /></p>;
  if (passedAll.length === 0 && review.length === 0) {
    if (onExplore) return (
      <div className="fl-empty">
        <p className="font-display text-sm font-semibold text-jh-ink"><Word k="adding.inbox.inbox-zero" /></p>
        <p className="mt-1 text-xs">Press Scan now to look for new roles. It&rsquo;s free: every new role gets a quick score, and those that pass land here.</p>
      </div>
    );
    return <div className="card p-6"><EmptyState title={<Word k="adding.inbox.your-inbox-is-empty" />} body="Find roles that match your profile — free, no tokens spent. Every new role gets a quick score; those that pass land here." action={<Link href="/explore" className="fl-btn"><Word k="adding.inbox.find-roles" /></Link>} /></div>;
  }
  const chip = (on: boolean) => `rounded-pill px-3 py-1 text-sm transition-colors ${on ? "bg-jh-ink text-white" : "bg-jh-mist text-jh-ink hover:bg-jh-line"}`;
  return (
    <div className="space-y-6">
      <LinkedInPaste user={user ?? null} today={p.today} seenUrls={[...p.applications.map((a) => a.url ?? ""), ...review.map((c) => c.url)].filter(Boolean)} />
      {/* Search in view; level, age and sort one click away. */}
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" className="field h-8 min-w-[12rem] flex-1 py-0 text-sm" value={text} onChange={(e) => setText(e.target.value)} placeholder="Filter by company or role…" aria-label="Filter by company or role" />
        {facetOn && <button type="button" className="quiet text-sm" onClick={() => { setLevels(new Set()); setAge(null); setText(""); }}><Word k="adding.inbox.clear" /></button>}
      </div>
      <details className="space-y-2 text-sm">
        <summary className="cursor-pointer list-none text-jh-ink underline-offset-2 hover:underline"><Word k="adding.inbox.filter-and-sort" />{levels.size + (age ? 1 : 0) ? ` (${levels.size + (age ? 1 : 0)} on)` : ""}</summary>
      <div className="mt-2 space-y-2">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter the inbox">
          {SENIORITY_ORDER.map((l) => <button key={l} type="button" aria-pressed={levels.has(l)} onClick={() => setLevels((s) => { const n = new Set(s); if (n.has(l)) n.delete(l); else n.add(l); return n; })} className={chip(levels.has(l))}>{SENIORITY_LABEL[l]}</button>)}
          <span className="text-jh-mute-2">·</span>
          {AGE_WINDOWS.map((w) => <button key={w.key} type="button" aria-pressed={age === w.key} onClick={() => setAge(age === w.key ? null : w.key)} className={chip(age === w.key)}>{w.label}</button>)}
          <span className="flex-1" />
          <label className="text-sm text-jh-mute" htmlFor="inbox-sort"><Word k="adding.inbox.sort-inbox" /></label>
          <select id="inbox-sort" className="field h-8 w-auto py-0 text-sm" value={sort} onChange={(e) => setSort(parseInboxSort(e.target.value))}>
            <option value="fit"><Word k="adding.inbox.best-fit" /></option>
            <option value="newest"><Word k="adding.inbox.newest" /></option>
          </select>
        </div>
        <p className="text-xs text-jh-mute">Filtering is free — only scoring uses tokens. {hiddenCount > 0 && <><Word k="adding.inbox.filtered-out" v={{ number: String(hiddenCount) }} />{" "}</>}<span className="hidden sm:inline"><Word k="adding.inbox.j-and-k-move-s-saves" /></span></p>
      </div>
      </details>

      {skipped.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-jh-mute" role="status">
          {skipped.length === 1 ? `Skipped ${skipped[0].kind === "row" ? skipped[0].app.company : skipped[0].c.company}` : <Word k="adding.inbox.skipped" v={{ count: String(skipped.length) }} />}
          <button type="button" onClick={undoSkips} className="link text-sm"><Word k="adding.inbox.undo" /></button>
        </p>
      )}
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}

      {shortRows.length > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-sm border border-jh-line bg-white p-2 text-sm shadow-jh-2" role="region" aria-label="Shortlist">
          <span className="text-jh-ink"><Word k="adding.inbox.shortlist" />{" "}<Mono>{shortRows.length}</Mono></span>
          <button type="button" onClick={() => runBatch(shortRows.slice(0, BATCH_MAX))} disabled={running} className="fl-btn"><Word k="adding.inbox.evaluate" v={{ list: String(Math.min(shortRows.length, BATCH_MAX)) }} /></button>
          <button type="button" onClick={() => shortRows.forEach((a) => void skipRow(a))} className="fl-btn"><Word k="adding.inbox.skip-selected" /></button>
          <button type="button" onClick={() => setShortlist(new Set())} className="quiet text-sm"><Word k="adding.inbox.clear" /></button>
          <span className="text-xs text-jh-mute">One full evaluation each — the only step that spends.</span>
        </div>
      )}

      {passedAll.length > 0 && (
        <section className="space-y-3" aria-label={passedTitle}>
          <SectionHeading count={passed.length} right={running ? <span className="flex gap-2">{stalled && <button type="button" onClick={() => void batchCall({ action: "resume" })} className="fl-btn"><Word k="adding.inbox.resume" /></button>}<button type="button" onClick={() => void batchCall({ action: "stop" })} disabled={batch?.status === "stopping"} className="fl-btn">{batch?.status === "stopping" ? <Word k="adding.inbox.stopping-after-this-one" /> : <Word k="adding.inbox.stop-after-this-one" />}</button></span> : passed.length > 0 ? <button type="button" onClick={() => runBatch(passed.slice(0, BATCH_MAX))} className="fl-btn" title="One full A–H evaluation per row, one after another"><Word k="adding.inbox.evaluate" v={{ list: String(Math.min(passed.length, BATCH_MAX)) }} /></button> : undefined}>{passedTitle}</SectionHeading>
          {batch && (batch.results.length > 0 || running) && (
            <div className="space-y-1 text-sm" role="status">
              {running
                ? <p className="text-jh-mute">{stalled ? <span className="text-jh-red"><Word k="adding.inbox.the-batch-stopped-moving-the-hand" />{" "}</span> : null}<Word k="adding.inbox.scoring" />{" "}<Mono className="text-jh-ink">{Math.min(batch.index + 1, batch.rows.length)}</Mono> of <Mono>{batch.rows.length}</Mono>{batch.current ? <> — {batch.current}</> : null}<Word k="adding.inbox.runs-on-our-server-you-can" /></p>
                : <p className="text-jh-mute">Batch {batch.status === "stopped" ? <Word k="adding.inbox.stopped" /> : "done"}: {batchTally(batch.results) || <Word k="adding.inbox.nothing-evaluated" />} of <Mono>{batch.rows.length}</Mono><Word k="adding.inbox.scored-rows-moved-to-evaluated" /></p>}
              {batch.results.length > 0 && <ul className="space-y-0.5">{batch.results.map((r, i) => <li key={i} className={r.result.kind === "error" ? "text-jh-red" : "text-jh-mute"}>{r.label}: {resultLine(r.result)}</li>)}</ul>}
            </div>
          )}
          {passed.length === 0 ? <p className="text-sm text-jh-mute"><Word k="adding.inbox.no-matches-loosen-the-filters-to" /></p> : (
            <ol className="fl-tools">{passed.map((a) => (
              <TriageRow key={a.id} app={a} selected={shortlist.has(a.id)} focused={focusedId?.kind === "row" && focusedId.app.id === a.id}
                starting={starting.has(a.id)} onSkip={() => void skipRow(a)} onEvaluate={() => void evaluateRow(a)} />
            ))}</ol>
          )}
        </section>
      )}
      {review.length > 0 && (
        <section className="space-y-3" aria-label="Needs review">
          <SectionHeading count={reviewShown.length}><Word k="adding.inbox.needs-review-under" v={{ score: String(TRIAGE_PASS_MIN) }} /></SectionHeading>
          <ol className="fl-tools">
            {reviewShown.map((c) => (
              <li key={c.id} className={`fl-tool flex-wrap sm:flex-nowrap ${focusedId?.kind === "candidate" && focusedId.c.id === c.id ? "bg-jh-mist" : ""}`}>
                <CompanyLogo name={c.company} size={32} />
                <a href={c.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 rounded-sm">
                  <span className="block truncate font-display text-sm font-medium leading-tight text-jh-ink">{c.role}</span>
                  <span className="mt-0.5 block truncate text-xs text-jh-mute">{[c.company, c.location, c.postedAt ? `posted ${fmtDate(c.postedAt)}` : ""].filter(Boolean).join(" · ")}{c.status !== "error" && <>{" "}<Word k="adding.inbox.quick-score" />{" "}<span className="font-mono tabular-nums">{c.triage?.score ?? "–"}</span></>}</span>
                  <span className="mt-0.5 block truncate text-xs text-jh-mute">{c.status === "error" ? <span className="text-jh-red-deep"><Word k="adding.inbox.quick-score-didnt-complete" />{" "}{c.error}</span> : c.triage?.reason}</span>
                </a>
                {c.status !== "error" && c.triage?.verdict && <VerdictTag verdict={c.triage.verdict} />}
                {c.status === "error" && <button type="button" onClick={() => retry(c)} disabled={busy === c.id} className="icon-btn" aria-label={`Quick-score ${c.role} again`} title="Run the quick score again"><RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>}
                <button type="button" onClick={() => skip(c)} className="fl-link" aria-label={`Skip ${c.company} ${c.role}`} title="Skip — hide from the inbox">Skip</button>
                <button type="button" onClick={() => keep(c)} disabled={busy === c.id} className="fl-btn">{busy === c.id ? <Word k="adding.inbox.saving" /> : <Word k="adding.inbox.save-to-shortlist" />}</button>
              </li>
            ))}
          </ol>
        </section>
      )}
      <p className="fl-foot"><Word k="adding.inbox.evaluate-runs-in-the-background-carry" /></p>
    </div>
  );
}

const VERDICT_TONE: Record<TriageVerdict, string> = { PASS: "fl-tone-green", MARGINAL: "fl-tone-amber", FAIL: "fl-tone-red", SKIP: "fl-tone-red" };
/** The quick score's verdict as the mockup's tag: the word in mono on its tint. */
function VerdictTag({ verdict }: { verdict: TriageVerdict }) {
  return <span className={`fl-verdict ${VERDICT_TONE[verdict]}`} title={`Quick score: ${verdict}`}>{verdict}</span>;
}

/** One inbox row, as ux-mockup/flow.html draws Triage: logo · role over "company · quick score" and the one-line reason ·
 *  the verdict (or the pitch tag) · Skip · Evaluate. Nothing else on the row. The text opens the application. Evaluate
 *  runs on the server in the background; a run that needs the member (a question, a report to review) is opened instead. */
function TriageRow({ app, selected, focused, starting, onSkip, onEvaluate }: { app: Application; selected: boolean; focused: boolean; starting: boolean; onSkip: () => void; onEvaluate: () => void }) {
  const pitch = app.source === "gambit";
  const evaluating = starting || isEvaluating(app);
  // A server evaluation out of sight (a question, a report to review, failed) says so first.
  const run = evaluating ? null : runBadge(app.evaluationRun);
  const waiting = run === "Needs your answer" || run === "Report to review";
  const quick = pitch ? "no quick score (nothing posted to score)"
    : app.triage ? <><Word k="adding.inbox.quick-score-2" />{" "}<span className="font-mono tabular-nums">{app.triage.verdict === "SKIP" ? "skip" : (app.triage.score ?? 0).toFixed(1)}</span></>
    : app.triageStatus === "pending" ? "quick score running…"
    : app.triageStatus === "error" ? `quick score didn't run — ${app.triageError ?? "open the row"}`
    : "not scored yet";
  const why = pitch ? "Your idea · no posting. Evaluate researches the company and scores your pitch." : app.triage?.reason;
  return (
    <li className={`fl-tool flex-wrap transition-colors duration-200 ease-out has-[:focus-visible]:bg-jh-mist sm:flex-nowrap ${focused || selected ? "bg-jh-mist" : ""}`}>
      <CompanyLogo name={app.company} size={32} />
      <Link href={appHref(app.id)} className="min-w-0 flex-1 rounded-sm">
        <span className="block truncate font-display text-sm font-medium leading-tight text-jh-ink">{app.role}</span>
        <span className="mt-0.5 block truncate text-xs text-jh-mute">{app.company} · {quick}</span>
        {evaluating ? <span className="mt-0.5 block truncate text-xs text-jh-ink motion-safe:animate-pulse" role="status"><Word k="adding.inbox.evaluating-in-the-background-the-bell" /></span>
          : run ? <span className="mt-0.5 block truncate text-xs text-jh-red-deep">{run}</span>
          : why && <span className="mt-0.5 block truncate text-xs text-jh-mute">{why}</span>}
      </Link>
      {pitch ? <span className="fl-ptag"><Word k="adding.inbox.pitch-no-posting" /></span> : app.triage && <VerdictTag verdict={app.triage.verdict} />}
      <button type="button" onClick={onSkip} disabled={evaluating} className="fl-link" title="Skip on the quick score — no full evaluation spent. You can undo it.">Skip</button>
      {waiting
        ? <Link href={appHref(app.id, "evaluation", "run")} className="fl-btn"><Word k="adding.inbox.open" /></Link>
        : <button type="button" onClick={onEvaluate} disabled={evaluating} className={app.triage?.verdict === "PASS" ? "fl-btn-primary" : "fl-btn"} title="One full evaluation, run in the background">{evaluating ? <Word k="adding.inbox.evaluating" /> : <Word k="adding.inbox.evaluate-2" />}</button>}
    </li>
  );
}

/** One batch row's result, as the list reads it. */
function resultLine(r: BatchResult): string {
  switch (r.kind) {
    case "evaluated": return `${r.score ?? "—"} / 5 · ${r.decision}`;
    case "skip": return `Skip — ${r.note}`;
    case "closed": return `posting closed — ${r.evidence}`;
    case "needs-answer": case "review": return r.note;
    case "error": return r.message;
  }
}
